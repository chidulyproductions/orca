import type { StructuredPromptItem } from '../orca'
import { readBotMailCommand, type BotMailCommand } from './bot-mail-command'

export type OkButton = { optionId: string; label: string; primary: boolean }
export type OkCard = {
  id: string
  text: string
  detail: string | null
  buttons: OkButton[]
  /** No buttons the simple window can offer: the card points Chi to Advanced instead. */
  openAdvanced?: true
  /** What is being sent, always in view (bot mail only): who and what must not hide in details. */
  summary?: string
  /** The mail this approval would send to another bot, when its whole command is exactly that. */
  mail?: BotMailCommand
  /** With `mail`: the option that allows it this once, when the approval offers one. */
  allowOnceId?: string
}

/** Names for a mail card. Both answer null when the window doesn't know. */
export type MailNames = {
  /** The bot a `bot:<name or id>` address means. */
  recipient: (to: string) => string | null
  /** The bot that sent the mail with this id into this chat. */
  asker: (messageId: string) => string | null
}

type Option = { id: string; label: string; intent?: string }

// "Allow always" is left out on purpose: the simple window only ever approves one action at a time.
function approvalButtons(options: readonly Option[]): OkButton[] {
  const ok = options.find((o) => o.intent === 'allow_once')
  const change = options.find((o) => o.intent === 'reject_once')
  if (ok || change) {
    return [
      ...(ok ? [{ optionId: ok.id, label: 'OK', primary: true }] : []),
      ...(change ? [{ optionId: change.id, label: 'Change', primary: !ok }] : [])
    ]
  }
  return ownLabels(options)
}

const ownLabels = (options: readonly Option[]): OkButton[] =>
  options.map((o, i) => ({ optionId: o.id, label: o.label, primary: i === 0 }))

// A pending prompt keeps the chat busy, so hiding one would leave an orange dot and no card.
const advancedCard = (id: string, detail: string | null): OkCard => ({
  id,
  text: "This bot asked something the simple window can't show yet.",
  detail,
  buttons: [],
  openAdvanced: true
})

/** A tool call still running in the bot's own thread (one waiting on an OK is still running). */
export type RunningTool = { name: string; input: unknown }

const GENERIC = 'Wants to run something on your Mac'

// Tool names, lowercased: Claude's (Write, Edit, MultiEdit, NotebookEdit, Bash) and OpenCode's
// (write, edit, multiedit, bash / shell). Anything else keeps the generic line.
const FILE_TOOLS: ReadonlySet<string> = new Set(['write', 'edit', 'multiedit', 'notebookedit'])
const COMMAND_TOOLS: ReadonlySet<string> = new Set(['bash', 'shell'])

const stringField = (input: unknown, keys: readonly string[]): string | null => {
  if (typeof input !== 'object' || input === null) {
    return null
  }
  for (const key of keys) {
    const value: unknown = Reflect.get(input, key)
    if (typeof value === 'string' && value) {
      return value
    }
  }
  return null
}
const pathOf = (input: unknown): string | null =>
  stringField(input, ['filePath', 'file_path', 'notebook_path', 'path'])
const commandOf = (input: unknown): string | null => stringField(input, ['command', 'cmd'])
const fileName = (path: string): string => path.split(/[\\/]/).findLast(Boolean) ?? path

// The approval's title is the path, maybe absolute where the tool call's is relative.
const samePath = (title: string, path: string): boolean =>
  title === path || title.endsWith(`/${path.replace(/^\.\//, '')}`)

/** What an approval with no description asks for, read from facts, never from a command's words:
 *  Claude's approval names its tool; OpenCode's carries only a title (the file's path, or the
 *  shell command), so it is read from the one running tool call it matches. Null when it can't be
 *  told apart safely. */
