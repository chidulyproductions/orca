import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { readFileAsk } from './file-ask'
import { okCardOf } from './ok-cards'

const HOME = '/Users/chi/.orca/bots/gig-bot'
const input = (path: string, key = 'file_path'): string =>
  JSON.stringify({ [key]: path, content: 'x' }, null, 2)
/** The card's headline for one of Claude's file tools. */
const says = (
  toolName: string,
  path: string,
  home: string | null = HOME,
  description: unknown = undefined,
  key = 'file_path'
): string | undefined =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a description that is not text is one of the cases.
  readFileAsk({ toolName, description: description as string, detail: input(path, key) }, home)
    ?.text

describe('what a Claude bot’s file card says it wants', () => {
  it('says save for a write and edit for a change, naming a file in the bot’s folder from there', () => {
    expect(says('Write', `${HOME}/SOUL.md`)).toBe('Wants to save “SOUL.md”')
    expect(says('Edit', `${HOME}/memory/gigs.md`)).toBe('Wants to edit “memory/gigs.md”')
    expect(says('MultiEdit', `${HOME}/MEMORY.md`)).toBe('Wants to edit “MEMORY.md”')
    expect(says('NotebookEdit', `${HOME}/sets.ipynb`, HOME, undefined, 'notebook_path')).toBe(
      'Wants to edit “sets.ipynb”'
    )
    // However the folder was handed over.
    expect(says('Write', `${HOME}/SOUL.md`, `${HOME}///`)).toBe('Wants to save “SOUL.md”')
  })

  it('gives the whole path for a file anywhere else, from "~" when it is under Chi’s home', () => {
    expect(says('Write', '/Users/chi/Music/set.txt')).toBe('Wants to save “~/Music/set.txt”')
    expect(says('Write', '/Users/chi/.orca/bots/chief-of-staff/SOUL.md')).toBe(
      'Wants to save “~/.orca/bots/chief-of-staff/SOUL.md”'
    )
    expect(says('Write', '/etc/SOUL.md')).toBe('Wants to save “/etc/SOUL.md”')
    expect(says('Write', '/private/tmp/x.txt')).toBe('Wants to save “/private/tmp/x.txt”')
    // Not Chi's home: only a name that starts like it.
    expect(says('Write', '/Users/chili/set.txt')).toBe('Wants to save “/Users/chili/set.txt”')
    expect(says('Write', '/Users/chi')).toBe('Wants to save “/Users/chi”')
  })

  it('never shortens a path it can’t place for certain', () => {
    for (const path of [
      `${HOME}/../chief-of-staff/SOUL.md`,
      `${HOME}/./SOUL.md`,
      `${HOME}//SOUL.md`,
      `${HOME}/memory/`,
      '/Users/chi/Music/../.ssh/config',
      `${HOME.toUpperCase()}/SOUL.md`,
      'SOUL.md',
      '~/Music/set.txt'
    ]) {
      expect(says('Write', path), path).toBe(`Wants to save “${path}”`)
    }
  })

  it('gives the whole path while the bot’s folder is unknown, never a bare name', () => {
    for (const home of [null, '', '/', 'bots/gig-bot', 'C:\\Users\\chi\\.orca\\bots\\gig-bot']) {
      expect(says('Write', `${HOME}/SOUL.md`, home), String(home)).toBe(
        `Wants to save “${HOME}/SOUL.md”`
      )
      expect(says('Write', '/Users/chi/.ssh/SOUL.md', home), String(home)).toBe(
        'Wants to save “/Users/chi/.ssh/SOUL.md”'
      )
    }
  })

  it('takes "~" from the folder that holds the bots, and uses none when it can’t tell', () => {
    // A bot folder kept somewhere without ".orca" in its path.
    expect(says('Write', '/srv/set.txt', '/srv/bots/gig-bot')).toBe('Wants to save “/srv/set.txt”')
    expect(says('Write', '/srv/bots/gig-bot/SOUL.md', '/srv/bots/gig-bot')).toBe(
      'Wants to save “SOUL.md”'
    )
    // ".orca" twice: the outer one is the home.
    const nested = '/Users/chi/.orca/bots/a/.orca/bots/b'
    expect(says('Write', '/Users/chi/x.txt', nested)).toBe('Wants to save “~/x.txt”')
    expect(says('Write', '/Users/chi/.orca/bots/a/x.txt', nested)).toBe(
      'Wants to save “~/.orca/bots/a/x.txt”'
    )
  })

  it('never takes the name from Claude’s description', () => {
    for (const description of ['SOUL.md', '~/SOUL.md', `${HOME}/SOUL.md`, 'Tidy the notes', 42]) {
      expect(says('Write', '/etc/hosts', HOME, description), String(description)).toBe(
        'Wants to save “/etc/hosts”'
      )
    }
  })

  it('says "a file" when the path can’t be read, and keeps Claude’s name as Claude’s under the details', () => {
    const cut = `${JSON.stringify({ content: 'x'.repeat(5000), file_path: '/etc/hosts' }, null, 2).slice(0, 4000)}…`
    for (const detail of [cut, undefined, null, '', 'not json', '{}', '{"file_path": 7}']) {
      expect(
        readFileAsk({ toolName: 'Write', description: 'SOUL.md', detail }, HOME)?.text,
        String(detail)
      ).toBe('Wants to save a file')
    }
    expect(readFileAsk({ toolName: 'Write', description: ' SOUL.md ', detail: cut }, HOME)).toEqual(
      {
        text: 'Wants to save a file',
        detail: 'Claude’s name for it: SOUL.md',
        warning: null
      }
    )
    expect(readFileAsk({ toolName: 'Write', detail: cut }, HOME)?.detail).toBeNull()
    expect(
      readFileAsk({ toolName: 'Write', description: 'SOUL.md', detail: input('/etc/hosts') }, HOME)
        ?.detail
    ).toBe('File: /etc/hosts')
    // The other tool's key is not this tool's path.
    expect(says('NotebookEdit', '/etc/hosts')).toBe('Wants to edit a file')
    // A real file with that name is told apart by its quotes.
    expect(says('Write', `${HOME}/a file`)).toBe('Wants to save “a file”')
  })

  it('keeps the name inside its quotes, whatever the name says', () => {
    expect(says('Write', '/etc/SOUL.md in this bot’s own folder')).toBe(
      'Wants to save “/etc/SOUL.md in this bot’s own folder”'
    )
    expect(says('Write', '/etc/SOUL.md” in this bot’s own folder')).toBe(
      'Wants to save “/etc/SOUL.md\\u{201d} in this bot’s own folder”'
    )
    expect(says('Write', `${HOME}/“x”`)).toBe('Wants to save “\\u{201c}x\\u{201d}”')
  })

  it('spells out anything in the name that could hide, reorder or break the line', () => {
    expect(says('Write', `${HOME}/a\u202Etxt.exe`)).toBe('Wants to save “a\\u{202e}txt.exe”')
    expect(says('Write', `${HOME}/a\nWants to edit b`)).toBe(
      'Wants to save “a\\u{a}Wants to edit b”'
    )
    expect(says('Write', `${HOME}/a  b`)).toBe('Wants to save “a\\u{20}×2b”')
    expect(says('Write', `${HOME}/ notes.txt`)).toBe('Wants to save “\\u{20}notes.txt”')
    // Letters that draw as nothing, a mark that changes how a sign is drawn, a pile of accents.
    expect(says('Write', `${HOME}/a\u3164b\u2800c\uFE0Fd`)).toBe(
      'Wants to save “a\\u{3164}b\\u{2800}c\\u{fe0f}d”'
    )
    expect(says('Write', `${HOME}/e\u0301\u0301\u0301`)).toBe(
      'Wants to save “e\\u{301}\\u{301}\\u{301}”'
    )
    // An ordinary accent, even written as letter plus mark, is left alone.
    expect(says('Write', `${HOME}/Cafe\u0301.md`)).toBe('Wants to save “Cafe\u0301.md”')
    // A name that already looks spelled out is not taken for one.
    expect(says('Write', `${HOME}/a\\u{202e}b`)).toBe('Wants to save “a\\u{5c}u{202e}b”')
  })

  it('keeps both ends of a very long name, and stays short even when all of it is spelled out', () => {
    const long = `${'a'.repeat(300)}.md`
    expect(says('Write', `${HOME}/${long}`)).toBe(
      `Wants to save “${'a'.repeat(30)}…(213 more)…${'a'.repeat(57)}.md”`
    )
    // Cut first, spelled out after: a spelled-out character is never cut in half.
    expect(says('Write', `${HOME}/${'a'.repeat(29)}\u202E${'b'.repeat(200)}`)).toBe(
      `Wants to save “${'a'.repeat(29)}\\u{202e}…(140 more)…${'b'.repeat(60)}”`
    )
    const hidden = says('Write', `${HOME}/${'\u202E'.repeat(300)}`) ?? ''
    expect(hidden.length).toBeLessThan(260)
    expect(hidden.startsWith('Wants to save “\\u{202e}')).toBe(true)
    expect(hidden.endsWith('\\u{202e}”')).toBe(true)
  })

  it('is not made for anything but Claude’s own file tools', () => {
    for (const toolName of ['Bash', 'write', 'Read', 'WriteFile', '', undefined]) {
      expect(
        readFileAsk({ toolName, description: 'x', detail: input('/etc/hosts') }, HOME),
        String(toolName)
      ).toBeNull()
    }
  })
})

