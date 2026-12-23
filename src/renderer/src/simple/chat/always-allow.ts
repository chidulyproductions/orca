import { orcaCommandWords, shellWords } from './orca-command'

// Decision 3 (docs/designs/always-allow.md): never for deleting, sending, spending or files outside
// the bot's folder. No window can prove that of any command, so "Always allow" is offered only when
// every part of the command is known to do nothing but look. None of them names a file to read: a
// name can be a link leading out, and starts from wherever the shell is. (Claude reads files in the
// bot's folder without asking anyway.)

// Orca's own lookups, with how many plain words may follow. Left out: every list that "Ask first"
// is about (bots, chats, routines, projects, to-dos), or this would be a way around it.
const ORCA_LOOKUPS: readonly { path: readonly string[]; names: number }[] = [
  { path: ['automations', 'trigger-options'], names: 0 },
  { path: ['bot', 'connectors'], names: 0 },
  { path: ['skills', 'get'], names: 1 },
  { path: ['skills', 'list'], names: 0 }
]
// Only these: `--offer` puts up a card, `--environment` and `--pairing-code` reach another computer.
const ALONE: ReadonlySet<string> = new Set(['--full', '--json'])
const WITH_VALUE: ReadonlySet<string> = new Set(['--bot', '--reference'])

function orcaLooks(command: string): boolean {
  const words = orcaCommandWords(command)
  const known = ORCA_LOOKUPS.find(({ path }) => path.every((word, i) => words?.[i] === word))
  if (!words || !known) {
    return false
  }
  let names = 0
  for (let i = known.path.length; i < words.length; i += 1) {
    const word = words[i] ?? ''
    if (WITH_VALUE.has(word)) {
      i += 1
      if (words[i] === undefined || words[i]?.startsWith('-')) {
        return false
      }
    } else if (word.startsWith('-')) {
      if (!ALONE.has(word)) {
        return false
      }
    } else {
      names += 1
    }
  }
  return names <= known.names
}

/** Finder only: opening a file could run it. Full paths, as a bare name starts from the shell's
 *  own place. */
function showsInFinder(words: readonly string[], root: string): boolean {
  const [first, second, ...more] = words
  if (first !== '-R') {
    return second === undefined && first?.replace(/\/$/, '') === root
  }
  return (
    more.length === 0 &&
    second?.startsWith(`${root}/`) === true &&
    second
      .slice(root.length + 1)
      .replace(/\/$/, '')
      .split('/')
      .every((step) => step !== '' && !step.startsWith('.'))
  )
}

/** Programs that only print, or only trim what the part before them printed. */
function onlyPrints(program: string, words: readonly string[]): boolean {
  switch (program) {
    case 'pwd':
      return words.length === 0
    case 'echo':
      return words.every((word) => !word.startsWith('-'))
    case 'date':
      return words.length === 0 || (words.length === 1 && words[0]?.startsWith('+') === true)
    case 'head':
    case 'tail':
      return /^-(?:n )?\d{1,6}$/.test(words.join(' '))
    default:
      return false
  }
}

/** Whether this exact command may be allowed for good for the bot whose own folder is `home`. */
export function mayAlwaysAllow(command: string, home: string | null): boolean {
  const root = home?.replace(/\/+$/, '') ?? ''
  if (!root.startsWith('/') || command.length > 2000) {
    return false
  }
  // Split before reading: a joiner inside quotes leaves its left half with an open quote, which
  // doesn't read.
  return command.split(/ (?:&&|\|\||\|) | ?; /).every((part) => {
    if (orcaLooks(part)) {
      return true
    }
    const [program = '', ...words] = shellWords(part) ?? []
    return program === 'open' ? showsInFinder(words, root) : onlyPrints(program, words)
  })
}