function approvalAction(
  title: string,
  toolName: string | undefined,
  tools: readonly RunningTool[]
): string | null {
  if (toolName) {
    const name = toolName.toLowerCase()
    if (COMMAND_TOOLS.has(name)) {
      return 'Wants to run a command on your Mac'
    }
    if (!FILE_TOOLS.has(name)) {
      return null
    }
    const paths = tools.flatMap((t) => {
      const path = t.name.toLowerCase() === name ? pathOf(t.input) : null
      return path ? [path] : []
    })
    return paths.length === 1 && paths[0]
      ? `Wants to create or change ${fileName(paths[0])}`
      : 'Wants to create or change a file'
  }
  const matches = tools.filter((t) => {
    const path = pathOf(t.input)
    return (path !== null && samePath(title, path)) || commandOf(t.input) === title
  })
  const only = matches.length === 1 ? matches[0] : undefined
  if (!only) {
    return null
  }
  const name = only.name.toLowerCase()
  const path = pathOf(only.input)
  if (FILE_TOOLS.has(name) && path !== null && samePath(title, path)) {
    return `Wants to create or change ${fileName(title)}`
  }
  if (COMMAND_TOOLS.has(name) && commandOf(only.input) === title) {
    return 'Wants to run a command on your Mac'
  }
  return null
}

/** The exact command an approval is for, or null when the window can't be sure of it. Read from
 *  facts only: Claude's approval carries its tool's input as JSON in `detail` (cut short, it no
 *  longer parses, so nothing is assumed); OpenCode's title is the command when it is the one
 *  running command. Never from the title's or description's wording, which the bot writes. */
export function approvalCommand(
  prompt: StructuredPromptItem,
  tools: readonly RunningTool[] = []
): string | null {
  const body = prompt.body
  if (body.kind !== 'approval') {
    return null
  }
  if (body.toolName) {
    if (!COMMAND_TOOLS.has(body.toolName.toLowerCase()) || !body.detail) {
      return null
    }
    try {
      return commandOf(JSON.parse(body.detail))
    } catch {
      return null
    }
  }
  const running = tools.filter(
    (t) => COMMAND_TOOLS.has(t.name.toLowerCase()) && commandOf(t.input) === body.title
  )
  return running.length === 1 ? body.title : null
}

function mailCard(
  mail: BotMailCommand,
  names: MailNames | undefined
): { text: string; summary: string } {
  if (mail.kind === 'reply') {
    const asker = names?.asker(mail.messageId) ?? 'the bot that asked'
    return { text: `Send this answer back to ${asker}?`, summary: mail.body }
  }
  const label = mail.purpose === 'question' ? 'Question' : 'Hand-off'
  return {
    text: `Send this to ${names?.recipient(mail.to) ?? mail.to}?`,
    // Bots often repeat the subject as the body (seen live): once is enough.
    summary: [`${label}: ${mail.subject}`, mail.body === mail.subject ? null : mail.body]
      .filter(Boolean)
      .join('\n\n')
  }
}

/** An Orca prompt as Chi sees it: plain words first, the raw command or full path only as a
 *  detail. `tools`: the bot's running tool calls, which say what an OpenCode approval is.
 *  Always returns a card, so a prompt is never silently dropped. */
export function okCardOf(
  prompt: StructuredPromptItem,
  tools: readonly RunningTool[] = [],
  names?: MailNames
): OkCard {
  const body = prompt.body
  if (body.kind === 'approval') {
    const buttons = approvalButtons(body.options)
    if (buttons.length === 0) {
      return advancedCard(prompt.itemId, body.title || body.displayName || null)
    }
    const command = approvalCommand(prompt, tools)
    const mail = command === null ? null : readBotMailCommand(command)
    if (mail && command !== null) {
      const allow = body.options.find((o) => o.intent === 'allow_once')
      return {
        id: prompt.itemId,
        ...mailCard(mail, names),
        detail: command,
        buttons,
        mail,
        ...(allow ? { allowOnceId: allow.id } : {})
      }
    }
    const text =
      body.description ??
      body.displayName ??
      approvalAction(body.title, body.toolName, tools) ??
      GENERIC
    // The real command when the window is sure of it: "Allow Bash?" tells Chi nothing.
    return { id: prompt.itemId, text, detail: command ?? (body.title || null), buttons }
  }
  if (body.questions?.length) {
    return advancedCard(prompt.itemId, body.question || null)
  }
  const buttons = ownLabels(body.options)
  return buttons.length === 0
    ? advancedCard(prompt.itemId, body.question || null)
    : { id: prompt.itemId, text: body.question, detail: null, buttons }
}