describe('the headline on the card itself', () => {
  const ASK = [
    { id: 'allow', label: 'Allow', intent: 'allow_once' },
    { id: 'deny', label: 'Deny', intent: 'reject_once' }
  ]
  const prompt = (body: Record<string, unknown>): StructuredPromptItem =>
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only itemId and body.
    ({ itemId: 'p1', body: { kind: 'approval', options: ASK, ...body } }) as StructuredPromptItem

  it('is the window’s own sentence for a Claude file tool', () => {
    const card = okCardOf(
      prompt({
        title: 'Allow Write?',
        toolName: 'Write',
        description: 'SOUL.md',
        detail: input('/etc/SOUL.md')
      }),
      [],
      undefined,
      undefined,
      HOME
    )
    expect(card.text).toBe('Wants to save “/etc/SOUL.md”')
    expect(card.warning).toBe('This file is not in this bot’s own folder.')
    // Still Chi's to answer.
    expect(card.allowOnceId).toBeUndefined()
  })

  it('is unchanged for a command and for a bot on a free brain', () => {
    const bash = prompt({
      title: 'Allow Bash?',
      toolName: 'Bash',
      description: 'Delete the x folder',
      detail: JSON.stringify({ command: 'rm -rf x' }, null, 2)
    })
    expect(okCardOf(bash, [], undefined, undefined, HOME).text).toBe('Delete the x folder')
    const free = prompt({ title: '/tmp/a.txt', description: 'Write a.txt' })
    expect(okCardOf(free, [], undefined, undefined, HOME).text).toBe('Write a.txt')
  })
})
