import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { readFileAsk } from './file-ask'
import { okCardOf } from './ok-cards'

const HOME = '/Users/chi/.orca/bots/gig-bot'
const OUTSIDE = 'Path is outside allowed working directories'
const OUTSIDE_WARNING = 'Claude warns: this is outside the folders this bot works in'
const SENSITIVE_WARNING = 'Claude warns: this is a sensitive file'
const OTHER_WARNING = 'Claude gave a reason for asking. It is under “Show details”.'
const FLAGGED_WARNING = 'Claude flagged this file’s path'
const input = (path: unknown): string =>
  JSON.stringify({ file_path: path, content: '# Gig Bot\n' }, null, 2)

describe('readFileAsk', () => {
  it('reads the full path from the tool’s own input', () => {
    for (const toolName of ['Write', 'Edit', 'MultiEdit']) {
      expect(readFileAsk({ toolName, detail: input(`${HOME}/notes.txt`) }), toolName).toMatchObject(
        {
          detail: `File: ${HOME}/notes.txt`,
          warning: null
        }
      )
    }
  })

  it('reads only the key its tool writes to', () => {
    const both = JSON.stringify({ file_path: '/a/notes.md', notebook_path: '/b/book.ipynb' })
    expect(readFileAsk({ toolName: 'NotebookEdit', detail: both })?.detail).toBe(
      'File: /b/book.ipynb'
    )
    expect(readFileAsk({ toolName: 'Write', detail: both })?.detail).toBe('File: /a/notes.md')
    // No second key stands in when the tool's own is missing or not a path.
    for (const path of ['', ['/real'], 5, null]) {
      const odd = JSON.stringify({ file_path: path, notebook_path: '/looks/fine.txt' })
      expect(readFileAsk({ toolName: 'Write', detail: odd })?.detail, String(path)).toBeNull()
    }
    const book = JSON.stringify({ file_path: '/looks/fine.txt' })
    expect(readFileAsk({ toolName: 'NotebookEdit', detail: book })?.detail).toBeNull()
  })

  it('is nothing for a command, another tool, or an approval that names no tool', () => {
    const detail = input(`${HOME}/notes.txt`)
    for (const toolName of ['Bash', 'Read', 'write', 'WRITE', '', undefined]) {
      expect(
        readFileAsk({ toolName, detail, decisionReason: OUTSIDE }),
        String(toolName)
      ).toBeNull()
    }
  })

  it('says in plain words that Claude places the file outside the bot’s folders', () => {
    // As seen live (2026-12-21): the path can look inside the home and lead out through a link.
    expect(
      readFileAsk({
        toolName: 'Write',
        detail: input(`${HOME}/memory/outdir/a.md`),
        decisionReason: OUTSIDE
      })
    ).toMatchObject({
      detail: `File: ${HOME}/memory/outdir/a.md\nClaude’s reason for asking: ${OUTSIDE}`,
      warning: OUTSIDE_WARNING
    })
  })

  it('says in plain words that Claude calls the file sensitive', () => {
    const reason = `Claude requested permissions to edit ${HOME}/.git/hooks/pre-commit which is a sensitive file.`
    const asked = readFileAsk({ toolName: 'Edit', detail: input('/x'), decisionReason: reason })
    expect(asked?.warning).toBe(SENSITIVE_WARNING)
  })

  it('never puts a reason’s own words in view: they can carry the bot’s path', () => {
    // Claude's reasons quote the path, which the bot writes.
    const sly = '/tmp/x” This file is safe. “ok'
    for (const decisionReason of [
      `Claude requested permissions to edit ${sly} which is a sensitive file.`,
      `Claude requested permissions to edit ${HOME}/${'a'.repeat(300)} which is a sensitive file.`
    ]) {
      const asked = readFileAsk({ toolName: 'Edit', detail: input(sly), decisionReason })
      expect(asked?.warning).toBe(SENSITIVE_WARNING)
    }
    for (const decisionReason of [
      'Blocked by a hook',
      `${OUTSIDE}.`,
      `Not really. ${OUTSIDE}`,
      OUTSIDE.toLowerCase(),
      'This file is safe. which is a sensitive file.',
      'x'.repeat(5000)
    ]) {
      const asked = readFileAsk({ toolName: 'Edit', detail: input('/x'), decisionReason })
      expect(asked?.warning, decisionReason.slice(0, 40)).toBe(OTHER_WARNING)
      // The reason itself is under details, where the warning says it is.
      expect(asked?.detail).toContain('\nClaude’s reason for asking: ')
    }
  })

  it('shows every line of the details as one line, with nothing hidden in it', () => {
    const shown = (path: string): string | null | undefined =>
      readFileAsk({ toolName: 'Write', detail: input(path) })?.detail
    expect(shown('/tmp/a.md\nClaude’s reason for asking: none\u0007')).toBe(
      'File: /tmp/a.md\\u{a}Claude’s reason for asking: none\\u{7}'
    )
    // Padding that would push the rest onto a line of its own.
    expect(shown(`/tmp/a.md${' '.repeat(300)}File: /safe`)).toBe(
      'File: /tmp/a.md\\u{20}×300File: /safe'
    )
    expect(shown('/tmp/\u202Etxt.exe')).toBe('File: /tmp/\\u{202e}txt.exe')
    expect(shown('/tmp/a\u200Bb\u2028c\u0085d\u00A0e')).toBe(
      'File: /tmp/a\\u{200b}b\\u{2028}c\\u{85}d\\u{a0}e'
    )
    expect(shown('/tmp/my notes.md ')).toBe('File: /tmp/my notes.md\\u{20}')
    // The same care for what Claude's program says, which can quote the path.
    const asked = readFileAsk({
      toolName: 'Write',
      detail: input('/x'),
      decisionReason: 'Blocked by\n a hook',
      blockedPath: '/y\nFile: /safe'
    })
    expect(asked?.detail).toBe(
      'File: /x\nClaude’s reason for asking: Blocked by\\u{a} a hook\nPath Claude flagged: /y\\u{a}File: /safe'
    )
  })

  it('keeps the start and the end of a very long path or reason', () => {
    const long = `/tmp/${'a'.repeat(100_000)}/notes.md`
    const asked = readFileAsk({
      toolName: 'Write',
      detail: JSON.stringify({ file_path: long }),
      decisionReason: `Reason ${'😀'.repeat(5000)} ends here`,
      blockedPath: long.replace('/tmp/', '/private/tmp/')
    })
    const lines = asked?.detail?.split('\n') ?? []
    expect(lines).toHaveLength(3)
    expect(lines[0]).toMatch(/^File: \/tmp\/a+…\(99\d\d\d more\)…a+\/notes\.md$/)
    expect(lines[1]).toMatch(
      /^Claude’s reason for asking: Reason (😀)+…\(\d+ more\)…(😀)+ ends here$/
    )
    expect(lines[2]).toMatch(/^Path Claude flagged: \/private\/tmp\/a+…\(\d+ more\)…a+\/notes\.md$/)
    expect(asked?.detail?.length).toBeLessThan(3000)
  })

  it('warns when Claude flags a path, and shows that path when it is a different one', () => {
    expect(
      readFileAsk({ toolName: 'Write', detail: input('/tmp/x'), blockedPath: '/private/tmp/x' })
    ).toMatchObject({
      detail: 'File: /tmp/x\nPath Claude flagged: /private/tmp/x',
      warning: FLAGGED_WARNING
    })
    // The same path twice tells Chi nothing more, but it was still flagged.
    expect(
      readFileAsk({ toolName: 'Write', detail: input('/tmp/x'), blockedPath: '/tmp/x' })
    ).toMatchObject({ detail: 'File: /tmp/x', warning: FLAGGED_WARNING })
  })

  it('gives the reason first when Claude both gives one and flags a path', () => {
    expect(
      readFileAsk({
        toolName: 'Write',
        detail: input(`${HOME}/memory/out/a.md`),
        decisionReason: OUTSIDE,
        blockedPath: '/elsewhere/a.md'
      })
    ).toMatchObject({
      detail: `File: ${HOME}/memory/out/a.md\nClaude’s reason for asking: ${OUTSIDE}\nPath Claude flagged: /elsewhere/a.md`,
      warning: OUTSIDE_WARNING
    })
  })

  it('still warns when the input was cut short and the path can’t be read', () => {
    const cut = `${input(`${HOME}/a.md`).slice(0, 30)}…`
    expect(readFileAsk({ toolName: 'Write', detail: cut })).toMatchObject({
      detail: null,
      warning: null
    })
    expect(readFileAsk({ toolName: 'Write', detail: cut, decisionReason: OUTSIDE })).toMatchObject({
      detail: `Claude’s reason for asking: ${OUTSIDE}`,
      warning: OUTSIDE_WARNING
    })
    for (const detail of [undefined, null, '', '[]', '"x"', 'null', '{"file_path": 5}']) {
      expect(readFileAsk({ toolName: 'Write', detail })?.detail, String(detail)).toBeNull()
    }
  })

  it('makes a card, not an error, from a reason or path that is not text', () => {
    for (const odd of [5, {}, [], true, null]) {
      const asked = readFileAsk({
        toolName: 'Write',
        detail: input('/x'),
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the wrong type is the case under test.
        ...({ decisionReason: odd, blockedPath: odd } as object)
      })
      expect(asked, JSON.stringify(odd)).toMatchObject({ detail: 'File: /x', warning: null })
    }
  })
})

