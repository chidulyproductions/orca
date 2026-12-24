import type { NativeChatMessage } from '../orca'
import { readEmailCommand, type Email, type EmailCommand } from './email-command'
import { readBotTodoCommand } from './bot-todo-command'
import { readLookOnlyCommand } from './look-only-command'
import { commandOf } from './ok-cards'
import { orcaCommandWords } from './orca-command'

type Save = Exclude<EmailCommand, { does: 'send' }>

/** A draft as it was last saved in this chat: the people and subject as Gmail has them. `body` is
 *  null when the chat doesn't say what it is. `quotes`: more text follows it, from the email it
 *  answers or passes on. */
export type SavedDraft = Email & { quotes: boolean }

const SAVED =
  /^(Reply draft|Forward draft|Draft) (gmail:draft:[\w-]+) (?:updated|saved) for (\S+) in /
// In the order Orca prints them, each at most once.
const FIELDS = ['Subject', 'To', 'Cc', 'Bcc', 'Attached'] as const

/** What Gmail holds, a line for each, between Orca's marks: `<<<` and as many `>`. Null unless every
 *  line is one of those in its place, so nothing that was cut off or made up is taken for it. */
function readHeld(lines: readonly string[]): Map<string, string> | null {
  const from = lines.findIndex((line) => /^<{3,}$/.test(line))
  const upTo = lines.indexOf('>'.repeat(lines[from]?.length ?? 0))
  if (from === -1 || upTo <= from) {
    return null
  }
  const out = new Map<string, string>()
  let next = 0
  for (const line of lines.slice(from + 1, upTo)) {
    const at = FIELDS.findIndex((name, i) => i >= next && line.startsWith(`${name}: `))
    const name = FIELDS[at]
    if (name === undefined) {
      return null
    }
    out.set(name, line.slice(name.length + 2))
    next = at + 1
  }
  return out.has('Subject') ? out : null
}

/** Orca's own report of a saved draft. */
function readReport(output: string): { ref: string; quotes: boolean; people: Email } | null {
  const lines = output.split('\n')
  const saved = SAVED.exec(lines[0] ?? '')
  const held = readHeld(lines)
  if (!saved?.[2] || !saved[3] || !held) {
    return null
  }
  return {
    ref: saved[2],
    quotes: saved[1] !== 'Draft',
    people: {
      from: saved[3],
      to: held.get('To') ?? null,
      cc: held.get('Cc') ?? null,
      bcc: held.get('Bcc') ?? null,
      attached: held.get('Attached') ?? null,
      subject: held.get('Subject') ?? null,
      body: null
    }
  }
}

/** Whether Orca kept only the start of a command, so what it does isn't known. */
const isCut = (input: unknown): boolean =>
  typeof input === 'object' && input !== null && 'truncated' in input && input.truncated === true

// Claude's own tools that can't reach Gmail. A helper, a server's tool or one not known here might.
const HARMLESS: ReadonlySet<string> = new Set([
  'Read',
  'Glob',
  'Grep',
  'LS',
  'TodoWrite',
  'WebFetch',
  'WebSearch',
  'Write',
  'Edit',
  'MultiEdit'
])
const LEAVES_WORDS: ReadonlySet<string> = new Set([
  'search',
  'read',
  'archive',
  'label',
  'mark-read'
])

/** Whether a tool call surely changes no draft. A command counts only when it is known whole: one
 *  could name Gmail in a way no search for the word finds, or run a file that does. */
function leavesDrafts(name: string, command: string | null): boolean {
  if (command === null) {
    return HARMLESS.has(name)
  }
  const [noun, verb = ''] = orcaCommandWords(command) ?? []
  return (
    (noun === 'gmail' && LEAVES_WORDS.has(verb)) ||
    readLookOnlyCommand(command) !== null ||
    readBotTodoCommand(command) !== null
  )
}

/** The drafts this chat saved, by their Gmail ref, as each was left. What can't be followed is
 *  forgotten, so a card never shows words that may no longer be the draft's. */
export function savedDrafts(messages: readonly NativeChatMessage[]): Map<string, SavedDraft> {
  const drafts = new Map<string, SavedDraft>()
  // Commands that are saving one, with what the draft was before.
  const saving = new Map<string, { email: Save; before: SavedDraft | undefined }>()
  for (const block of messages.flatMap((m) => m.blocks)) {
    if (block.type === 'tool-call') {
      const command = commandOf(block.input)
      const email = command === null || isCut(block.input) ? null : readEmailCommand(command)
      if (email === null) {
        if (isCut(block.input) || !leavesDrafts(block.name, command)) {
          drafts.clear()
          // One being saved right now may be changed after its report as well.
          saving.clear()
        }
        continue
      }
      if (email.does === 'send') {
        continue
      }
      const before = email.does === 'change' ? drafts.get(email.ref) : undefined
      if (email.does === 'change') {
        // Unknown until its report is in, and for good when none comes.
        drafts.delete(email.ref)
      }
      if (block.callId) {
        saving.set(block.callId, { email, before })
      }
    } else if (block.type === 'tool-result' && block.callId) {
      const { email, before } = saving.get(block.callId) ?? {}
      const report = email && readReport(block.output)
      if (!email || !report || (email.does === 'change' && email.ref !== report.ref)) {
        continue
      }
      // A new text replaces all there was, a quoted email included.
      const replaced = email.does === 'change' && email.email.body !== null
      drafts.set(report.ref, {
        ...report.people,
        body: email.email.body ?? before?.body ?? null,
        quotes: !replaced && (email.does === 'save' ? report.quotes : (before?.quotes ?? false))
      })
    }
  }
  return drafts
}
