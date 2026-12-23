/** Reading the exact shell command an approval is for, when it is one plain call of the Orca CLI.
 *  Shared by everything that lets a command through without an OK card. */

// The only ways the Orca CLI is named in a bot's command: the line Orca teaches bots, and the
// plain names it has on a Mac. A path, a prefix (sudo, env, VAR=x), another variable or a name
// that is no program here (Linux's orca-ide) is some other program.
const CLI_NAMES: ReadonlySet<string> = new Set(['orca', 'orca-dev'])
const CLI_VARIABLE = '"${ORCA_CLI_COMMAND:-orca}"'

// Longer than any real command of these kinds; a longer one may have been cut on its way here.
const MAX_COMMAND_LENGTH = 4000

// Outside quotes only these are plain text. Everything else there (; | & < > $ ` ( ) { } * ? ~ #
// ! and a line break) can chain, redirect, expand or comment, so the command is more than its plain words.
const PLAIN = /[A-Za-z0-9_\-:./=@,+%]/

/** Splits a command into its words exactly as a shell would, or null when any part of it could
 *  mean more than its plain words: the answer decides whether Chi is asked, so anything this can't
 *  read with certainty is refused, never guessed. */
export function shellWords(command: string): string[] | null {
  if (command.length > MAX_COMMAND_LENGTH) {
    return null
  }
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
    } else if (c === '=' && !word) {
      // zsh swaps a word that starts with an unquoted = for a program's path (=ls is /bin/ls),
      // even behind empty quotes.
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

// Bots often end a command by folding its errors into its output and keeping the first or last
// lines ("2>&1 | head -40", seen live 2026-12-14). Both only trim what the bot reads back; no
// other redirect or pipe is let through.
const OUTPUT_TRIM = /(?: 2>&1)?(?: \| (?:head|tail) -(?:n )?\d{1,4})?$/

/** The words after the CLI's name, when the whole command is one plain call of the Orca CLI (with
 *  at most an output trim at its end). Null for anything else, and for anything that can't be read
 *  with certainty. */
export function orcaCommandWords(full: string): string[] | null {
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
  return words
}

/** Reads `--flag value` pairs, each flag at most once and only from `allowed`. `alone`: flags that
 *  take no value; one that is given maps to ''. */
export function flagPairs(
  words: readonly string[],
  allowed: ReadonlySet<string>,
  alone: readonly string[] = []
): Map<string, string> | null {
  const out = new Map<string, string>()
  let i = 0
  while (i < words.length) {
    const flag = words[i]
    if (flag === undefined || out.has(flag)) {
      return null
    }
    if (alone.includes(flag)) {
      out.set(flag, '')
      i += 1
      continue
    }
    const value = words[i + 1]
    // Orca's CLI reads any word starting with -- as a flag even where a value is due (quoted or
    // not), so "--body --file=x" would attach a file. Such a value is never plain text.
    if (value === undefined || !allowed.has(flag) || value.startsWith('--')) {
      return null
    }
    out.set(flag, value)
    i += 2
  }
  return out
}
