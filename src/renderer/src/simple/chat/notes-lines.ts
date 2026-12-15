import { botMemoryUpdatedRows, type BotMemoryUpdatedNote } from '../orca'

const MAX_LINES = 4
const MAX_CHARS = 200
// What Orca's receipt puts in place of a value that looks like a secret.
const HIDDEN = 'value hidden'

const short = (text: string): string =>
  text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}…` : text

// A changed note arrives as its file, "memory/may-gigs.md"; Chi knows it by its name.
const noteName = (file: string): string => file.replace(/^memory\//, '').replace(/\.md$/, '')

/** Orca's "Memory updated" receipt in plain words, one line per change (design §4, "What a bot
 *  saved to its notes"). It reports something already done, so it is never a card to answer. */
export function notesLines(note: BotMemoryUpdatedNote): string[] {
  const lines = botMemoryUpdatedRows(note).map((row) => {
    if (row.text === HIDDEN) {
      return row.change === 'removed' ? 'Forgot something private' : 'Remembered something private'
    }
    switch (row.change) {
      case 'added':
        return `Remembered: ${short(row.text)}`
      case 'removed':
        return `Forgot: ${short(row.text)}`
      case 'noteChanged':
        return `Updated its note “${short(noteName(row.text))}”`
    }
  })
  if (lines.length === 0) {
    return [note.otherChanges > 0 ? 'Tidied its notes' : 'Updated its notes']
  }
  return lines.length > MAX_LINES + 1
    ? [...lines.slice(0, MAX_LINES), `…and ${lines.length - MAX_LINES} more`]
    : lines
}
