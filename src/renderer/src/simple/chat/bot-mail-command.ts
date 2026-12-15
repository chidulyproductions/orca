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

// The only ways the Orca CLI is named in a bot's command: the line Orca teaches bots, and the
// plain names. A path, a prefix (sudo, env, VAR=x) or another variable is some other program.
const CLI_NAMES: ReadonlySet<string> = new Set(['orca', 'orca-dev', 'orca-ide'])
const CLI_VARIABLE = '"${ORCA_CLI_COMMAND:-orca}"'

// Longer than any real hand-off line; a longer one may have been cut on its way here.
const MAX_COMMAND_LENGTH = 4000

// Outside quotes only these are plain text. Everything else there (; | & < > $ ` ( ) { } * ? ~ #
// ! and a line break) can chain, redirect, expand or comment, so the command is not "just mail".
const PLAIN = /[A-Za-z0-9_\-:./=@,+%]/

/** Splits a command into its words exactly as a shell would, or null when any part of it could
 *  mean more than its plain words: the answer decides whether Chi is asked, so anything this can't
 *  read with certainty is refused, never guessed. */
function shellWords(command: string): string[] | null {
  const words: string[] = []
  let word: string | null = null
  let i = 0
  while (i < command.length) {
    const c = command.charAt(i)
    if (c === ' ' || c === '\t') {
      if (word !== null) {
        words.push(word)
        word = null
      }
      i += 1
    } else if (c === "'") {
      const end = command.indexOf("'", i + 1)
      if (end === -1) {
        return null
      }
      word = (word ?? '') + command.slice(i + 1, end)
      i = end + 1
    } else if (c === '"') {
      const end = command.indexOf('"', i + 1)
      const inside = end === -1 ? null : command.slice(i + 1, end)
      // Inside double quotes the shell still expands $ and ` and reads \ as an escape.
      if (inside === null || /[$`\\!]/.test(inside)) {
        return null
      }
      word = (word ?? '') + inside
      i = end + 1
    } else if (c === '\\' && command.charAt(i + 1) === "'") {
      // 'it'\''s': the one escape bots write, for an apostrophe inside single quotes.
      word = `${word ?? ''}'`
      i += 2
    } else if (c === '=' && word === null) {
      // zsh swaps an unquoted word that starts with = for a program's path (=ls is /bin/ls).
      return null
    } else if (PLAIN.test(c)) {
      word = (word ?? '') + c
      i += 1
    } else {
      return null
    }
  }
  if (word !== null) {
    words.push(word)
  }
  return words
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

// Bots often end a command by folding its errors into its output and keeping the first or last
// lines ("2>&1 | head -40", seen live 2026-12-14). Both only trim what the bot reads back; no
// other redirect or pipe is let through.
const OUTPUT_TRIM = /(?: 2>&1)?(?: \| (?:head|tail) -(?:n )?\d{1,4})?$/

/** The mail a command sends, when the whole command is one plain `orchestration send` to a bot on
 *  this computer or one plain `orchestration reply`, and nothing else. Null for everything else. */
export function readBotMailCommand(full: string): BotMailCommand | null {
  if (full.length > MAX_COMMAND_LENGTH) {
    return null
  }
  const command = full.replace(OUTPUT_TRIM, '')
  const taught = command.startsWith(`${CLI_VARIABLE} `)
  const words = shellWords(taught ? command.slice(CLI_VARIABLE.length) : command)
  if (!words) {
    return null
  }
  if (!taught && !CLI_NAMES.has(words.shift() ?? '')) {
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
