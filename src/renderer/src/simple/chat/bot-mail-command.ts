import { orcaCommandWords } from './orca-command'

/** A bot's mail to another bot, read from the exact shell command an approval is for. */
export type BotMailCommand =
  | {
      kind: 'send'
      purpose: 'question' | 'handoff'
      /** The recipient as written after `bot:`: a bot's name or its id. */
      to: string
      subject: string
      body: string | null
      /** The sender address the command claims, when it gives one. */
      from: string | null
    }
  | {
      kind: 'reply'
      /** The mail this answers. */
      messageId: string
      /** The sender address the command claims, when it gives one. */
      from: string | null
      body: string
    }

/** Reads `--flag value` pairs, each flag at most once and only from `allowed`. */
function flags(words: readonly string[], allowed: ReadonlySet<string>): Map<string, string> | null {
  const out = new Map<string, string>()
  for (let i = 0; i < words.length; i += 2) {
    const flag = words[i]
    const value = words[i + 1]
    if (flag === undefined || value === undefined || !allowed.has(flag) || out.has(flag)) {
      return null
    }
    // Orca's CLI reads any word starting with -- as a flag even where a value is due (quoted or
    // not), so "--body --file=x" would attach a file. Such a value is never plain text.
    if (value.startsWith('--')) {
      return null
    }
    out.set(flag, value)
  }
  return out
}

// Left out on purpose, so a command using them still asks: --on / --on-client / --pairing-code /
// --environment (another computer), --file / --item (sends files), --body-file (reads a file),
// --chat, --priority, --interrupt, --delivery. --from is read, and checked by the rule: it must
// be the sending chat's own address.
const SEND_FLAGS: ReadonlySet<string> = new Set(['--to', '--type', '--subject', '--body', '--from'])
const REPLY_FLAGS: ReadonlySet<string> = new Set(['--id', '--from', '--body'])

/** The mail a command sends, when the whole command is one plain `orchestration send` to a bot on
 *  this computer or one plain `orchestration reply`, and nothing else. Null for everything else. */
export function readBotMailCommand(full: string): BotMailCommand | null {
  const words = orcaCommandWords(full)
  if (!words) {
    return null
  }
  const [group, verb, ...rest] = words
  if (group !== 'orchestration') {
    return null
  }
  if (verb === 'send') {
    const f = flags(rest, SEND_FLAGS)
    const to = f?.get('--to')
    const purpose = f?.get('--type')
    const subject = f?.get('--subject')
    if (!to?.startsWith('bot:') || to.length <= 4 || !subject) {
      return null
    }
    if (purpose !== 'question' && purpose !== 'handoff') {
      return null
    }
    return {
      kind: 'send',
      purpose,
      to: to.slice(4),
      subject,
      body: f?.get('--body') ?? null,
      from: f?.get('--from') ?? null
    }
  }
  if (verb === 'reply') {
    const f = flags(rest, REPLY_FLAGS)
    const messageId = f?.get('--id')
    const body = f?.get('--body')
    if (!messageId || !/^[A-Za-z0-9_-]+$/.test(messageId) || body === undefined) {
      return null
    }
    return { kind: 'reply', messageId, from: f?.get('--from') ?? null, body }
  }
  return null
}
