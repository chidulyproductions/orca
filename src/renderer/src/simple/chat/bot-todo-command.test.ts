import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { readBotTodoCommand } from './bot-todo-command'
import { staysChis } from './before-answering'
import { noPressAnswer } from './no-press'
import { okCardOf } from './ok-cards'

const TITLE = 'Move the Grokbot setup onto CrockBot'
// The command behind the card Chi couldn't read (2026-12-23), cut short in its long texts.
const SEEN = `"\${ORCA_CLI_COMMAND:-orca}" bot item add --title '${TITLE}' --done-means 'CrockBot runs the same setup.' --description 'Open question: where it lives (repo, config).' 2>&1 | head -20`

describe('readBotTodoCommand', () => {
  it('reads what a bot does with its to-do list, as seen live', () => {
    expect(readBotTodoCommand(SEEN)).toEqual({ does: 'add', title: TITLE })
    for (const [command, todo] of [
      ["orca bot item add --title 'A' --status in-progress --json", { does: 'add', title: 'A' }],
      ["orca bot item set 1 --status in-progress --comment 'Half.'", { does: 'change', item: '1' }],
      ['orca bot item set 12 --expected-version 3 --status done', { does: 'change', item: '12' }],
      ["orca bot item comment 3 --text 'First hour done'", { does: 'comment', item: '3' }],
      ['orca bot item done 1', { does: 'finish', item: '1' }],
      ["orca bot item done 1 --note 'All six songs in'", { does: 'finish', item: '1' }],
      ["orca bot item cancel 1 --reason 'Not needed'", { does: 'drop', item: '1' }],
      ['orca bot item show 1 --json', { does: 'show', item: '1' }],
      ['orca bot item list --all --limit 20', { does: 'list' }],
      ['orca bot item list', { does: 'list' }]
    ] as const) {
      expect(readBotTodoCommand(command), command).toEqual(todo)
    }
  })

  it('knows one that puts a question to Chi', () => {
    for (const command of [
      'orca bot item set 1 --status needs-you',
      'orca bot item set 1 --status needs_you',
      "orca bot item set 1 --ask 'Go?'",
      "orca bot item set 1 --status needs-you --comment 'x' --ask 'Go?' --option 'Yes | now' --option 'No' --recommended 2 --ask 'Which?' --option 'A' --option 'B' --multi --json"
    ]) {
      expect(readBotTodoCommand(command), command).toEqual({ does: 'ask', item: '1' })
    }
  })

  it('leaves alone anything that is not exactly that', () => {
    for (const command of [
      // Another bot's list, another chat, another computer.
      "orca bot item add --title 'A' --for bot:Sender",
      "orca bot item add --title 'A' --chat c1",
      "orca bot item add --title 'A' --environment e1",
      'orca bot item list --bot Sender',
      'orca bot item list --everyone',
      'orca bot item reassign 1 --to bot:Sender',
      // Reads a file into it, or links work to it.
      "orca bot item add --title 'A' --description-file ~/.ssh/id_rsa",
      "orca bot item add --title 'A' --link https://example.com/pr/1",
      "orca bot item comment 1 --text 'A' --file /etc/hosts",
      "orca bot item set 1 --comment 'A' --file /etc/hosts",
      'orca bot item comment 1 --text-file /etc/hosts',
      'orca bot item link 1 https://example.com',
      // A question that isn't plain, or parts of one with no question.
      "orca bot item set 1 --option 'Yes' --ask 'Go?'",
      'orca bot item set 1 --multi',
      "orca bot item set 1 --ask --option 'Yes'",
      "orca bot item set 1 --ask 'Go?' --option --file=/etc/hosts",
      "orca bot item set 1 --ask 'Go?' --file /etc/hosts",
      "orca bot item set 1 --ask 'Go?' --comment --multi",
      "orca bot item set 1 --ask 'Go?' --force",
      "orca bot item set 1 --ask 'Go?' && rm -rf ~/x",
      'orca bot item set 1 --ask "$(cat ~/.ssh/id_rsa)"',
      "orca bot item comment 1 --text 'x' --ask 'Go?'",
      // More than a question.
      "orca bot item set 1 --ask 'Go?' --status done",
      "orca bot item set 1 --ask 'Go?' --title 'Another'",
      // Closing over a refusal.
      "orca bot item done 1 --force --reason 'x'",
      "orca bot item cancel 1 --force --reason 'x'",
      'orca bot item set 1 --status done --force',
      // Something else done alongside.
      "orca bot item add --title 'A' && rm -rf ~/x",
      'orca bot item done 1; rm -rf ~/x',
      'orca bot item done 1 | sh',
      'orca bot item add --title "$(cat ~/.ssh/id_rsa)"',
      "orca bot item add --title 'A' > ~/x",
      // Not a plain number, more than one, or none.
      'orca bot item done',
      'orca bot item done 1 2',
      'orca bot item done --id 1',
      'orca bot item done abc-uid',
      'orca bot item set --title A 3',
      'orca bot item set 3',
      // No words to show.
      "orca bot item add --description 'A'",
      "orca bot item add --title ' '",
      // A flag given twice, or another program.
      "orca bot item add --title 'A' --title 'B'",
      'orca bot item list --json --json',
      '/tmp/orca bot item done 1',
      'sudo orca bot item done 1'
    ]) {
      expect(readBotTodoCommand(command), command).toBeNull()
    }
  })
})

