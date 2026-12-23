import type { ListedEntry } from './own-file-links'

// One quoted search text: nothing the shell would expand, and not a flag (grep's -f reads a file).
const TEXT = `(?:'(?!-)[^'\\n]+'|"(?!-)[^"$\`\\\\!\\n]+")`
// grep's flags that only change what is matched or printed, and -r, which follows no link it meets
// (-R does).
const GREP = `grep(?: -[iHhnEFwlcr]+)+ ${TEXT}`
const QUIET = '(?: 2>/dev/null)?'
const FIND = `find memory -maxdepth [12] (?:-type f )?-name '\\*\\.md' -exec ${GREP} \\{\\} (?:\\+|\\\\;)${QUIET}`
const TOP = `${GREP}(?: MEMORY\\.md| SOUL\\.md| memory/?){1,3}${QUIET}`
const SAY = `echo (?:'[^'\\n]*'|"[^"$\`\\\\!\\n]*")`
const PIECE = `(?:${FIND}|${TOP}|${SAY})`
const SEARCH = new RegExp(
  `^(?=.*find memory )${PIECE}(?: ?(?:;|&&|\\|\\|) ${PIECE})*(?: \\| head -(?:n )?\\d{1,4})?$`
)

/** Whether the whole command only searches the bot's own notes, in the form Orca teaches it
 *  (main/bots/bot-preamble.ts). Claude asks about that one because of its `-exec`. */
export const isNotesSearch = (command: string): boolean =>
  command.length <= 4000 && SEARCH.test(command)

const fold = (name: string): string => name.normalize('NFKD').toLowerCase()

/** Whether everything that search reads is really in the bot's folder: find hands a link to grep,
 *  which follows it. `list`: the entries of a folder inside the home ('' is the home itself). */
export async function notesAreReal(
  list: (folder: string) => Promise<readonly ListedEntry[]>
): Promise<boolean> {
  const read = (await list('')).filter(({ name }) =>
    ['memory', 'memory.md', 'soul.md'].includes(fold(name))
  )
  if (read.some((entry) => entry.isSymlink !== false)) {
    return false
  }
  // The Mac's disk takes "Memory" for "memory" too, so any spelling but the plain one is unclear.
  const folder = read.filter(({ name }) => fold(name) === 'memory')
  if (folder.length === 0) {
    return true
  }
  if (folder.length > 1 || folder[0]?.name !== 'memory' || !folder[0].isDirectory) {
    return false
  }
  const notes = await list('memory')
  const inside = await Promise.all(
    notes.filter((e) => e.isDirectory).map((e) => list(`memory/${e.name}`))
  )
  return [...notes, ...inside.flat()].every((entry) => entry.isSymlink === false)
}
