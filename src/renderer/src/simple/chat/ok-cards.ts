import type { AgentJournalQuestion, StructuredPromptItem } from '../orca'
import { readBotMailCommand, type BotMailCommand } from './bot-mail-command'
import { readBotOfferCommand, type BotOfferCommand } from './bot-offer-command'
import { freeFileAsk, readFileAsk, type FileAsk } from './file-ask'
import { LOOK_TEXT, readLookOnlyCommand, type LookOnly } from './look-only-command'
import { readBotRoutineCommand, routineWords, type BotRoutine } from './bot-routine-command'
import { readBotTodoCommand, todoText, type BotTodo } from './bot-todo-command'
import { isNotesSearch } from './notes-search-command'
import { readOwnFileWrite } from './own-files'
import { readOwnFolderCommand, type OwnFolders } from './own-folder-command'
import { askedQuestions } from './question-picks'

export type OkButton = { optionId: string; label: string; primary: boolean }
export type OkCard = {
  id: string
  text: string
  detail: string | null
  buttons: OkButton[]
  /** Why Claude's own program asked about a file, when it said (see file-ask.ts): always in view,
   *  like `summary`. */
  warning?: string
  /** What the bot asks, when it takes more than one press: several questions, or his own words. */
  questions?: AgentJournalQuestion[]
  /** No buttons the simple window can offer: the card points Chi to Advanced instead. */
  openAdvanced?: true
  /** What is being sent or suggested, always in view (bot mail and bot offers only): it must not
   *  hide in details. */
  summary?: string
  /** The mail this approval would send to another bot, when its whole command is exactly that. */
  mail?: BotMailCommand
  /** The list this approval would only read, when its whole command is exactly that. */
  look?: LookOnly
  /** The new bot this approval would only suggest to Chi, when its whole command is exactly that. */
  offer?: BotOfferCommand
  /** The file in the bot's own folder this approval would save, when it writes exactly that and the
   *  window may answer it (see `mayAnswerFile`); `file` is its path inside the bot's home. */
  ownFile?: { file: string }
  /** What this approval would do with a to-do list, when its whole command is exactly that. */
  todo?: BotTodo
  /** The routine (or a lookup before one) this approval is for, when its whole command is that. */
  routine?: BotRoutine
  /** The folders this approval would only make in the bot's own folder. */
  ownFolders?: OwnFolders
  /** The whole command only searches the bot's own notes, and the window knows its folder. */
  search?: true
  /** With any of the fields above: the option that allows it this once, set only when the window
   *  may answer for Chi (see `mayAnswerFor`); no-press.ts then decides whether it does. Always set
   *  with `ownFile`. */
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
  const dismiss = options.find((o) => o.intent === 'reject_once')
  if (ok || dismiss) {
    return [
      ...(ok ? [{ optionId: ok.id, label: 'OK', primary: true }] : []),
      ...(dismiss ? [{ optionId: dismiss.id, label: 'Dismiss', primary: !ok }] : [])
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

const YOUR_MAC = 'your Mac'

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
// `path` first, as OpenCode reads it for the title.
const pathOf = (input: unknown): string | null =>
  stringField(input, ['path', 'filePath', 'file_path', 'notebook_path'])
export const commandOf = (input: unknown): string | null => stringField(input, ['command', 'cmd'])

/** The running tool calls an OpenCode approval's title fits: it is the very path or command the
 *  bot gave its tool (OpenCode 2.5.1). Never "ends the same", which a command could be made to. */
const fits = (title: string, tools: readonly RunningTool[]): RunningTool[] =>
  tools.filter((t) => pathOf(t.input) === title || commandOf(t.input) === title)

// Orca keeps only the start of a running tool's input over 16 KB, as `{ truncated, head, … }`.
const isCut = (input: unknown): boolean =>
  typeof input === 'object' && input !== null && Reflect.get(input, 'truncated') === true

/** What an approval with no description asks for, read from facts, never from a command's words:
 *  Claude's approval names its tool; OpenCode's carries only a title (the file's path, or the
 *  shell command), so it is read from the one running tool call it matches. Null when it can't be
 *  told apart safely. */
function approvalAction(
  title: string,
  toolName: string | undefined,
  tools: readonly RunningTool[],
  place: string
): string | null {
  if (toolName) {
    const name = toolName.toLowerCase()
    if (COMMAND_TOOLS.has(name)) {
      return `Wants to run a command on ${place}`
    }
    // Claude's own file tools never get here (file-ask.ts); this is for a name spelled otherwise.
    return FILE_TOOLS.has(name) ? 'Wants to save or edit a file' : null
  }
  const matches = fits(title, tools)
  const only = matches.length === 1 ? matches[0] : undefined
  return only && COMMAND_TOOLS.has(only.name.toLowerCase()) && commandOf(only.input) === title
    ? `Wants to run a command on ${place}`
    : null
}

/** An OpenCode approval's file card, when every tool call it fits writes that file. */
function openCodeFile(
  { title, toolName }: Approval,
  tools: readonly RunningTool[],
  botHome: string | null
): FileAsk | null {
  if (toolName) {
    return null
  }
  const matches = fits(title, tools)
  if (matches.length > 0) {
    return matches.every((t) => pathOf(t.input) === title)
      ? freeFileAsk(
          matches.map((t) => t.name),
          title,
          botHome
        )
      : null
  }
  // A big file's path is cut away with its input: told only when nothing else could be asking.
  const [only, ...others] = tools
  return only && others.length === 0 && isCut(only.input) && title.startsWith('/')
    ? freeFileAsk([only.name], title, botHome)
    : null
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
      // `command` alone, as Claude's Bash runs it: no second key can stand in for it.
      return stringField(JSON.parse(body.detail), ['command'])
    } catch {
      return null
    }
  }
  const running = tools.filter(
    (t) => COMMAND_TOOLS.has(t.name.toLowerCase()) && commandOf(t.input) === body.title
  )
  return running.length === 1 ? body.title : null
}

// A name the bot wrote, when the window can't match it to a bot: shown as its words, and short.
const quoted = (to: string): string => `“${to.length > 60 ? `${to.slice(0, 60)}…` : to}”`

function mailCard(
  mail: BotMailCommand,
  names: MailNames | undefined
): { text: string; summary: string } {
  if (mail.kind === 'reply') {
    // Named only when a bot on this computer really asked; never a guess at who gets it.
    const asker = names?.asker(mail.messageId)
    return {
      text: asker ? `Send this answer back to ${asker}?` : 'Send this reply?',
      summary: mail.body
    }
  }
  const label = mail.purpose === 'question' ? 'Question' : 'Hand-off'
  const recipient = names?.recipient(mail.to)
  return {
    // The headline names a bot only when the window knows which one; the bot's own wording for
    // the recipient goes below, marked as such.
    text: recipient ? `Send this to ${recipient}?` : 'Send this to another bot?',
    summary: [
      recipient ? null : `To: ${quoted(mail.to)}`,
      `${label}: ${mail.subject}`,
      // Bots often repeat the subject as the body (seen live): once is enough.
      mail.body === mail.subject ? null : mail.body
    ]
      .filter(Boolean)
      .join('\n\n')
  }
}

type Approval = Extract<StructuredPromptItem['body'], { kind: 'approval' }>

/** Whether the window may ever answer this approval for Chi. Not when Orca says a person must
 *  decide (one of Chi's own ask rules matched, or the approval is person-only). And only for
 *  Claude's own Bash tool, whose command is the tool's input: an OpenCode approval is matched to
 *  its command by its title, which is good enough to word a card but not to press it. */
function mayAnswerFor(body: Approval): boolean {
  return body.toolName === 'Bash' && body.personOnly !== true && body.matchedAskRule === undefined
}

// Why Claude says it asked, for plain Orca commands (seen live, 2026-12-14 to -16): its
// ordinary reason in ask mode, and the one for the taught "${ORCA_CLI_COMMAND:-orca}" form. A look
// goes whoever started the turn, so any other reason (a hook, a rule the window can't see) is left
// for Chi.
const PLAIN_ASK_REASONS: ReadonlySet<string> = new Set([
  'This command requires approval',
  'Contains expansion',
  // The same, as a newer Claude words it.
  "A variable in braces in this command can't be checked before it runs"
])
const askedForAPlainReason = (body: Approval): boolean =>
  body.decisionReason === undefined || PLAIN_ASK_REASONS.has(body.decisionReason)

/** Claude's ordinary asking about a command, said in so many words. An ask with no reason at all
 *  can come from a hook or an ask rule that gave none, so Chi may not allow it for good. */
export const isOrdinaryAsk = (body: Approval): boolean =>
  mayAnswerFor(body) &&
  body.decisionReason !== undefined &&
  (askedForAPlainReason(body) || body.decisionReason.startsWith('Contains shell syntax ('))

// Claude's one reason for asking about the notes search Orca teaches (seen live, 2026-12-23).
const askedForFindExec = (body: Approval): boolean =>
  body.blockedPath === undefined &&
  body.decisionReason?.startsWith("find with '-exec' executes commands or modifies files") === true

/** Whether the window may answer a file write for Chi: only when Orca gives no reason at all for
 *  the ask, which is how Claude asks for a file inside the bot's own folder in ask mode (seen live,
 *  2026-12-13 to -21). A path Claude itself places outside that folder comes with a reason, and
 *  stays Chi's. Claude gives no reason for a link that leads out: own-file-links.ts catches those. */
function mayAnswerFile(body: Approval): boolean {
  return (
    body.personOnly !== true &&
    body.matchedAskRule === undefined &&
    body.decisionReason === undefined &&
    body.blockedPath === undefined &&
    body.subject === undefined
  )
}

/** An Orca prompt as Chi sees it: plain words first, the raw command or full path only as a
 *  detail. `tools`: the bot's running tool calls, which say what an OpenCode approval is.
 *  `place`: the computer it would run on. `home`: the bot's own folder there, when the bot is on
 *  Claude and the approval is its own (not a helper's); otherwise null. `botHome`: that folder
 *  for a helper's approval and on any brain, to say when a file is not in it.
 *  Always returns a card, so a prompt is never silently dropped. */
export function okCardOf(
  prompt: StructuredPromptItem,
  tools: readonly RunningTool[] = [],
  names?: MailNames,
  place = YOUR_MAC,
  home: string | null = null,
  botHome: string | null = home
): OkCard {
  const body = prompt.body
  if (body.kind === 'approval') {
    const buttons = approvalButtons(body.options)
    if (buttons.length === 0) {
      return advancedCard(prompt.itemId, body.title || body.displayName || null)
    }
    const command = approvalCommand(prompt, tools)
    if (command !== null) {
      const allow = mayAnswerFor(body)
        ? body.options.find((o) => o.intent === 'allow_once')
        : undefined
      const answer = allow ? { allowOnceId: allow.id } : {}
      const mail = readBotMailCommand(command)
      if (mail) {
        const worded = mailCard(mail, names)
        return { id: prompt.itemId, ...worded, detail: command, buttons, mail, ...answer }
      }
      const plain = askedForAPlainReason(body) ? answer : {}
      const offer = readBotOfferCommand(command)
      if (offer) {
        const summary = `${offer.name}: ${offer.purpose}`
        const text = 'Wants to suggest a new bot'
        return { id: prompt.itemId, text, summary, detail: command, buttons, offer, ...plain }
      }
      const look = readLookOnlyCommand(command)
      if (look) {
        const text = LOOK_TEXT[look]
        return { id: prompt.itemId, text, detail: command, buttons, look, ...plain }
      }
      const todo = readBotTodoCommand(command)
      if (todo) {
        const summary = todo.does === 'add' ? { summary: todo.title } : {}
        const text = todoText(todo)
        return { id: prompt.itemId, text, ...summary, detail: command, buttons, todo, ...plain }
      }
      const routine = readBotRoutineCommand(command)
      if (routine) {
        return {
          id: prompt.itemId,
          ...routineWords(routine),
          detail: command,
          buttons,
          routine,
          ...plain
        }
      }
      const ownFolders = readOwnFolderCommand(command, home, body.blockedPath)
      if (ownFolders) {
        const text =
          ownFolders.folders.length > 1 ? 'Wants to make folders' : 'Wants to make a folder'
        const summary = ownFolders.folders.join('\n')
        return { id: prompt.itemId, text, summary, detail: command, buttons, ownFolders, ...plain }
      }
      if (home !== null && isNotesSearch(command)) {
        const text = 'Wants to search its own notes'
        const known = askedForFindExec(body) ? answer : {}
        return { id: prompt.itemId, text, detail: command, buttons, search: true, ...known }
      }
    }
    const file = readFileAsk(body, botHome) ?? openCodeFile(body, tools, botHome)
    // A file card gets the window's own sentence, never the approval's words for it.
    const text =
      file?.text ??
      body.description ??
      body.displayName ??
      approvalAction(body.title, body.toolName, tools, place) ??
      `Wants to run something on ${place}`
    // The real command or path when the window is sure of it: "Allow Bash?" tells Chi nothing.
    const card = {
      id: prompt.itemId,
      text,
      detail: file?.detail ?? command ?? (body.title || null),
      buttons,
      ...(file?.warning ? { warning: file.warning } : {})
    }
    // Worded like any other file card: until the disk has been looked at (own-file-links.ts), the
    // window doesn't claim the file is the bot's own.
    const saved = mayAnswerFile(body) ? readOwnFileWrite(body.toolName, body.detail, home) : null
    const allow = saved ? body.options.find((o) => o.intent === 'allow_once') : undefined
    return saved && allow
      ? {
          ...card,
          ownFile: { file: saved.file },
          allowOnceId: allow.id
        }
      : card
  }
  const questions = askedQuestions(body)
  if (questions) {
    return questions.length > 0
      ? { id: prompt.itemId, text: body.question, detail: null, buttons: [], questions }
      : advancedCard(prompt.itemId, body.question || null)
  }
  const buttons = ownLabels(body.options)
  return buttons.length === 0
    ? advancedCard(prompt.itemId, body.question || null)
    : { id: prompt.itemId, text: body.question, detail: null, buttons }
}
