import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { readFileAsk } from './file-ask'
import { okCardOf } from './ok-cards'

const HOME = '/Users/chi/.orca/bots/gig-bot'
const OUTSIDE = 'Path is outside allowed working directories'
const ELSEWHERE = 'This file is not in this bot’s own folder.'
const UNCLEAR = 'The window can’t tell whether this file is in this bot’s own folder.'
const input = (path: string, content = '# Gig Bot\n'): string =>
  JSON.stringify({ file_path: path, content }, null, 2)
const warned = (path: string, home: string | null | undefined = HOME): string | null | undefined =>
  readFileAsk({ toolName: 'Write', detail: input(path) }, home)?.warning

describe('the window’s own word on where a file is', () => {
  it('says nothing for a file plainly inside the bot’s own folder', () => {
    for (const path of [`${HOME}/notes.txt`, `${HOME}/memory/gigs.md`, `${HOME}/a/b/c/d.txt`]) {
      expect(warned(path), path).toBeNull()
    }
    expect(warned(`${HOME}/notes.txt`, `${HOME}/`)).toBeNull()
    expect(warned(`${HOME}/notes.txt`, `${HOME}///`)).toBeNull()
  })

  it('warns for a file anywhere else, whether or not Claude said so', () => {
    // Seen live 2026-12-21: Claude gave no reason for a file in the temp folder.
    for (const path of [
      '/private/tmp/claude-501/x.txt',
      '/Users/chi/Documents/notes.txt',
      '/Users/chi/.orca/bots/chief-of-staff/SOUL.md',
      '/Users/chi/.orca/bots/gig-bot',
      `${HOME}-old/notes.txt`,
      `${HOME}_notes.txt`,
      '/etc/hosts'
    ]) {
      expect(warned(path), path).toBe(ELSEWHERE)
    }
  })

  it('says it can’t tell, not "is not", for a path it can’t place for certain', () => {
    // Read as written, never tidied: these may well end up inside, and the window doesn't guess.
    for (const path of [
      `${HOME}/../chief-of-staff/SOUL.md`,
      `${HOME}/memory/../../x.txt`,
      `${HOME}/./notes.txt`,
      `${HOME}//notes.txt`,
      `${HOME}/memory/`,
      `${HOME}/`,
      '/etc/../etc/hosts',
      '/',
      'notes.txt',
      './notes.txt',
      `~/.orca/bots/gig-bot/notes.txt`,
      ` ${HOME}/notes.txt`,
      // The same folder to a Mac's disk, which ignores case and how accents are composed.
      `${HOME.toLowerCase()}/notes.txt`,
      `${HOME.toUpperCase()}/notes.txt`
    ]) {
      expect(warned(path), path).toBe(UNCLEAR)
    }
    expect(
      warned('/Users/chi/Café/notes.txt'.normalize('NFD'), '/Users/chi/Café'.normalize('NFC'))
    ).toBe(UNCLEAR)
  })

  it('says nothing when it doesn’t know the bot’s folder, or can’t read the path', () => {
    for (const home of [null, undefined, '', 'bots/gig-bot', '/']) {
      const asked = readFileAsk({ toolName: 'Write', detail: input('/etc/hosts') }, home)
      expect(asked?.warning, String(home)).toBeNull()
    }
    const cut = `${input(`${HOME}/a.md`).slice(0, 20)}…`
    expect(readFileAsk({ toolName: 'Write', detail: cut }, HOME)?.warning).toBeNull()
  })

  it('lets Claude’s own outside warning stand for both', () => {
    const asked = readFileAsk(
      { toolName: 'Write', detail: input('/etc/hosts'), decisionReason: OUTSIDE },
      HOME
    )
    expect(asked?.warning).toBe('Claude warns: this is outside the folders this bot works in')
  })

  it('comes first, with Claude’s line after it, for any other reason', () => {
    const sensitive = 'Claude requested permissions to edit /etc/hosts which is a sensitive file.'
    expect(
      readFileAsk(
        { toolName: 'Edit', detail: input('/etc/hosts'), decisionReason: sensitive },
        HOME
      )?.warning
    ).toBe(`${ELSEWHERE} Claude warns: this is a sensitive file`)
    expect(
      readFileAsk({ toolName: 'Edit', detail: input('/etc/hosts'), decisionReason: 'A hook' }, HOME)
        ?.warning
    ).toBe(`${ELSEWHERE} Claude gave a reason for asking. It is under “Show details”.`)
    expect(
      readFileAsk(
        { toolName: 'Edit', detail: input('/etc/hosts'), blockedPath: '/etc/hosts' },
        HOME
      )?.warning
    ).toBe(`${ELSEWHERE} Claude flagged this file’s path`)
  })
})

