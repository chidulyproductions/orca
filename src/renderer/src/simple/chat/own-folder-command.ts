import { shellWords } from './orca-command'
import { plainName } from './own-files'

/** `folders`: their paths inside the bot's home. */
export type OwnFolders = {
  folders: string[]
  /** It also lists what it made (`mkdir … && ls …`), as bots nearly always do (seen live,
   *  2026-12-23). */
  thenLists?: true
}

/** Off until Chi says yes (docs/needs-chi.md): what he agreed to is one plain command, so a folder
 *  made and then listed still asks. */
export const LIST_AFTER_FOLDER_GOES = false

// A folder named like a note would stand where the note belongs (MEMORY.md, SOUL.md).
const folderName = (name: string): boolean => plainName(name) && !/\.md$/i.test(name)

/** Whether it is one plain `ls` of this folder, or of plain names in it. */
function isPlainList(command: string, inside: (path: string) => string | null): boolean {
  const [program, ...rest] = shellWords(command) ?? []
  return (
    program === 'ls' && rest.every((word) => /^-[1adhlFR]+$/.test(word) || inside(word) !== null)
  )
}

/** The new folders a command makes in the bot's own folder, when the whole command is one plain
 *  `mkdir` (with at most -p, and at most one plain `ls` after it) and every folder it names is
 *  there. Null for everything else. Paths are compared as written, so `..`, `.` and `//` all fail;
 *  links are own-file-links.ts's part.
 *  `blockedPath`: the full path Claude says it asks about. A bare name starts from wherever the
 *  shell is, which only this shows, so without it nothing is assumed. */
export function readOwnFolderCommand(
  command: string,
  home: string | null,
  blockedPath: string | undefined
): OwnFolders | null {
  const root = home?.replace(/\/+$/, '') ?? ''
  if (!root.startsWith('/')) {
    return null
  }
  const inside = (path: string): string | null => {
    const plain = path.replace(/\/$/, '')
    const folder = plain.startsWith(`${root}/`) ? plain.slice(root.length + 1) : plain
    // A path still starting with / is somewhere else: its first step is empty, which no name is.
    return !folder.startsWith('-') && folder.split('/').every(folderName) ? folder : null
  }
  // Split before reading: an && inside quotes leaves both halves with an open quote, so neither reads.
  const [make = '', list, ...more] = command.split(' && ')
  if (more.length > 0 || (list !== undefined && !isPlainList(list, inside))) {
    return null
  }
  const [program, ...rest] = shellWords(make) ?? []
  const named = rest[0] === '-p' ? rest.slice(1) : rest
  const folders = named.flatMap((path) => inside(path) ?? [])
  if (program !== 'mkdir' || named.length === 0 || folders.length !== named.length) {
    return null
  }
  // Claude names one of them. Bare and full names mixed: it could be a full one, which says nothing
  // about where the bare ones land.
  const full = named.filter((path) => path.startsWith('/')).length
  // Only one name may fit that path. With two (`gig-bot/sets sets` from the folder above), it could
  // be the other one, and the shell somewhere else.
  const fitting = folders.filter((folder) => blockedPath?.endsWith(`/${folder}`))
  const placed = fitting.length === 1 && blockedPath === `${root}/${fitting[0]}`
  return placed && (full === 0 || full === named.length)
    ? { folders, ...(list === undefined ? {} : { thenLists: true as const }) }
    : null
}
