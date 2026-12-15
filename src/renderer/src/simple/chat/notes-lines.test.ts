import { describe, expect, it } from 'vitest'
import { notesLines } from './notes-lines'

const note = { botId: 'b', added: [], removed: [], topics: [], otherChanges: 0 }

describe('notesLines', () => {
  it('says what the bot remembered and forgot, in plain words', () => {
    expect(
      notesLines({ ...note, added: ['Favourite tea is oolong.'], removed: ['Likes coffee.'] })
    ).toEqual(['Remembered: Favourite tea is oolong.', 'Forgot: Likes coffee.'])
  })

  it('names a changed note without its folder or file ending', () => {
    expect(notesLines({ ...note, topics: ['memory/may-gigs.md', 'memory/venues'] })).toEqual([
      'Updated its note “may-gigs”',
      'Updated its note “venues”'
    ])
  })

  it('still says something when only the notes file’s layout changed', () => {
    expect(notesLines({ ...note, otherChanges: 1 })).toEqual(['Tidied its notes'])
    expect(notesLines({ ...note, added: ['a'], otherChanges: 1 })).toEqual(['Remembered: a'])
    expect(notesLines(note)).toEqual(['Updated its notes'])
  })

  it('never shows a value that looks like a secret', () => {
    const lines = notesLines({
      ...note,
      added: ['key sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789']
    })
    expect(lines).toEqual(['Remembered something private'])
    expect(lines.join(' ')).not.toContain('sk-ant')
  })

  it('keeps a long list short, and a long fact to one line’s worth', () => {
    const lines = notesLines({ ...note, added: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] })
    expect(lines).toEqual([
      'Remembered: a',
      'Remembered: b',
      'Remembered: c',
      'Remembered: d',
      '…and 3 more'
    ])
    const [long] = notesLines({ ...note, added: ['x'.repeat(500)] })
    expect(long).toBe(`Remembered: ${'x'.repeat(200)}…`)
  })
})