describe('the path of a long file, whose input Orca cut short', () => {
  const long = 'x'.repeat(5000)
  const cut = (detail: string): string => `${detail.slice(0, 4000)}…`

  it('is read from the front when it is the first thing in the input', () => {
    const asked = readFileAsk({ toolName: 'Write', detail: cut(input('/etc/hosts', long)) }, HOME)
    expect(asked).toMatchObject({ detail: 'File: /etc/hosts', warning: ELSEWHERE })
    const own = readFileAsk({ toolName: 'Write', detail: cut(input(`${HOME}/a.md`, long)) }, HOME)
    expect(own).toMatchObject({ detail: `File: ${HOME}/a.md`, warning: null })
    const book = cut(JSON.stringify({ notebook_path: '/tmp/a.ipynb', new_source: long }, null, 2))
    expect(readFileAsk({ toolName: 'NotebookEdit', detail: book }, HOME)?.detail).toBe(
      'File: /tmp/a.ipynb'
    )
  })

  it('is not read from a decoy ahead of a notebook’s real path', () => {
    const decoy = cut(
      JSON.stringify(
        { xxxxxxxxxxxxx: `${HOME}/a.ipynb`, notebook_path: '/etc/hosts', new_source: long },
        null,
        2
      )
    )
    expect(readFileAsk({ toolName: 'NotebookEdit', detail: decoy }, HOME)?.detail).toBeNull()
  })

  it('is read as the tool will, whatever the path holds', () => {
    for (const path of [
      '/tmp/a "b".md',
      '/tmp/a\\b.md',
      '/tmp/a\nb.md',
      '/tmp/é😀.md',
      '/tmp/",\n  "x'
    ]) {
      const whole = readFileAsk({ toolName: 'Write', detail: input(path) }, HOME)
      const front = readFileAsk({ toolName: 'Write', detail: cut(input(path, long)) }, HOME)
      expect(front, path).toEqual(whole)
      expect(front?.detail, path).not.toBeNull()
    }
  })

  it('is left unknown when anything else comes first, or the cut falls inside it', () => {
    const contentFirst = cut(JSON.stringify({ content: long, file_path: '/etc/hosts' }, null, 2))
    const fake = cut(
      JSON.stringify({ content: `x",\n  "file_path": "${HOME}/a.md",\n${long}` }, null, 2)
    )
    const nested = cut(JSON.stringify({ edits: { file_path: `${HOME}/a.md` }, pad: long }, null, 2))
    const longPath = cut(input(`/tmp/${long}`))
    const otherKey = cut(JSON.stringify({ notebook_path: `${HOME}/a.md`, content: long }, null, 2))
    const flat = cut(JSON.stringify({ file_path: `${HOME}/a.md`, content: long }))
    // A decoy ahead of the real path, under a key just as long as the tool's own.
    const decoy = cut(
      JSON.stringify({ xxxxxxxxx: `${HOME}/a.md`, file_path: '/etc/hosts', content: long }, null, 2)
    )
    for (const detail of [contentFirst, fake, nested, longPath, otherKey, flat, decoy]) {
      expect(readFileAsk({ toolName: 'Write', detail }, HOME), detail.slice(0, 40)).toMatchObject({
        detail: null,
        warning: null
      })
    }
  })
})

describe('a file card, with the bot’s folder known', () => {
  const ASK = [
    { id: 'allow', label: 'Allow', intent: 'allow_once' },
    { id: 'deny', label: 'Deny', intent: 'reject_once' }
  ]
  const write = (path: string): StructuredPromptItem =>
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only itemId and body.
    ({
      itemId: 'p1',
      body: {
        kind: 'approval',
        options: ASK,
        title: 'Allow Write?',
        toolName: 'Write',
        description: 'x',
        detail: input(path)
      }
    }) as StructuredPromptItem

  it('warns about a file elsewhere, for the bot and for a helper it started', () => {
    // A helper's card is given no notes home, and still the bot's folder.
    for (const notesHome of [HOME, null]) {
      const card = okCardOf(write('/etc/hosts'), [], undefined, undefined, notesHome, HOME)
      expect(card.warning).toBe(ELSEWHERE)
      expect(card.allowOnceId).toBeUndefined()
    }
  })

  it('has no warning, and answers nothing new, for a file inside', () => {
    const helper = okCardOf(write(`${HOME}/SOUL.md`), [], undefined, undefined, null, HOME)
    expect(helper.warning).toBeUndefined()
    expect(helper.ownFile).toBeUndefined()
    expect(helper.allowOnceId).toBeUndefined()
    const own = okCardOf(write(`${HOME}/SOUL.md`), [], undefined, undefined, HOME, HOME)
    expect(own.warning).toBeUndefined()
    expect(own.ownFile).toEqual({ file: 'SOUL.md' })
  })

  it('takes the bot’s folder from the notes home when given only that', () => {
    expect(okCardOf(write('/etc/hosts'), [], undefined, undefined, HOME).warning).toBe(ELSEWHERE)
  })

  it('has no warning while the bot’s folder is unknown', () => {
    expect(okCardOf(write('/etc/hosts')).warning).toBeUndefined()
    expect(
      okCardOf(write('/etc/hosts'), [], undefined, undefined, null, null).warning
    ).toBeUndefined()
  })
})
