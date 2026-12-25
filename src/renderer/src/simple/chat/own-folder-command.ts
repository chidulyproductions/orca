import { shellWords } from './orca-command'
import { plainName } from './own-files'

/** `folders`: their paths inside the bot's home. */
export type OwnFolders = { folders: string[] }

// A folder named like a note would stand where the note belongs (MEMORY.md, SOUL.md).
const folderName = (name: string): boolean => plainName(name) && !/\.md$/i.test(name)

/** The folders one plain `ls` names, or null when it is anything else. Flags come first: after a
 *  name, a Mac's ls takes `-l` for a file by that name, which could be a link. */
function listedFolders(command: string): string[] | null {
  const [program, ...rest] = shellWords(command) ?? []
  const first = rest.findIndex((word) => !/^-[1AadFhlRt]+$/.test(word))
  const names = first === -1 ? [] : rest.slice(first)
  return program === 'ls' && !names.some((word) => word.startsWith('-')) ? names : null
}

/** The new folders a command makes in the bot's own folder, when the whole command is one plain
 *  `mkdir` (with at most -p) and every folder it names is there. One plain `ls` of them may follow,
 *  as bots nearly always write it (Chi said yes, 2026-12-25). Null for everything else. Paths are
 *  compared as written, so `..`, `.` and `//` all fail; links are own-file-links.ts's part.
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
  if (more.length > 0) {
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
  if (!placed || (full > 0 && full < named.length)) {
    return null
  }
  if (list === undefined) {
    return { folders }
  }
  // It may show the home, what it made, or a folder on the way there: own-file-links.ts looks at
  // those. Any other name could be a link, and ls shows what is behind one.
  const shows = (path: string): boolean => {
    if (path.replace(/\/$/, '') === root) {
      return true
    }
    const shown = inside(path)
    return (
      shown !== null &&
      (path.startsWith('/') || full === 0) &&
      folders.some((folder) => `${folder}/`.startsWith(`${shown}/`))
    )
  }
  const listed = listedFolders(list)
  // Without a name it lists wherever the shell is, which only a bare mkdir has shown.
  const placedList = listed !== null && (listed.length > 0 || full === 0)
  return placedList && listed.every(shows) ? { folders } : null
}
