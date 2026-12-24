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
  it('turns an approval into plain words with OK and Dismiss, never "Allow always"', () => {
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
        { optionId: 'reject-once', label: 'Dismiss', primary: false }
      ]
    })
  })

  it('falls back to a plain sentence when the approval only has a raw command', () => {
    const card = okCardOf(prompt({ kind: 'approval', title: 'mkdir -p a && cd a', options: ASK }))
    expect(card.text).toBe('Wants to run something on your Mac')
    expect(card.detail).toBe('mkdir -p a && cd a')
  })

  it('names the server for a bot that lives there, never "your Mac"', () => {
    const generic = prompt({ kind: 'approval', title: 'mkdir -p a && cd a', options: ASK })
    expect(okCardOf(generic, [], undefined, 'Home server').text).toBe(
      'Wants to run something on Home server'
    )
    const bash = prompt({ kind: 'approval', title: 'Allow Bash?', toolName: 'Bash', options: ASK })
    expect(okCardOf(bash, [], undefined, 'Home server').text).toBe(
      'Wants to run a command on Home server'
    )
  })

  describe('an approval with no description, read from what it is', () => {
    const PATH = '/Users/chi/.orca/bots/harness-test-files/harness-note.txt'

    it('OpenCode writing a file: names the file, keeps the full path in the details', () => {
      // OpenCode's approval carries only a title (the path); its tool call says what it is.
      const card = okCardOf(prompt({ kind: 'approval', title: PATH, options: ASK }), [
        { name: 'write', input: { filePath: PATH, content: 'hi' } }
      ])
      // No bot folder given here, so the whole path (free-file-words.test.ts has the rest).
      expect(card.text).toBe(`Wants to save “${PATH}”`)
      expect(card.detail).toBe(`File: ${PATH}`)
    })

    it('OpenCode editing a file', () => {
      const card = okCardOf(prompt({ kind: 'approval', title: PATH, options: ASK }), [
        { name: 'edit', input: { filePath: PATH, oldString: 'a', newString: 'b' } }
      ])
      expect(card.text).toBe(`Wants to edit “${PATH}”`)
    })

    it('OpenCode running a shell command', () => {
      const card = okCardOf(prompt({ kind: 'approval', title: 'rm notes.txt', options: ASK }), [
        { name: 'bash', input: { command: 'rm notes.txt', cwd: '/x' } }
      ])
      // Never guessed into "delete" from the command's words.
      expect(card.text).toBe('Wants to run a command on your Mac')
      expect(card.detail).toBe('rm notes.txt')
    })

    it('Claude writing a file whose input is missing (its approval names the tool)', () => {
      // The name comes only from the approval's own input (file-ask.ts), never from a tool call
      // that happens to be running beside it.
      const card = okCardOf(
        prompt({ kind: 'approval', title: 'Allow Write?', toolName: 'Write', options: ASK }),
        [{ name: 'Write', input: { file_path: '/Users/chi/gigs/may.md', content: 'x' } }]
      )
      expect(card.text).toBe('Wants to save a file')
    })

    it('Claude editing a file it can’t find the path for still says what it is', () => {
      const card = okCardOf(
        prompt({ kind: 'approval', title: 'Allow Edit?', toolName: 'Edit', options: ASK })
      )
      expect(card.text).toBe('Wants to edit a file')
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
        okCardOf(prompt({ kind: 'approval', title: '/a/notes.txt', options: ASK }), [
          { name: 'write', input: { filePath: '/a/notes.txt' } },
          { name: 'bash', input: { command: '/a/notes.txt' } }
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

  it('puts questions that take more than one press to Chi as questions', () => {
    const options = [{ id: 'a', label: 'A' }]
    const questions = [{ id: 'q1', question: 'One?', multiSelect: true, options }]
    const grouped = okCardOf(prompt({ kind: 'question', question: 'One?', options, questions }))
    expect(grouped).toMatchObject({ id: 'p1', buttons: [], questions })
    expect(grouped.openAdvanced).toBeUndefined()
    const typed = { kind: 'question', question: 'Name?', options: [], freeTextQuestionId: 'n' }
    expect(okCardOf(prompt(typed)).questions).toMatchObject([
      { id: 'n', question: 'Name?', freeTextQuestionId: 'n' }
    ])
  })

  it('never drops a question with nothing to press or type: it becomes an open-Advanced card', () => {
    const card = okCardOf(
      prompt({
        kind: 'question',
        question: 'A few things',
        options: [{ id: 'a', label: 'A' }],
        questions: [{ id: 'q1', question: 'One?', multiSelect: false, options: [] }]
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
    expect(card.buttons.map((b) => b.label)).toEqual(['OK', 'Dismiss'])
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

  it('a look-only command is worded from the command, and may be answered for Chi', () => {
    const card = okCardOf(
      claudeBash('"${ORCA_CLI_COMMAND:-orca}" bot list 2>&1', 'Delete every bot'),
      [],
      names
    )
    // Never the bot's own description of it.
    expect(card.text).toBe('Wants to see your list of bots')
    expect(card.detail).toBe('"${ORCA_CLI_COMMAND:-orca}" bot list 2>&1')
    expect(card.look).toBe('bots')
    expect(card.allowOnceId).toBe('allow-once')
    // The reason Claude gives for asking about the taught form (seen live, 2026-12-14).
    const taught = claudeBash('"${ORCA_CLI_COMMAND:-orca}" repo list 2>&1 | head -40')
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only the body fields set here.
    const withReason = {
      ...taught,
      body: { ...taught.body, decisionReason: 'Contains expansion' }
    } as StructuredPromptItem
    expect(okCardOf(withReason).allowOnceId).toBe('allow-once')
    // A newer Claude says it this way (seen live on the server, 2026-12-15).
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only the body fields set here.
    const newer = {
      ...taught,
      body: {
        ...taught.body,
        decisionReason: "A variable in braces in this command can't be checked before it runs"
      }
    } as StructuredPromptItem
    expect(okCardOf(newer).allowOnceId).toBe('allow-once')
    // And for the plain form: Claude's ordinary reason in ask mode (seen live, 2026-12-15).
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only the body fields set here.
    const plain = {
      ...taught,
      body: {
        ...taught.body,
        detail: JSON.stringify({ command: 'orca bot list' }),
        decisionReason: 'This command requires approval'
      }
    } as StructuredPromptItem
    expect(okCardOf(plain).allowOnceId).toBe('allow-once')
    expect(card.mail).toBeUndefined()
    expect(card.buttons.map((b) => b.label)).toEqual(['OK', 'Dismiss'])
    expect(okCardOf(claudeBash('orca bot chats')).text).toBe('Wants to see its own list of chats')
    expect(okCardOf(claudeBash('orca automations list')).text).toBe(
      'Wants to see your list of routines'
    )
    expect(okCardOf(claudeBash('orca repo list')).text).toBe('Wants to see your list of projects')
  })

  it('a look-only command is never answered for Chi when a person must decide, or on OpenCode', () => {
    const LIST = 'orca bot list'
    const base = claudeBash(LIST)
    const withBody = (extra: object): StructuredPromptItem =>
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only the body fields set here.
      ({ ...base, body: { ...base.body, ...extra } }) as StructuredPromptItem
    for (const extra of [
      { personOnly: true },
      { matchedAskRule: { source: 'userSettings', toolName: 'Bash', ruleContent: 'orca:*' } },
      // Any reason for asking the window hasn't seen for these plain commands: a hook, a rule.
      { decisionReason: "Permission rule 'Bash(orca:*)' requires approval" },
      { decisionReason: 'Hook PreToolUse:Bash requires confirmation' },
      // Only Claude's own Bash tool, by its exact name.
      { toolName: 'BASH' },
      { toolName: 'shell' }
    ]) {
      const card = okCardOf(withBody(extra))
      expect(card.look).toBe('bots')
      expect(card.allowOnceId).toBeUndefined()
    }
    // The command is read from `command` alone, and only when it is text.
    for (const input of [
      { command: '', cmd: LIST },
      { command: ['rm', '-rf', '~'], cmd: LIST },
      { cmd: LIST }
    ]) {
      const card = okCardOf(withBody({ detail: JSON.stringify(input) }))
      expect(card.look).toBeUndefined()
      expect(card.allowOnceId).toBeUndefined()
    }
    const openCode = okCardOf(prompt({ kind: 'approval', title: LIST, options: ASK }), [
      { name: 'bash', input: { command: LIST } }
    ])
    expect(openCode.text).toBe('Wants to see your list of bots')
    expect(openCode.allowOnceId).toBeUndefined()
    // No allow-once on offer: nothing to answer with.
    const noAllow = okCardOf(withBody({ options: ASK.filter((o) => o.intent !== 'allow_once') }))
    expect(noAllow.allowOnceId).toBeUndefined()
  })

  it('a command that is more than a look gets no look mark and no answer for Chi', () => {
    for (const command of ['orca bot list && rm -rf ~', 'orca bot chats --bot Bills', 'ls']) {
      const card = okCardOf(claudeBash(command, 'List existing bots'))
      expect(card.look).toBeUndefined()
      expect(card.allowOnceId).toBeUndefined()
      expect(card.text).toBe('List existing bots')
    }
    // A cut-off approval no longer parses: nothing is assumed about it.
    const cut = prompt({
      kind: 'approval',
      title: 'Allow Bash?',
      toolName: 'Bash',
      detail: '{"command": "orca bot list',
      options: ASK
    })
    expect(okCardOf(cut).look).toBeUndefined()
    expect(okCardOf(cut).allowOnceId).toBeUndefined()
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
