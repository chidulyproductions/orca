import { describe, expect, it } from 'vitest'
import { notesFileIsReal, type ListedEntry } from './notes-links'

const file = (name: string): ListedEntry => ({ name, isDirectory: false, isSymlink: false })
const dir = (name: string): ListedEntry => ({ name, isDirectory: true, isSymlink: false })
const link = (name: string, toFolder = false): ListedEntry => ({
  name,
  isDirectory: toFolder,
  isSymlink: true
})
/** A home whose folders hold these entries; an unlisted folder fails to read. */
const home =
  (folders: Record<string, ListedEntry[]>) =>
  async (folder: string): Promise<ListedEntry[]> => {
    const entries = folders[folder]
    if (!entries) {
      throw new Error(`ENOENT ${folder}`)
    }
    return entries
  }
const HOME = { '': [file('SOUL.md'), file('MEMORY.md'), file('AGENTS.md'), dir('memory')] }

describe('notesFileIsReal', () => {
  it('passes real files, and files and folders that are not there yet', async () => {
    const list = home({ ...HOME, memory: [file('gigs.md'), dir('journal')], 'memory/journal': [] })
    expect(await notesFileIsReal('SOUL.md', list)).toBe(true)
    expect(await notesFileIsReal('memory/gigs.md', list)).toBe(true)
    expect(await notesFileIsReal('memory/new.md', list)).toBe(true)
    expect(await notesFileIsReal('memory/journal/2026-12.md', list)).toBe(true)
    expect(await notesFileIsReal('memory/new-folder/a.md', list)).toBe(true)
    expect(await notesFileIsReal('MEMORY.md', home({ '': [dir('memory')] }))).toBe(true)
  })

  it('stops at a link, whether it is the file or a folder on the way', async () => {
    const linkedFile = home({ ...HOME, memory: [link('gigs.md')] })
    expect(await notesFileIsReal('memory/gigs.md', linkedFile)).toBe(false)
    expect(await notesFileIsReal('SOUL.md', home({ '': [link('SOUL.md')] }))).toBe(false)
    for (const memory of [link('memory'), link('memory', true)]) {
      const list = home({ '': [memory], memory: [file('gigs.md')] })
      expect(await notesFileIsReal('memory/gigs.md', list)).toBe(false)
      expect(await notesFileIsReal('memory/new.md', list)).toBe(false)
    }
    const deep = home({ ...HOME, memory: [link('journal', true)], 'memory/journal': [] })
    expect(await notesFileIsReal('memory/journal/2026-12.md', deep)).toBe(false)
  })

  it('stops when the name is taken by the wrong kind of thing', async () => {
    expect(await notesFileIsReal('memory/a.md', home({ '': [file('memory')] }))).toBe(false)
    const list = home({ ...HOME, memory: [dir('a.md')] })
    expect(await notesFileIsReal('memory/a.md', list)).toBe(false)
  })

  it('stops at a look-alike name a Mac’s disk would treat as the same', async () => {
    for (const name of ['Memory', 'MEMORY', 'ｍemory']) {
      const list = home({ '': [dir(name)], memory: [], [name]: [] })
      expect(await notesFileIsReal('memory/a.md', list), name).toBe(false)
    }
    // An accent makes a different name: a real folder beside it changes nothing.
    const accented = home({ '': [dir('memor\u0079\u0301')] })
    expect(await notesFileIsReal('memory/a.md', accented)).toBe(true)
    expect(await notesFileIsReal('SOUL.md', home({ '': [link('soul.md')] }))).toBe(false)
    // Real, but not the name written: which of the two the disk would use is not ours to guess.
    expect(await notesFileIsReal('memory/a.md', home({ '': [dir('Memory')], Memory: [] }))).toBe(
      false
    )
    expect(await notesFileIsReal('SOUL.md', home({ '': [file('SOUL.md'), link('soul.md')] }))).toBe(
      false
    )
    expect(await notesFileIsReal('SOUL.md', home({ '': [link('\u017fOUL.md')] }))).toBe(false)
    expect(await notesFileIsReal('SOUL.md', home({ '': [dir('soul.md'), file('SOUL.md')] }))).toBe(
      false
    )
    const accent = home({ ...HOME, memory: [link('cafe\u0301.md')] })
    expect(await notesFileIsReal('memory/caf\u00e9.md', accent)).toBe(false)
  })

  it('stops when the name is new but a link sits in the same folder', async () => {
    // The disk may match names in ways this code doesn't know; a link under any name asks.
    const list = home({ ...HOME, memory: [file('gigs.md'), link('elsewhere', true)] })
    expect(await notesFileIsReal('memory/new.md', list)).toBe(false)
    expect(await notesFileIsReal('memory/sub/new.md', list)).toBe(false)
    // An existing real file beside a link is still itself.
    expect(await notesFileIsReal('memory/gigs.md', list)).toBe(true)
    expect(await notesFileIsReal('MEMORY.md', home({ '': [dir('memory'), link('x')] }))).toBe(false)
  })

  it('knows a capital sharp s and "ss" are one name to a Mac’s disk', async () => {
    for (const name of ['\u1e9e', '\u00df', 'SS']) {
      const list = home({ ...HOME, memory: [dir(name)], [`memory/${name}`]: [] })
      expect(await notesFileIsReal('memory/ss/a.md', list), name).toBe(false)
    }
  })

  it('stops when Orca’s listing leaves out what kind an entry is', async () => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: an older server's entry, missing the field on purpose.
    const old = { name: 'SOUL.md', isDirectory: false } as ListedEntry
    expect(await notesFileIsReal('SOUL.md', home({ '': [old] }))).toBe(false)
  })

  it('fails, rather than passes, when a folder cannot be read', async () => {
    await expect(notesFileIsReal('SOUL.md', home({}))).rejects.toThrow('ENOENT')
    await expect(notesFileIsReal('memory/a.md', home(HOME))).rejects.toThrow('ENOENT')
  })
})