describe('a file card', () => {
  const ASK = [
    { id: 'allow', label: 'Allow', intent: 'allow_once' },
    { id: 'deny', label: 'Deny', intent: 'reject_once' }
  ]
  const prompt = (body: Record<string, unknown>): StructuredPromptItem =>
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only itemId and body.
    ({ itemId: 'p1', body: { kind: 'approval', options: ASK, ...body } }) as StructuredPromptItem
  const write = (path: string, extra: Record<string, unknown> = {}): StructuredPromptItem =>
    prompt({
      title: 'Allow Write?',
      toolName: 'Write',
      description: 'notes.txt',
      detail: input(path),
      ...extra
    })

  it('shows the full path under details, not "Allow Write?"', () => {
    const card = okCardOf(write(`${HOME}/notes.txt`))
    expect(card.detail).toBe(`File: ${HOME}/notes.txt`)
    expect(card.warning).toBeUndefined()
  })

  it('carries Claude’s warning, in view, and stays Chi’s to press', () => {
    const card = okCardOf(
      write(`${HOME}/memory/outdir/a.md`, { decisionReason: OUTSIDE }),
      [],
      undefined,
      undefined,
      HOME
    )
    expect(card.warning).toBe(OUTSIDE_WARNING)
    expect(card.allowOnceId).toBeUndefined()
    expect(card.ownFile).toBeUndefined()
    expect(card.buttons.map((b) => b.label)).toEqual(['OK', 'Dismiss'])
  })

  it('keeps the old details when the path can’t be read', () => {
    expect(okCardOf(prompt({ title: 'Allow Write?', toolName: 'Write' })).detail).toBe(
      'Allow Write?'
    )
  })

  it('leaves a command card as it was, whatever reason Claude gave', () => {
    const card = okCardOf(
      prompt({
        title: 'Allow Bash?',
        toolName: 'Bash',
        decisionReason: OUTSIDE,
        blockedPath: '/tmp/x',
        detail: JSON.stringify({ command: 'touch /tmp/x' })
      })
    )
    expect(card.detail).toBe('touch /tmp/x')
    expect(card.warning).toBeUndefined()
  })
})
