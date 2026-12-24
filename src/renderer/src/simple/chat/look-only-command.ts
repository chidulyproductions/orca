import { orcaCommandWords } from './orca-command'

/** A list a bot may look at without an OK card: reading it changes nothing of Chi's and sends
 *  nothing out. (The list of bots also asks each paired computer for its bots.) */
export type LookOnly = 'bots' | 'chats' | 'routines' | 'projects'

// Worded from the command itself, never from the bot's description of it.
export const LOOK_TEXT: Record<LookOnly, string> = {
  bots: 'Wants to see your list of bots',
  chats: 'Wants to see its own list of chats',
  routines: 'Wants to see your list of routines',
  projects: 'Wants to see your list of projects'
}

// Each list's exact words, then the only flags it may carry. Left out on purpose, so a command
// using them still asks: --json (prints the whole record: other bots' routine prompts, a project's
// hook scripts), --pairing-code / --environment (another Orca), `bot chats --bot` (another bot's
// chats, with what it was last asked and said), and every other Orca command.
const NO_FLAGS: ReadonlySet<string> = new Set()
const LOOKS: readonly { path: readonly string[]; flags: ReadonlySet<string>; look: LookOnly }[] = [
  { path: ['bot', 'list'], flags: NO_FLAGS, look: 'bots' },
  // --all: its own closed chats too.
  { path: ['bot', 'chats'], flags: new Set(['--all']), look: 'chats' },
  { path: ['automations', 'list'], flags: NO_FLAGS, look: 'routines' },
  { path: ['repo', 'list'], flags: NO_FLAGS, look: 'projects' }
]

/** Which list a command reads, when the whole command is exactly one of the lists above and
 *  nothing else. Null for everything else. */
export function readLookOnlyCommand(full: string): LookOnly | null {
  const words = orcaCommandWords(full)
  if (!words) {
    return null
  }
  for (const { path, flags, look } of LOOKS) {
    const rest = words.slice(path.length)
    if (
      path.every((word, i) => words[i] === word) &&
      rest.every((word, i) => flags.has(word) && rest.indexOf(word) === i)
    ) {
      return look
    }
  }
  return null
}