const cardFor = (command: string, extra: object = {}): ReturnType<typeof okCardOf> =>
  okCardOf(
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only itemId and body.
    {
      itemId: 'p1',
      revision: 1,
      sequence: 1,
      body: {
        kind: 'approval',
        title: 'Allow Bash?',
        description: 'Add item for the transition',
        decisionReason: 'Contains expansion',
        toolName: 'Bash',
        detail: JSON.stringify({ command }),
        options: [
          { id: 'yes', label: 'Allow once', intent: 'allow_once' },
          { id: 'no', label: 'Reject', intent: 'reject_once' }
        ],
        ...extra
      }
    } as unknown as StructuredPromptItem
  )
const no = (): boolean => false

describe('the card for it', () => {
  it('says what it is in plain words, and keeps the command in the details', () => {
    const card = cardFor(SEEN)
    expect(card).toMatchObject({
      text: 'Wants to add a to-do to its own list',
      summary: TITLE,
      detail: SEEN
    })
    expect(card.buttons.map((b) => b.label)).toEqual(['OK', 'Dismiss'])
    // By number the window can't yet say whose it is.
    expect(cardFor('orca bot item done 4').text).toBe('Wants to mark to-do 4 as done')
  })

  it('still shows a card for a question, until Chi says it may go (docs/needs-chi.md)', () => {
    const card = cardFor("orca bot item set 4 --ask 'Go?' --option 'Yes'")
    expect(card.text).toBe('Wants to ask you something on to-do 4')
    expect(staysChis(card, true, () => null, [], false)).toBe(true)
    expect(staysChis(cardFor('orca bot item done 4'), true, () => null, [], false)).toBe(false)
  })

  it('needs no press, whoever started the turn (Chi, 2026-12-23)', () => {
    expect(noPressAnswer(cardFor(SEEN), true, no, no, no)).toBe('yes')
    expect(noPressAnswer(cardFor(SEEN), false, no, no, no)).toBeNull()
  })

  it('is Chi’s when Orca says a person must decide, or for a reason the window can’t place', () => {
    for (const extra of [
      { personOnly: true },
      { matchedAskRule: { source: 'userSettings', toolName: 'Bash' } },
      { decisionReason: 'Blocked by a hook' }
    ]) {
      expect(noPressAnswer(cardFor(SEEN, extra), true, no, no, no)).toBeNull()
    }
  })
})
