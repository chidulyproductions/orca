import { describe, expect, it } from 'vitest'
import { readOwnFileWrite } from './own-files'

const HOME = '/Users/chi/.orca/bots/gig-bot'
const input = (file_path: unknown, extra: object = {}): string =>
  JSON.stringify({ file_path, content: 'x', ...extra }, null, 2)
const read = (path: unknown, tool = 'Write', home: string | null = HOME): unknown =>
  readOwnFileWrite(tool, input(path), home)

describe('readOwnFileWrite', () => {
  it('reads the bot’s description and its memory, written or edited', () => {
    expect(read(`${HOME}/SOUL.md`)).toEqual({
      path: `${HOME}/SOUL.md`,
      file: 'SOUL.md'
    })
    expect(read(`${HOME}/MEMORY.md`)).toMatchObject({ file: 'MEMORY.md' })
    expect(read(`${HOME}/MEMORY.md`, 'Edit')).toMatchObject({ file: 'MEMORY.md' })
    expect(read(`${HOME}/memory/may-gigs.md`)).toMatchObject({ file: 'memory/may-gigs.md' })
    expect(read(`${HOME}/memory/journal/2026-12.md`)).toMatchObject({
      file: 'memory/journal/2026-12.md'
    })
    expect(read(`${HOME}/memory/Load in times.md`)).toMatchObject({
      file: 'memory/Load in times.md'
    })
    expect(read(`${HOME}/SOUL.md`, 'Write', `${HOME}/`)).toMatchObject({ file: 'SOUL.md' })
  })

  it('reads any ordinary file in its own folder (Chi, 2026-12-23)', () => {
    for (const name of [
      'songs.txt',
      'notes.md',
      'memory/notes.txt',
      'sets/2026/june wedding.csv',
      'Été/liste.txt',
      'page.v2.html'
    ]) {
      expect(read(`${HOME}/${name}`), name).toMatchObject({ file: name })
      expect(read(`${HOME}/${name}`, 'Edit'), name).toMatchObject({ file: name })
    }
  })

  it('leaves the files that hold the bot’s rules or settings, wherever they sit', () => {
    for (const name of [
      'AGENTS.md',
      'AGENTS.override.md',
      'GEMINI.md',
      'agentſ.md',
      'Bot.json',
      'sub/bot.json',
      'sub/opencode.json',
      'opencode.jsonc',
      'skills/tidy/SKILL.md',
      'skills/tidy/run.sh',
      'Skills/tidy/notes.md',
      'sub/skills/a.md',
      'tidy/SKILL.md',
      'commands/go.md',
      'agents/helper.md',
      'hooks/hooks.json',
      'plugins/a/plugin.json',
      'plugin/x.ts',
      'Tools/x.ts',
      'tool/x.ts',
      'agent/x.md',
      'mode/x.md',
      '.env',
      '.mcp.json',
      '.opencode/opencode.json',
      '.git/hooks/pre-commit.sh',
      // No ending: git reads a folder holding HEAD and config as a repository, hooks and all.
      'HEAD',
      'config',
      'hooks/pre-commit',
      'sub/HEAD',
      'odd.',
      'odd.a b',
      'CLAUDE.md',
      'bot.json',
      'opencode.json',
      'memory',
      'memory/',
      'memory/.md',
      'memory/notes',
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

  // Saved without a word, then run by an OK for something harmless ("npm test").
  it('asks about code and settings, wherever they sit', () => {
    for (const name of [
      'package.json',
      'sub/package.json',
      'orca.yaml',
      'mcp.json',
      'settings.json',
      'lefthook.yml',
      'vite.config.ts',
      'conftest.py',
      'setup.py',
      'pyproject.toml',
      'scripts/build.sh',
      'go.command',
      'node_modules/x/index.js',
      'requirements.txt',
      'sub/CMakeLists.txt',
      'songs.txt.sh'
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
    expect(readOwnFileWrite(undefined, input(`${HOME}/SOUL.md`), HOME)).toBeNull()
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
    expect(readOwnFileWrite('Write', null, HOME)).toBeNull()
    expect(readOwnFileWrite('Write', '', HOME)).toBeNull()
    // Orca cuts a long input short and ends it with an ellipsis; it then no longer parses.
    expect(readOwnFileWrite('Write', `${whole.slice(0, -6)}…`, HOME)).toBeNull()
    expect(readOwnFileWrite('Write', `${HOME}/SOUL.md`, HOME)).toBeNull()
    expect(readOwnFileWrite('Write', JSON.stringify(`${HOME}/SOUL.md`), HOME)).toBeNull()
    expect(
      readOwnFileWrite('Write', JSON.stringify([{ file_path: `${HOME}/SOUL.md` }]), HOME)
    ).toBeNull()
    expect(readOwnFileWrite('Write', 'null', HOME)).toBeNull()
    expect(read(42)).toBeNull()
    expect(read([`${HOME}/SOUL.md`])).toBeNull()
    expect(read(undefined)).toBeNull()
  })

  it('takes the path from file_path alone, never a look-alike key', () => {
    for (const key of ['path', 'filePath', 'notebook_path', 'target']) {
      const detail = JSON.stringify({ [key]: `${HOME}/SOUL.md`, content: 'x' })
      expect(readOwnFileWrite('Write', detail, HOME), key).toBeNull()
    }
    // A second path in the same input is somewhere else the tool might write.
    for (const key of ['path', 'filePath', 'notebook_path']) {
      expect(read(`${HOME}/SOUL.md`, 'Write', HOME), key).not.toBeNull()
      const detail = input(`${HOME}/SOUL.md`, { [key]: '/etc/hosts' })
      expect(readOwnFileWrite('Write', detail, HOME), key).toBeNull()
    }
  })
})
