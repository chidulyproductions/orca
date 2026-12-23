/** One entry of a folder listing, as Orca reports it (a link is never followed). */
export type ListedEntry = { name: string; isDirectory: boolean; isSymlink: boolean }
type List = (folder: string) => Promise<readonly ListedEntry[]>

// Two names a Mac's disk treats as one: it ignores case and how accents are composed. Lower,
// upper, lower again: "ẞ" only meets "ss" that way.
const fold = (name: string): string =>
  name.normalize('NFKD').toLowerCase().toUpperCase().toLowerCase()

/** Whether a file really lies in the bot's home: every folder on the way down is a real
 *  folder and the file, if it exists, a real file. Claude follows a link without saying so (seen
 *  live, 2026-12-21), so a link planted in it would otherwise carry a write out of
 *  the home. `file`: the path inside the home, already checked by own-files.ts. `list`: the
 *  entries of a folder inside the home ('' is the home itself). Anything unclear is not real. */
export const ownFileIsReal = (file: string, list: List): Promise<boolean> =>
  isReal(file, list, false)

/** The same for a folder a bot wants to make: new, or already a real folder. */
export const ownFolderIsReal = (folder: string, list: List): Promise<boolean> =>
  isReal(folder, list, true)

async function isReal(path: string, list: List, endsInFolder: boolean): Promise<boolean> {
  const steps = path.split('/')
  let folder = ''
  for (const [index, step] of steps.entries()) {
    const entries = await list(folder)
    const same = entries.filter((entry) => fold(entry.name) === fold(step))
    const [only] = same
    if (only === undefined) {
      // Nothing by that name yet: the write makes real folders and a real file. Unless a link sits
      // in this folder under a name the disk matches in a way `fold` doesn't know: any link asks.
      return entries.every((entry) => entry.isSymlink === false)
    }
    const wantsFolder = endsInFolder || index < steps.length - 1
    if (
      same.length > 1 ||
      only.name !== step ||
      only.isSymlink !== false ||
      only.isDirectory !== wantsFolder
    ) {
      return false
    }
    folder = folder ? `${folder}/${step}` : step
  }
  return true
}
