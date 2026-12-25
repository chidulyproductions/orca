import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { staysChis } from './before-answering'
import { noPressAnswer } from './no-press'
import { okCardOf } from './ok-cards'
import { readOwnFolderCommand } from './own-folder-command'
import { ownFolderIsReal, type ListedEntry } from './own-file-links'

const HOME = '/Users/chi/.orca/bots/gig-bot'

const read = (command: string, blocked = `${HOME}/sets`): ReturnType<typeof readOwnFolderCommand> =>
  readOwnFolderCommand(command, HOME, blocked)

describe('readOwnFolderCommand', () => {
  it('reads one plain mkdir inside the bot’s own folder', () => {
    expect(read('mkdir sets')).toEqual({ folders: ['sets'] })
    expect(read('mkdir -p sets/2026', `${HOME}/sets/2026`)).toEqual({ folders: ['sets/2026'] })
    expect(read(`mkdir -p ${HOME}/sets`)).toEqual({ folders: ['sets'] })
    expect(read(`mkdir -p 'June wedding/' sets`)).toEqual({ folders: ['June wedding', 'sets'] })
  })

  it('needs Claude to say the folder lands where the name says', () => {
    // After a cd, a bare name is somewhere else.
    expect(read('mkdir sets', `${HOME}/gigs/sets`)).toBeNull()
    expect(read('mkdir sets', '/tmp/sets')).toBeNull()
    expect(readOwnFolderCommand('mkdir sets', HOME, undefined)).toBeNull()
    // Claude may mean the full one here; where the bare one lands stays unknown.
    expect(read(`mkdir ${HOME}/sets gigs`)).toBeNull()
    // From the folder above, or from x: the path fits a second name, which would land elsewhere.
    expect(read('mkdir -p gig-bot/sets sets')).toBeNull()
    expect(read('mkdir -p a x/a c/d', `${HOME}/x/a`)).toBeNull()
    expect(read('mkdir -p gigs invoices photos', `${HOME}/gigs`)?.folders).toHaveLength(3)
  })

  it('reads a folder that is listed right after', () => {
    for (const after of [
      'ls',
      'ls -1',
      'ls -lAt',
      'ls -d gigs photos',
      `ls -la ${HOME}/gigs`,
      `ls ${HOME}`,
      `ls -R ${HOME}/`
    ]) {
      expect(read(`mkdir -p gigs photos && ${after}`, `${HOME}/gigs`), after).toEqual({
        folders: ['gigs', 'photos']
      })
    }
    // The folder it stands in, too.
    expect(read('mkdir -p sets/2026 && ls sets', `${HOME}/sets/2026`)?.folders).toEqual([
      'sets/2026'
    ])
    expect(read(`mkdir -p ${HOME}/sets && ls -la ${HOME}/sets`)?.folders).toEqual(['sets'])
  })

  it('lists only what it made, or the folder around it', () => {
    // Anything else could be a link, and ls would show what is behind it.
    expect(read('mkdir sets && ls photos')).toBeNull()
    expect(read('mkdir sets && ls sets photos')).toBeNull()
    expect(read('mkdir sets && ls sets/old')).toBeNull()
    expect(read('mkdir sets && ls set')).toBeNull()
    expect(read(`mkdir sets && ls ${HOME}/photos`)).toBeNull()
    expect(read(`mkdir sets && ls ${HOME}-2`)).toBeNull()
    // Full names don't say where the shell is, so a bare list could be of any folder.
    expect(read(`mkdir ${HOME}/sets && ls`)).toBeNull()
    expect(read(`mkdir ${HOME}/sets && ls -la`)).toBeNull()
    expect(read(`mkdir ${HOME}/sets && ls sets`)).toBeNull()
    // After a name, a Mac's ls takes a flag for a file by that name, which could be a link.
    expect(read('mkdir sets && ls sets -l')).toBeNull()
    expect(read('mkdir sets && ls -a sets -1')).toBeNull()
    expect(read(`mkdir ${HOME}/sets && ls ${HOME}/sets -1`)).toBeNull()
    // Flags that follow links.
    expect(read('mkdir sets && ls -L')).toBeNull()
    expect(read('mkdir sets && ls -RH sets')).toBeNull()
  })

  it('leaves alone anything outside, protected, chained or unclear', () => {
    for (const command of [
      'mkdir',
      'mkdir -p',
      'mkdir ..',
      'mkdir .',
      'mkdir ../other',
      'mkdir sets/../../other',
      'mkdir ./sets',
      'mkdir sets//a',
      'mkdir /tmp/x',
      'mkdir ~/x',
      'mkdir $HOME/x',
      `mkdir ${HOME}`,
      `mkdir ${HOME}/`,
      `mkdir ${HOME}-2/x`,
      `mkdir ${HOME}/../chief-of-staff/x`,
      // One good, one not.
      'mkdir sets /tmp/x',
      'mkdir skills',
      'mkdir sub/Skills',
      'mkdir -p agents/x',
      'mkdir plugins',
      'mkdir hooks',
      'mkdir commands',
      'mkdir .claude',
      'mkdir -p .git/hooks',
      'mkdir -p sets/.opencode',
      // A folder where a note belongs.
      'mkdir MEMORY.md',
      'mkdir SOUL.md',
      'mkdir -m 777 sets',
      'mkdir -pv sets',
      'mkdir -p -- sets',
      'mkdir sets -p',
      'mkdir -p -p sets',
      'mkdir -p sets && ls && ls',
      'mkdir -p sets && ls ..',
      'mkdir -p sets && ls /tmp',
      'mkdir -p sets && ls > x.txt',
      'mkdir -p sets && ls | sh',
      'mkdir -p sets && lsof',
      'mkdir -p sets && rm x',
      'ls && mkdir sets',
      "mkdir 'a && ls b'",
      "mkdir -p sets && printf 'hello' > sets/notes.txt",
      'mkdir sets; rm -rf x',
      'mkdir sets | cat',
      'mkdir sets > x.txt',
      'mkdir sets\nrm x',
      'mkdir {a,b}',
      'mkdir "$(cat x)"',
      'mkdir `x`',
      "mkdir 'a\nb'",
      "mkdir 'a\\b'",
      "mkdir ''",
      'cd /tmp && mkdir sets',
      'sudo mkdir sets',
      '/bin/mkdir sets',
      'X=1 mkdir sets',
      'rmdir sets',
      'rm -r sets',
      ''
    ]) {
      expect(read(command), command).toBeNull()
    }
    for (const home of [null, '', '/', 'bots/gig-bot']) {
      expect(readOwnFolderCommand('mkdir sets', home, `${home}/sets`), String(home)).toBeNull()
    }
  })
})

