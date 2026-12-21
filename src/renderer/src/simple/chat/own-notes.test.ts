import { describe, expect, it } from 'vitest'
import { readOwnNotesWrite } from './own-notes'

const HOME = '/Users/chi/.orca/bots/gig-bot'
const input = (file_path: unknown, extra: object = {}): string =>
  JSON.stringify({ file_path, content: 'x', ...extra }, null, 2)
const read = (path: unknown, tool = 'Write', home: string | null = HOME): unknown =>
  readOwnNotesWrite(tool, input(path), home)

describe('readOwnNotesWrite', () => {
  it('reads the bot’s description and its memory, written or edited', () => {
    expect(read(`${HOME}/SOUL.md`)).toEqual({
      notes: 'description',
      path: `${HOME}/SOUL.md`,
      file: 'SOUL.md'
    })
    expect(read(`${HOME}/MEMORY.md`)).toMatchObject({ notes: 'memory', file: 'MEMORY.md' })
    expect(read(`${HOME}/MEMORY.md`, 'Edit')).toMatchObject({ notes: 'memory' })
    expect(read(`${HOME}/memory/may-gigs.md`)).toMatchObject({ notes: 'memory' })
    expect(read(`${HOME}/memory/journal/2026-12.md`)).toMatchObject({
      notes: 'memory',
      file: 'memory/journal/2026-12.md'
    })
    expect(read(`${HOME}/memory/Load in times.md`)).toMatchObject({ notes: 'memory' })
    expect(read(`${HOME}/SOUL.md`, 'Write', `${HOME}/`)).toMatchObject({ file: 'SOUL.md' })
  })

  it('leaves the files that hold the bot’s rules, and every other file in its home', () => {
    for (const name of [
      'AGENTS.md',
      'CLAUDE.md',
      'bot.json',
      'opencode.json',
      'notes.txt',
      'notes.md',
      'soul.md',
      'memory.md',
      'SOUL.md.bak',
      'memory',
      'memory/',
      'memory/.md',
      'memory/notes.txt',
      'memory/notes',
      'memory/notes.MD',
      'MEMORY/notes.md',
      'memory/.hidden.md',
      'memory/.git/notes.md',
      '.claude/settings.json',
      // Claude takes rules from these names wherever they sit under its folder.
      'memory/CLAUDE.md',
      'memory/claude.md',
      'memory/CLAUDE.local.md',
      'memory/AGENTS.md',
      'memory/Agents.md',
      'memory/sub/CLAUDE.md',
      'memory/CLAUDE.md/notes.md',
      '.claude/notes.md'
    ]) {
      expect(read(`${HOME}/${name}`), name).toBeNull()
    }
  })

  it('never follows a path out of the home or around a protected file', () => {
    for (const path of [
      `${HOME}/memory/../AGENTS.md`,
      `${HOME}/memory/../SOUL.md`,
      `${HOME}/memory/x/../../CLAUDE.md`,
      `${HOME}/memory/../../chief-of-staff/SOUL.md`,
      `${HOME}/../chief-of-staff/SOUL.md`,
      `${HOME}/./SOUL.md`,
      `${HOME}//SOUL.md`,
      `${HOME}/memory//notes.md`,
      `${HOME}/memory/./notes.md`,
      `${HOME}/memory/a\\..\\..\\AGENTS.md`,
      `${HOME}/memory/a\nb.md`,
      `${HOME}/memory/a\u0000.md`,
      `${HOME}/memory/a\u007f.md`,
      `${HOME}-2/SOUL.md`,
      // One character where the slash after the home should be.
      `${HOME}_SOUL.md`,
      `${HOME}-memory/notes.md`,
      '/Users/chi/.orca/bots/chief-of-staff/SOUL.md',
      '/Users/chi/SOUL.md',
      '/SOUL.md',
      'SOUL.md',
      './SOUL.md',
      'memory/notes.md',
      '~/.orca/bots/gig-bot/SOUL.md',
      `file://${HOME}/SOUL.md`,
      ` ${HOME}/SOUL.md`,
      `${HOME}/SOUL.md `,
      ''
    ]) {
      expect(read(path), JSON.stringify(path)).toBeNull()
    }
  })

  it('reads only Claude’s own Write and Edit', () => {
    for (const tool of [
      'Bash',
      'MultiEdit',
      'NotebookEdit',
      'Read',
      'write',
      'edit',
      'WRITE',
      ''
    ]) {
      expect(read(`${HOME}/SOUL.md`, tool), tool).toBeNull()
    }
    expect(readOwnNotesWrite(undefined, input(`${HOME}/SOUL.md`), HOME)).toBeNull()
  })

  it('assumes nothing when the home is unknown or is not a real folder path', () => {
    for (const home of [null, '', '/', '//', 'bots/gig-bot', '~/.orca/bots/gig-bot']) {
      expect(read(`${HOME}/SOUL.md`, 'Write', home), String(home)).toBeNull()
      expect(read('/SOUL.md', 'Write', home), String(home)).toBeNull()
    }
    expect(read('bots/gig-bot/SOUL.md', 'Write', 'bots/gig-bot')).toBeNull()
    expect(read('SOUL.md', 'Write', '')).toBeNull()
  })

  it('assumes nothing from an input it cannot read whole', () => {
    const whole = input(`${HOME}/SOUL.md`)
    expect(readOwnNotesWrite('Write', null, HOME)).toBeNull()
    expect(readOwnNotesWrite('Write', '', HOME)).toBeNull()
    // Orca cuts a long input short and ends it with an ellipsis; it then no longer parses.
    expect(readOwnNotesWrite('Write', `${whole.slice(0, -6)}…`, HOME)).toBeNull()
    expect(readOwnNotesWrite('Write', `${HOME}/SOUL.md`, HOME)).toBeNull()
    expect(readOwnNotesWrite('Write', JSON.stringify(`${HOME}/SOUL.md`), HOME)).toBeNull()
    expect(
      readOwnNotesWrite('Write', JSON.stringify([{ file_path: `${HOME}/SOUL.md` }]), HOME)
    ).toBeNull()
    expect(readOwnNotesWrite('Write', 'null', HOME)).toBeNull()
    expect(read(42)).toBeNull()
    expect(read([`${HOME}/SOUL.md`])).toBeNull()
    expect(read(undefined)).toBeNull()
  })

  it('takes the path from file_path alone, never a look-alike key', () => {
    for (const key of ['path', 'filePath', 'notebook_path', 'target']) {
      const detail = JSON.stringify({ [key]: `${HOME}/SOUL.md`, content: 'x' })
      expect(readOwnNotesWrite('Write', detail, HOME), key).toBeNull()
    }
    // A second path in the same input is somewhere else the tool might write.
    for (const key of ['path', 'filePath', 'notebook_path']) {
      expect(read(`${HOME}/SOUL.md`, 'Write', HOME), key).not.toBeNull()
      const detail = input(`${HOME}/SOUL.md`, { [key]: '/etc/hosts' })
      expect(readOwnNotesWrite('Write', detail, HOME), key).toBeNull()
    }
  })
})
