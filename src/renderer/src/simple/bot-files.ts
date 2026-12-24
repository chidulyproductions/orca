import { plainName } from './chat/own-files'
import type { DirEntry } from './orca'

const LONGEST = 200_000
const BY_NAME = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

/** What of a bot's folder Chi sees: its work, not hidden files or its own rules, and no links, which
 *  can lead anywhere. */
export const listedFiles = (entries: readonly DirEntry[]): DirEntry[] =>
  entries
    .filter((e) => plainName(e.name) && !e.isSymlink)
    .toSorted(
      (a, b) => Number(b.isDirectory) - Number(a.isDirectory) || BY_NAME.compare(a.name, b.name)
    )

// A web page or a script would run what the bot wrote in it, so only kinds that just show something.
const OPENS =
  /\.(pdf|txt|md|csv|rtf|docx?|xlsx?|pptx?|pages|numbers|key|png|jpe?g|gif|webp|heic|mp3|wav|aiff?|m4a|flac|mp4|mov)$/i

export const opensInApp = (name: string): boolean => OPENS.test(name)

export type FileShown =
  | { kind: 'notes'; text: string }
  | { kind: 'text'; text: string; cut: boolean }
  | { kind: 'picture'; src: string }
  | { kind: 'other' }

/** How a file is drawn in the window; `other` only opens in its own app. */
export function fileShown(
  name: string,
  read: { content: string; isBinary: boolean; mimeType?: string }
): FileShown {
  if (read.isBinary) {
    return read.content !== '' && read.mimeType?.startsWith('image/')
      ? { kind: 'picture', src: `data:${read.mimeType};base64,${read.content}` }
      : { kind: 'other' }
  }
  const cut = read.content.length > LONGEST
  return /\.(md|markdown)$/i.test(name) && !cut
    ? { kind: 'notes', text: read.content }
    : { kind: 'text', text: read.content.slice(0, LONGEST), cut }
}