describe('what stays Chi’s', () => {
  it('is not a folder made, nor one made and then listed (Chi, 2026-12-25)', () => {
    for (const command of ['mkdir sets', 'mkdir sets && ls']) {
      const ownFolders = read(command) ?? undefined
      expect(ownFolders).toBeDefined()
      const card = { id: 'p1', text: 'x', detail: null, buttons: [], ownFolders }
      expect(
        staysChis(card, true, () => null, [], false),
        command
      ).toBe(false)
    }
  })
})

describe('ownFolderIsReal', () => {
  const dir = (name: string): ListedEntry => ({ name, isDirectory: true, isSymlink: false })
  const link = (name: string): ListedEntry => ({ name, isDirectory: true, isSymlink: true })
  const home =
    (folders: Record<string, ListedEntry[]>) =>
    async (folder: string): Promise<ListedEntry[]> =>
      folders[folder] ?? Promise.reject(new Error(`ENOENT ${folder}`))

  it('passes a new folder, and one that is really there', async () => {
    expect(await ownFolderIsReal('sets', home({ '': [dir('memory')] }))).toBe(true)
    expect(await ownFolderIsReal('sets/2026', home({ '': [dir('sets')], sets: [] }))).toBe(true)
    expect(await ownFolderIsReal('sets', home({ '': [dir('sets')] }))).toBe(true)
  })

  it('stops at a link that a list after it would show', async () => {
    const [folder = ''] = read('mkdir -p sets/a && ls sets', `${HOME}/sets/a`)?.folders ?? []
    expect(folder).toBe('sets/a')
    expect(await ownFolderIsReal(folder, home({ '': [link('sets')], sets: [] }))).toBe(false)
  })

  it('stops at a link or a file on the way', async () => {
    expect(await ownFolderIsReal('sets/a', home({ '': [link('sets')], sets: [] }))).toBe(false)
    expect(await ownFolderIsReal('sets', home({ '': [link('sets')] }))).toBe(false)
    expect(await ownFolderIsReal('sets', home({ '': [link('other')] }))).toBe(false)
    const file = { name: 'sets', isDirectory: false, isSymlink: false }
    expect(await ownFolderIsReal('sets', home({ '': [file] }))).toBe(false)
  })
})

describe('the card for it', () => {
  const cardFor = (
    command: string,
    home: string | null = HOME,
    extra: object = {}
  ): ReturnType<typeof okCardOf> =>
    okCardOf(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only itemId and body.
      {
        itemId: 'p1',
        body: {
          kind: 'approval',
          title: 'Allow Bash?',
          toolName: 'Bash',
          detail: JSON.stringify({ command }),
          blockedPath: `${HOME}/sets`,
          options: [
            { id: 'yes', label: 'Allow once', intent: 'allow_once' },
            { id: 'no', label: 'Reject', intent: 'reject_once' }
          ],
          ...extra
        }
      } as unknown as StructuredPromptItem,
      [],
      undefined,
      undefined,
      home
    )
  const no = (): boolean => false
  const answer = (...args: Parameters<typeof cardFor>): string | null =>
    noPressAnswer(cardFor(...args), true, no, no, no)

  it('goes without a press for the bot itself, and never for a reason of Claude’s', () => {
    expect(answer('mkdir -p sets')).toBe('yes')
    expect(answer('mkdir -p sets && ls -la')).toBe('yes')
    expect(answer('mkdir -p sets && ls photos')).toBeNull()
    expect(answer('mkdir -p sets', null)).toBeNull()
    expect(answer('mkdir -p /tmp/x')).toBeNull()
    expect(answer('mkdir -p sets', HOME, { blockedPath: '/x' })).toBeNull()
    expect(answer('mkdir -p sets', HOME, { decisionReason: 'Blocked by a hook' })).toBeNull()
    expect(answer('mkdir -p sets', HOME, { personOnly: true })).toBeNull()
    expect(
      answer('mkdir -p sets', HOME, { decisionReason: 'This command requires approval' })
    ).toBe('yes')
  })
})
