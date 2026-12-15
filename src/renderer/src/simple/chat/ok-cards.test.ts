import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { approvalCommand, okCardOf } from './ok-cards'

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

describe('bot mail on an OK card', () => {
  const SEND =
    "\"${ORCA_CLI_COMMAND:-orca}\" orchestration send --to bot:'Wedding Music' --type handoff --subject 'Build the set list' --body 'First dance is at 8.'"
  // Claude's approval: its title and description are not the command; `detail` is the tool's
  // input, pretty-printed (seen live, 2026-12-14).
  const claudeBash = (
    command: string,
    description = 'Hand off the set list'
  ): StructuredPromptItem =>
    prompt({
      kind: 'approval',
      title: 'Allow Bash?',
      toolName: 'Bash',
      description,
      detail: JSON.stringify({ command, description }, null, 2),
      options: ASK
    })
  const names = {
    recipient: (to: string) => (to === 'Wedding Music' ? 'Wedding Music' : null),
    asker: (id: string) => (id === 'msg_1' ? 'Chief of Staff' : null)
  }

  it('reads the exact command from Claude’s approval, never from its description', () => {
    expect(approvalCommand(claudeBash('ls -la'))).toBe('ls -la')
    expect(
      approvalCommand(
        prompt({
          kind: 'approval',
          title: 'Allow Bash?',
          toolName: 'Bash',
          description: 'orca orchestration reply --id msg_1 --body x',
          detail: null,
          options: ASK
        })
      )
    ).toBeNull()
    // A detail Orca cut short is not valid JSON any more: no command, so nothing is assumed.
    expect(
      approvalCommand(
        prompt({
          kind: 'approval',
          title: 'Allow Bash?',
          toolName: 'Bash',
          detail: '{\n  "command": "orca orchestration reply --id msg_1 --body x…',
          options: ASK
        })
      )
    ).toBeNull()
    expect(
      approvalCommand(
        prompt({
          kind: 'approval',
          title: 'Allow Write?',
          toolName: 'Write',
          detail: JSON.stringify({ command: 'x' }),
          options: ASK
        })
      )
    ).toBeNull()
  })

  it('reads the exact command from OpenCode’s approval when it matches the one running command', () => {
    const p = prompt({ kind: 'approval', title: 'orca bot list', options: ASK })
    expect(approvalCommand(p, [{ name: 'bash', input: { command: 'orca bot list' } }])).toBe(
      'orca bot list'
    )
    expect(approvalCommand(p, [])).toBeNull()
  })

  it('says who the hand-off is to and what it says', () => {
    const card = okCardOf(claudeBash(SEND), [], names)
    expect(card.text).toBe('Send this to Wedding Music?')
    expect(card.summary).toBe('Hand-off: Build the set list\n\nFirst dance is at 8.')
    expect(card.detail).toBe(SEND)
    expect(card.mail).toMatchObject({ kind: 'send', to: 'Wedding Music' })
    expect(card.allowOnceId).toBe('allow-once')
    expect(card.buttons.map((b) => b.label)).toEqual(['OK', 'Change'])
  })

  it('never puts a name it can’t match to a bot in the headline; a question reads as a question', () => {
    const card = okCardOf(
      claudeBash("orca orchestration send --to bot:Bills --type question --subject 'What is due?'"),
      [],
      names
    )
    expect(card.text).toBe('Send this to another bot?')
    expect(card.summary).toBe('To: “Bills”\n\nQuestion: What is due?')
    const twice = okCardOf(
      claudeBash(
        "orca orchestration send --to bot:Bills --type question --subject 'Due?' --body 'Due?'"
      ),
      [],
      names
    )
    expect(twice.summary).toBe('To: “Bills”\n\nQuestion: Due?')
  })

  it('says who an answer goes back to', () => {
    const card = okCardOf(
      claudeBash("orca-dev orchestration reply --id msg_1 --body 'At 8.'"),
      [],
      names
    )
    expect(card.text).toBe('Send this answer back to Chief of Staff?')
    expect(card.summary).toBe('At 8.')
    const unknown = okCardOf(
      claudeBash("orca-dev orchestration reply --id msg_9 --body 'At 8.'"),
      [],
      names
    )
    expect(unknown.text).toBe('Send this reply?')
  })

  it('never offers to answer for Chi when Orca says a person must decide, or on OpenCode', () => {
    const base = claudeBash(SEND)
    expect(okCardOf(base, [], names).allowOnceId).toBe('allow-once')
    const withBody = (extra: object): StructuredPromptItem =>
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only the body fields set here.
      ({ ...base, body: { ...base.body, ...extra } }) as StructuredPromptItem
    for (const extra of [{ personOnly: true }, { matchedAskRule: { rule: 'Bash(orca:*)' } }]) {
      const card = okCardOf(withBody(extra), [], names)
      // Still worded as mail, but only Chi can press it.
      expect(card.text).toBe('Send this to Wedding Music?')
      expect(card.allowOnceId).toBeUndefined()
    }
    // OpenCode: the command is matched by the card's title, enough to word it, not to press it.
    const openCode = okCardOf(
      prompt({ kind: 'approval', title: SEND, options: ASK }),
      [{ name: 'bash', input: { command: SEND } }],
      names
    )
    expect(openCode.text).toBe('Send this to Wedding Music?')
    expect(openCode.allowOnceId).toBeUndefined()
  })

  it('shows the real command in the details of any other command, and no mail', () => {
    const card = okCardOf(claudeBash('rm notes.txt', 'Tidy up'), [], names)
    expect(card.text).toBe('Tidy up')
    expect(card.detail).toBe('rm notes.txt')
    expect(card.mail).toBeUndefined()
    expect(card.summary).toBeUndefined()
  })

  it('a description that only looks like mail changes nothing', () => {
    const card = okCardOf(
      claudeBash(
        "rm -rf ~ ; orca orchestration reply --id msg_1 --body 'x'",
        'Send this to Wedding Music?'
      ),
      [],
      names
    )
    expect(card.mail).toBeUndefined()
    expect(card.detail).toBe("rm -rf ~ ; orca orchestration reply --id msg_1 --body 'x'")
  })
})
