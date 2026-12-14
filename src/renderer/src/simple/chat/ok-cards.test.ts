import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { okCardOf } from './ok-cards'

const prompt = (body: Record<string, unknown>): StructuredPromptItem =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only itemId and body.
  ({ itemId: 'p1', revision: 1, sequence: 1, body }) as unknown as StructuredPromptItem

const ASK = [
  { id: 'allow-once', label: 'Allow once', intent: 'allow_once' },
  { id: 'allow-always', label: 'Allow always', intent: 'allow_always' },
  { id: 'reject-once', label: 'Reject', intent: 'reject_once' }
]

const FALLBACK_TEXT = "This bot asked something the simple window can't show yet."

describe('okCardOf', () => {
  it('turns an approval into plain words with OK and Change, never "Allow always"', () => {
    const card = okCardOf(
      prompt({
        kind: 'approval',
        title: 'rm -rf ~/x',
        description: 'Delete the x folder',
        options: ASK
      })
    )
    expect(card).toEqual({
      id: 'p1',
      text: 'Delete the x folder',
      detail: 'rm -rf ~/x',
      buttons: [
        { optionId: 'allow-once', label: 'OK', primary: true },
        { optionId: 'reject-once', label: 'Change', primary: false }
      ]
    })
  })

  it('falls back to a plain sentence when the approval only has a raw command', () => {
    const card = okCardOf(prompt({ kind: 'approval', title: 'mkdir -p a && cd a', options: ASK }))
    expect(card.text).toBe('Wants to run something on your Mac')
    expect(card.detail).toBe('mkdir -p a && cd a')
  })

  describe('an approval with no description, read from what it is', () => {
    const PATH = '/Users/chi/.orca/bots/harness-test-files/harness-note.txt'

    it('OpenCode writing a file: names the file, keeps the full path in the details', () => {
      // OpenCode's approval carries only a title (the path); its tool call says what it is.
      const card = okCardOf(prompt({ kind: 'approval', title: PATH, options: ASK }), [
        { name: 'write', input: { filePath: PATH, content: 'hi' } }
      ])
      expect(card.text).toBe('Wants to create or change harness-note.txt')
      expect(card.detail).toBe(PATH)
    })

    it('OpenCode editing a file it names by a path relative to its folder', () => {
      const card = okCardOf(prompt({ kind: 'approval', title: PATH, options: ASK }), [
        { name: 'edit', input: { filePath: 'harness-note.txt', oldString: 'a', newString: 'b' } }
      ])
      expect(card.text).toBe('Wants to create or change harness-note.txt')
    })

    it('OpenCode running a shell command', () => {
      const card = okCardOf(prompt({ kind: 'approval', title: 'rm notes.txt', options: ASK }), [
        { name: 'bash', input: { command: 'rm notes.txt', cwd: '/x' } }
      ])
      // Never guessed into "delete" from the command's words.
      expect(card.text).toBe('Wants to run a command on your Mac')
      expect(card.detail).toBe('rm notes.txt')
    })

    it('Claude writing a file (its approval names the tool)', () => {
      const card = okCardOf(
        prompt({ kind: 'approval', title: 'Allow Write?', toolName: 'Write', options: ASK }),
        [{ name: 'Write', input: { file_path: '/Users/chi/gigs/may.md', content: 'x' } }]
      )
      expect(card.text).toBe('Wants to create or change may.md')
    })

    it('Claude editing a file it can’t find the path for still says what it is', () => {
      const card = okCardOf(
        prompt({ kind: 'approval', title: 'Allow Edit?', toolName: 'Edit', options: ASK })
      )
      expect(card.text).toBe('Wants to create or change a file')
    })

    it('Claude running a command', () => {
      const card = okCardOf(
        prompt({ kind: 'approval', title: 'Allow Bash?', toolName: 'Bash', options: ASK })
      )
      expect(card.text).toBe('Wants to run a command on your Mac')
    })

    it('keeps the generic line for anything it can’t tell apart', () => {
      const generic = 'Wants to run something on your Mac'
      // No tool call to read it from.
      expect(okCardOf(prompt({ kind: 'approval', title: PATH, options: ASK })).text).toBe(generic)
      // A tool it doesn't know.
      expect(
        okCardOf(prompt({ kind: 'approval', title: 'https://x.com', options: ASK }), [
          { name: 'webfetch', input: { url: 'https://x.com' } }
        ]).text
      ).toBe(generic)
      expect(
        okCardOf(prompt({ kind: 'approval', title: 't', toolName: 'WebFetch', options: ASK })).text
      ).toBe(generic)
      // A file tool whose path is not the approval's.
      expect(
        okCardOf(prompt({ kind: 'approval', title: PATH, options: ASK }), [
          { name: 'write', input: { filePath: '/elsewhere/other.txt' } }
        ]).text
      ).toBe(generic)
      // Two running calls that both fit: ambiguous, so generic.
      expect(
        okCardOf(prompt({ kind: 'approval', title: 'cat /a/notes.txt', options: ASK }), [
          { name: 'write', input: { filePath: 'notes.txt' } },
          { name: 'bash', input: { command: 'cat /a/notes.txt' } }
        ]).text
      ).toBe(generic)
      // A command tool matched only by a path, or a file tool matched only by a command.
      expect(
        okCardOf(prompt({ kind: 'approval', title: '/bin/run', options: ASK }), [
          { name: 'bash', input: { filePath: '/bin/run' } }
        ]).text
      ).toBe(generic)
      expect(
        okCardOf(prompt({ kind: 'approval', title: 'echo hi > a', options: ASK }), [
          { name: 'write', input: { command: 'echo hi > a' } }
        ]).text
      ).toBe(generic)
    })
  })

  it('uses displayName before the raw title', () => {
    const card = okCardOf(
      prompt({ kind: 'approval', title: 'x', displayName: 'Send an email', options: ASK })
    )
    expect(card.text).toBe('Send an email')
  })

  it('shows a question with its own option labels, first one primary', () => {
    const card = okCardOf(
      prompt({
        kind: 'question',
        question: 'Which folder?',
        options: [
          { id: 'a', label: 'Gigs' },
          { id: 'b', label: 'Taxes' }
        ]
      })
    )
    expect(card).toEqual({
      id: 'p1',
      text: 'Which folder?',
      detail: null,
      buttons: [
        { optionId: 'a', label: 'Gigs', primary: true },
        { optionId: 'b', label: 'Taxes', primary: false }
      ]
    })
  })

  it('keeps an approval without the usual intents answerable with its own labels', () => {
    const card = okCardOf(
      prompt({ kind: 'approval', title: 't', options: [{ id: 'go', label: 'Proceed' }] })
    )
    expect(card.buttons).toEqual([{ optionId: 'go', label: 'Proceed', primary: true }])
  })

  it('never drops a prompt with no options: it becomes an open-Advanced card', () => {
    expect(okCardOf(prompt({ kind: 'approval', title: 't', options: [] }))).toEqual({
      id: 'p1',
      text: FALLBACK_TEXT,
      detail: 't',
      buttons: [],
      openAdvanced: true
    })
  })

  it('never drops a grouped-questions prompt: it becomes an open-Advanced card', () => {
    const card = okCardOf(
      prompt({
        kind: 'question',
        question: 'A few things',
        options: [{ id: 'a', label: 'A' }],
        questions: [{ id: 'q1', question: 'One?' }]
      })
    )
    expect(card).toEqual({
      id: 'p1',
      text: FALLBACK_TEXT,
      detail: 'A few things',
      buttons: [],
      openAdvanced: true
    })
  })
})
