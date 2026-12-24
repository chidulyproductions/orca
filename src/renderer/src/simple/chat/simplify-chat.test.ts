import { describe, expect, it } from 'vitest'
import { ASK_FIRST_WHY } from '../../../../shared/simple/ask-first-why'
import {
  AGENT_SESSION_RESTART_WORK_CONTINUATION_MESSAGE,
  type BotCreateOfferRecord,
  type NativeChatMessage
} from '../orca'
import { handoverMessage } from './finish-on-claude'
import {
  NEEDS_YOU_TEXT,
  lastTurnStartedByChi,
  simplifyChat,
  type CardReader
} from './simplify-chat'

let n = 0
const msg = (
  role: NativeChatMessage['role'],
  blocks: NativeChatMessage['blocks'],
  extra: Partial<NativeChatMessage> = {}
): NativeChatMessage =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture builds a partial NativeChatMessage; simplifyChat reads only role, blocks, producer linkage, command, from, asker, sentAs and failure.
  ({
    id: `m${n++}`,
    role,
    blocks,
    timestamp: null,
    source: 'transcript',
    ...extra
  }) as NativeChatMessage
const text = (t: string) => ({ type: 'text' as const, text: t })
// Stands in for blocks and fields whose contents simplifyChat never reads.
const junk = <T>(value: unknown): T =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the value only has to be present, its shape is never read.
  value as T
const idle = { working: false, stuck: false, waitingForOk: false }

describe('simplifyChat', () => {
  it('keeps my messages and the bot’s words, drops everything else', () => {
    const items = simplifyChat(
      [
        msg('user', [text('Add the gig')]),
        msg('reasoning', [text('thinking…')]),
        msg('assistant', [text('On it.'), junk({ type: 'tool-call' })]),
        msg('tool', [junk({ type: 'tool-result' })]),
        msg('system', [text('Context compacted')]),
        msg('assistant', [text('Done. It’s on your calendar.')])
      ],
      idle
    )
    expect(items.map((i) => ('text' in i ? [i.kind, i.text] : [i.kind]))).toEqual([
      ['from-me', 'Add the gig'],
      ['from-bot', 'On it.\n\nDone. It’s on your calendar.']
    ])
  })

  it('leaves out Orca’s restart note, and still knows whose turn goes on after it', () => {
    const note = msg('user', [text(AGENT_SESSION_RESTART_WORK_CONTINUATION_MESSAGE)])
    const mine = [msg('user', [text('Add the gig')]), note]
    expect(simplifyChat(mine, idle).map((i) => i.kind)).toEqual(['from-me'])
    expect(lastTurnStartedByChi(mine)).toBe(true)
    expect(lastTurnStartedByChi([note])).toBe(false)
    // One that never reached the bot leaves it idle, so that is said.
    expect(simplifyChat([{ ...note, unsent: true }], idle).map((i) => i.kind)).toEqual([
      'not-resumed'
    ])
    // Chi asking about the note is Chi's own message.
    const asked = `${AGENT_SESSION_RESTART_WORK_CONTINUATION_MESSAGE} What does this mean?`
    expect(simplifyChat([msg('user', [text(asked)])], idle).map((i) => i.kind)).toEqual(['from-me'])
  })

  it('starts a new bubble where a time or “New” belongs between two things a bot said', () => {
    const noon = new Date(2026, 11, 23, 12).getTime()
    const said = (minutes: number): NativeChatMessage =>
      msg('assistant', [text(`at ${minutes}`)], { timestamp: noon + minutes * 60_000 })
    const read = (leftAt: number | null): (string | null)[] =>
      simplifyChat([said(0), said(5), said(70)], { ...idle, leftAt }).map((i) =>
        'text' in i ? i.text : null
      )
    expect(read(null)).toEqual(['at 0\n\nat 5', 'at 70'])
    expect(read(noon + 60_000)).toEqual(['at 0', 'at 5', 'at 70'])
  })

  it('hides slash commands, agent-to-agent mail, connector-relayed asks, special deliveries and failure lines', () => {
    const items = simplifyChat(
      [
        msg('user', [text('/compact')], { command: { name: 'compact' } }),
        msg('user', [text('from another bot')], { from: junk({}) }),
        msg('user', [text('asked in Slack')], { asker: junk({}) }),
        msg('user', [text('queued note')], { sentAs: junk('queued') }),
        msg('assistant', [{ ...text('API error 500'), failure: junk({}) }])
      ],
      idle
    )
    expect(items).toEqual([])
  })

  it('drops rows a sub-agent produced, keeping only the main thread', () => {
    const items = simplifyChat(
      [
        msg('user', [text('Main ask')]),
        msg('user', [text('sub-agent prompt')], { agentId: 'x' }),
        msg('assistant', [text('sub-agent reply')], { agentId: 'x' }),
        msg('assistant', [text('Main answer')])
      ],
      idle
    )
    expect(items.map((i) => ('text' in i ? [i.kind, i.text] : [i.kind]))).toEqual([
      ['from-me', 'Main ask'],
      ['from-bot', 'Main answer']
    ])
  })

  it('marks a message the bot’s computer refused, so it never looks sent', () => {
    expect(
      simplifyChat([msg('user', [text('Add the gig')], { unsent: true })], idle)
    ).toMatchObject([{ kind: 'from-me', text: 'Add the gig', unsent: true }])
  })

  it('adds a working line while busy and a stuck line when stuck', () => {
    expect(simplifyChat([], { ...idle, working: true })).toEqual([{ kind: 'working' }])
    expect(simplifyChat([], { ...idle, stuck: true })).toEqual([{ kind: 'stuck' }])
    expect(simplifyChat([], idle)).toEqual([])
    // A refused start says why: asking again wouldn't help. Any other failure stays as it was.
    expect(simplifyChat([], { ...idle, stuck: true, stuckOn: ASK_FIRST_WHY.settings })).toEqual([
      { kind: 'stuck', why: ASK_FIRST_WHY.settings }
    ])
    expect(simplifyChat([], { ...idle, stuck: true, stuckOn: 'ECONNRESET' })).toEqual([
      { kind: 'stuck' }
    ])
  })

  it('says it is waiting for Chi, not working, while an OK card waits', () => {
    expect(simplifyChat([], { ...idle, working: true, waitingForOk: true })).toEqual([
      { kind: 'waiting-for-ok' }
    ])
  })

  it('drops bot messages that have no words', () => {
    expect(simplifyChat([msg('assistant', [junk({ type: 'tool-call' })])], idle)).toEqual([])
  })

  it('turns a status line that carries an Orca bot card into a needs-you item', () => {
    const cardLine = {
      ...text('Connect Google?'),
      connectorOffer: { botId: 'b', source: 'github' as const }
    }
    const reply = msg('assistant', [text('Sure.'), cardLine])
    const items = simplifyChat(
      [reply],
      idle,
      // Injected reader: the real one needs fully-formed card payloads.
      (block) =>
        block === cardLine ? [junk({ kind: 'connectorOffer', value: { source: 'github' } })] : []
    )
    expect(items).toEqual([
      { kind: 'from-bot', id: reply.id, text: 'Sure.' },
      {
        kind: 'needs-you',
        id: `${reply.id}:1`,
        text: "This bot needs something the simple window can't show yet."
      }
    ])
  })

  it('draws Orca’s own card for connecting Google, and no other connector’s', () => {
    const line = text('Maker asks to connect Google.')
    const read = (card: object): (string | undefined)[] =>
      simplifyChat([msg('system', [line])], idle, () => [junk(card)]).map((i) => i.kind)
    const offer = (value: object): object => ({ kind: 'connectorOffer', value })
    expect(read(offer({ botId: 'b', source: 'google' }))).toEqual(['connect-google'])
    expect(read({ kind: 'googleSetup', value: { botId: 'b', runId: 'r', card: 'path' } })).toEqual([
      'connect-google'
    ])
    expect(read(offer({ botId: 'b', source: 'slack' }))).toEqual(['needs-you'])
    expect(read(offer({ botId: 'b', source: 'google', signIn: true }))).toEqual(['needs-you'])
  })

  it('keeps card lines out of the bot words and sub-agent cards out of the chat', () => {
    const cardLine = {
      ...text('Offer text'),
      connectorOffer: { botId: 'b', source: 'github' as const }
    }
    const reader: CardReader = (block) =>
      block === cardLine ? [junk({ kind: 'connectorOffer', value: { source: 'github' } })] : []
    expect(simplifyChat([msg('assistant', [cardLine], { agentId: 'x' })], idle, reader)).toEqual([])
    expect(simplifyChat([msg('assistant', [cardLine])], idle, reader).map((i) => i.kind)).toEqual([
      'needs-you'
    ])
  })

  it('hides Orca’s own user turns (bot-created note, card answers, automation runs)', () => {
    const items = simplifyChat(
      [
        msg('user', [text('Orca: you were just created.')], { orcaNotice: 'bot-created' }),
        msg('user', [text('answered a card')], { orcaNotice: 'card-answer' }),
        msg('user', [text('scheduled run')], { automationRun: junk({}) })
      ],
      idle
    )
    expect(items).toEqual([])
  })

  it('says which routine failed and why, until it was sent again', () => {
    const run = { runId: 'r1', automation: { name: 'Gig check' } }
    const again = { ...run, runId: 'r2' }
    const why = `Orca couldn't prepare OpenCode to start: ${ASK_FIRST_WHY.mode}`
    const note = (outcome: 'finished' | 'couldNotFinish', result: string) => ({
      automationId: 'a1',
      automationName: 'Gig check',
      botName: 'Gig Bot',
      runId: 'r1',
      trigger: 'schedule' as const,
      outcome,
      result,
      at: 0
    })
    const items = simplifyChat(
      [
        msg('system', [], { automationRunNotStarted: junk({ run, error: why }) }),
        msg('system', [], {
          automationRunNotStarted: junk({ run, error: 'No room on the disk.' })
        }),
        // Run again later, and that time a chat took it: Orca keeps both rows.
        msg('system', [], { automationRunNotStarted: junk({ run: again, error: why }) }),
        msg('user', [text('check the gigs')], { automationRun: junk(again) }),
        msg('system', [
          // As Orca keeps it: on the note's own line, not on the message.
          { ...text('Gig check couldn’t finish'), automationResult: note('couldNotFinish', why) }
        ]),
        msg('system', [
          { ...text('Gig check finished'), automationResult: note('finished', 'All set.') }
        ])
      ],
      idle
    )
    expect(items.map((i) => ('text' in i ? [i.kind, i.text] : [i.kind]))).toEqual([
      ['routine-failed', `The routine “Gig check” didn’t start. ${ASK_FIRST_WHY.mode}`],
      ['routine-failed', 'The routine “Gig check” didn’t start. No room on the disk.'],
      ['routine-failed', `The routine “Gig check” didn’t finish. ${ASK_FIRST_WHY.mode}`]
    ])
  })

  it('draws what went with Chi’s message apart from his words', () => {
    const picture = { type: 'image-ref', path: '/x/room.png' }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; simplifyChat reads only these fields of a block.
    const blocks = [text('Read this\n\n@"/x/set list.pdf"'), picture] as Parameters<typeof msg>[1]
    expect(simplifyChat([msg('user', blocks, { id: 'u' })], idle)).toEqual([
      {
        kind: 'from-me',
        id: 'u',
        text: 'Read this',
        pictures: ['/x/room.png'],
        files: ['/x/set list.pdf']
      }
    ])
    expect(simplifyChat([msg('user', blocks.slice(1), { id: 'u' })], idle)).toEqual([
      { kind: 'from-me', id: 'u', text: '', pictures: ['/x/room.png'] }
    ])
  })

  describe('bot-create offers', () => {
    const offer = junk<BotCreateOfferRecord>({ offerId: 'o1', proposal: { name: 'Gig Bot' } })
    const offerLine = text('OFFER')
    const readOffer: CardReader = (block) =>
      block === offerLine ? [junk({ kind: 'createOffer', value: offer })] : []
    const offerMsg = () => msg('system', [offerLine], { id: 'sys1' })

    it('turns an offer on a status line into a make-bot item, in order', () => {
      const items = simplifyChat(
        [
          msg('user', [text('make me a gig bot')]),
          offerMsg(),
          msg('system', [text('some other status')]),
          msg('assistant', [text('Here you go.')])
        ],
        { ...idle, offerTurn: () => ({ turnId: 't1', byChi: true }) },
        readOffer
      )
      expect(items.map((i) => i.kind)).toEqual(['from-me', 'make-bot', 'from-bot'])
      expect(items[1]).toEqual({
        kind: 'make-bot',
        id: 'sys1',
        messageId: 'sys1',
        offer,
        askedByChi: true,
        firstInTurn: true
      })
    })

    it('marks only the first offer of each of Chi’s turns as firstInTurn, even if he types mid-turn', () => {
      const second = text('OFFER 2')
      const reader: CardReader = (block) =>
        block === offerLine || block === second ? [junk({ kind: 'createOffer', value: offer })] : []
      const items = simplifyChat(
        [
          msg('user', [text('make me two bots')]),
          msg('system', [offerLine], { id: 's1' }),
          msg('user', [text('thanks')]),
          msg('system', [second], { id: 's2' }),
          msg('assistant', [offerLine, second], { id: 'a1' }),
          msg('user', [text('and another')]),
          msg('system', [second], { id: 's3' })
        ],
        { ...idle, offerTurn: (id) => ({ turnId: id === 's3' ? 't2' : 't1', byChi: true }) },
        reader
      ).flatMap((i) => (i.kind === 'make-bot' ? [[i.id, i.firstInTurn]] : []))
      expect(items).toEqual([
        ['s1', true],
        ['s2', false],
        ['a1', false],
        ['a1:1', false],
        ['s3', true]
      ])
    })

    it('asks when the offer can’t be traced to a turn of Chi’s, whatever the last message says', () => {
      const items = simplifyChat([msg('user', [text('make a bot')]), offerMsg()], idle, readOffer)
      expect(items[1]).toMatchObject({ kind: 'make-bot', askedByChi: false, firstInTurn: false })
    })

    it('an offer that couldn’t be proven Chi’s still uses up its turn (review finding)', () => {
      const items = simplifyChat(
        [msg('system', [offerLine], { id: 'a' }), msg('system', [offerLine], { id: 'b' })],
        { ...idle, offerTurn: (id) => ({ turnId: 't1', byChi: id === 'b' }) },
        readOffer
      )
      expect(items).toMatchObject([
        { askedByChi: false, firstInTurn: true },
        { askedByChi: true, firstInTurn: false }
      ])
    })

    it('draws an import plan as a card, and what came over as quiet lines', () => {
      const plan = {
        botId: 'b1',
        app: 'Grok Bot',
        name: 'Sunny',
        items: [{ group: 'comes' as const, what: 'Who Sunny is', why: 'In its own words' }]
      }
      const done = {
        botId: 'b1',
        app: 'Grok Bot',
        name: 'Sunny',
        created: [{ kind: 'memory' as const, what: '6 facts\nAll safe' }],
        stayed: ['Weather'],
        paused: 1
      }
      const line = { ...text('Import plan'), botImportPlan: plan }
      const after = { ...text('Sunny came over'), botImportDone: done }
      const items = simplifyChat(
        [
          msg('system', [line], { id: 'p1' }),
          msg('system', [line], { id: 'p2' }),
          msg('system', [after], { id: 'd1' })
        ],
        idle
      )
      expect(items).toEqual([
        { kind: 'import-plan', id: 'p1:0:plan:0', messageId: 'p1', plan, replaced: true },
        { kind: 'import-plan', id: 'p2:0:plan:0', messageId: 'p2', plan, replaced: false },
        {
          kind: 'import-done',
          id: 'd1:0:done:0',
          text: 'Sunny came over from Grok Bot.\n- 6 facts All safe\nStayed in Grok Bot: Weather.\nTurn the automations on once the old bot is switched off in Grok Bot.'
        }
      ])
    })

    it('keeps any other card on the status line as needs-you', () => {
      const other = text('Connect?')
      const items = simplifyChat([msg('system', [other], { id: 'sys2' })], idle, (b) =>
        b === other ? [junk({ kind: 'connectorOffer', value: { source: 'github' } })] : []
      )
      expect(items).toEqual([{ kind: 'needs-you', id: 'sys2:0', text: NEEDS_YOU_TEXT }])
    })
  })

  describe('the handover to Claude', () => {
    const handover = (fromBrain: string) =>
      handoverMessage({
        items: [
          { kind: 'from-me', id: '1', text: 'List my gigs' },
          { kind: 'from-bot', id: '2', text: 'You have three.' },
          { kind: 'from-me', id: '3', text: 'Draft the timeline' }
        ],
        botName: 'Gig Bot',
        fromBrain,
        lastTurnByChi: true
      }) ?? ''

    it('is a quiet line, never a bubble from Chi, including when read back after a reload', () => {
      const m = msg('user', [text(handover('DeepSeek · free'))], { id: 'h1' })
      const items = simplifyChat([m, msg('assistant', [text('On it.')])], idle)
      expect(items).toEqual([
        { kind: 'handover', id: 'h1', fromBrain: 'DeepSeek' },
        { kind: 'from-bot', id: expect.any(String), text: 'On it.' }
      ])
    })

    it('recognises the handover from every brain label', () => {
      for (const label of ['DeepSeek · free', 'Gemini · free', 'the free brain']) {
        const items = simplifyChat([msg('user', [text(handover(label))], { id: 'h' })], idle)
        expect(items).toEqual([
          { kind: 'handover', id: 'h', fromBrain: label.replace(' · free', '') }
        ])
      }
    })

    it('leaves Chi’s own words that only mention moving alone', () => {
      const items = simplifyChat([msg('user', [text('I’m moving house next week')])], idle)
      expect(items.map((i) => i.kind)).toEqual(['from-me'])
    })
  })
})

describe('lastTurnStartedByChi', () => {
  it('is true when Chi’s own message started the last turn, even with replies after it', () => {
    expect(
      lastTurnStartedByChi([msg('user', [text('hi')]), msg('assistant', [text('hello')])])
    ).toBe(true)
  })

  it('is false when a routine, another bot or a relayed message started the last turn', () => {
    const starters: Partial<NativeChatMessage>[] = [
      { automationRun: junk({}) },
      { from: junk({}) },
      { asker: junk({}) }
    ]
    for (const extra of starters) {
      expect(
        lastTurnStartedByChi([
          msg('user', [text('hi')]),
          msg('user', [text('scheduled')], extra),
          msg('assistant', [text('ran it')])
        ])
      ).toBe(false)
    }
  })

  it('looks past a card answer, which is not a new turn', () => {
    expect(
      lastTurnStartedByChi([
        msg('user', [text('hi')]),
        msg('user', [text('ok')], { orcaNotice: 'card-answer' })
      ])
    ).toBe(true)
  })

  it('is false with nothing user-side, and false for a handover turn', () => {
    expect(lastTurnStartedByChi([msg('assistant', [text('hello')])])).toBe(false)
    const handover =
      handoverMessage({
        items: [{ kind: 'from-me', id: '1', text: 'go' }],
        botName: 'B',
        fromBrain: 'DeepSeek · free',
        lastTurnByChi: true
      }) ?? ''
    expect(lastTurnStartedByChi([msg('user', [text(handover)])])).toBe(false)
  })

  it('ignores sub-agent rows', () => {
    expect(
      lastTurnStartedByChi([
        msg('user', [text('hi')]),
        msg('user', [text('sub prompt')], { agentId: 'x', automationRun: junk({}) })
      ])
    ).toBe(true)
  })
})

describe('bots talking to each other', () => {
  const mail = (name: string | null): NativeChatMessage['from'] =>
    junk({
      kind: 'agent',
      senders: [{ party: { address: 'orca_session_id:a' }, name, bot: true }],
      orchestration: { message: 'mail-notice', mailbox: 'x', dispatchId: null, messages: [] }
    })
  const readMail = (blocks: NativeChatMessage['blocks']): string =>
    blocks[0]?.type === 'text' ? blocks[0].text.replace('ENVELOPE ', '') : ''
  const noCards: CardReader = () => []

  it('shows mail from another bot as a quiet line that names the bot, never as Chi’s bubble', () => {
    const items = simplifyChat(
      [msg('user', [text('ENVELOPE What is 2 plus 2?')], { id: 'q', from: mail('Wedding Music') })],
      idle,
      noCards,
      readMail
    )
    expect(items).toEqual([
      { kind: 'from-other-bot', id: 'q', botName: 'Wedding Music', text: 'What is 2 plus 2?' }
    ])
  })

  it('still draws the line when Orca has no name for the sender', () => {
    const items = simplifyChat(
      [msg('user', [text('ENVELOPE hi')], { id: 'q', from: mail(null) })],
      idle,
      noCards,
      readMail
    )
    expect(items).toEqual([{ kind: 'from-other-bot', id: 'q', botName: null, text: 'hi' }])
  })

  it('draws nothing for mail in which no bot said anything (Orca’s own notes to the bot)', () => {
    const items = simplifyChat(
      [msg('user', [text('raw')], { from: mail('Wedding Music') })],
      idle,
      noCards,
      () => ''
    )
    expect(items).toEqual([])
  })

  it('keeps other agent traffic hidden: a worker’s task is not bot mail', () => {
    const task = junk<NativeChatMessage['from']>({
      kind: 'agent',
      senders: [],
      orchestration: { message: 'task', runId: 'r', taskId: 't', dispatchId: 'd' }
    })
    expect(simplifyChat([msg('user', [text('do it')], { from: task })], idle, noCards)).toEqual([])
  })

  it('mail from another bot does not count as Chi starting the turn', () => {
    expect(
      lastTurnStartedByChi([
        msg('user', [text('hi')]),
        msg('user', [text('ENVELOPE q')], { from: mail('Wedding Music') })
      ])
    ).toBe(false)
  })

  it('shows a saved note as a quiet line, not "can’t show yet"', () => {
    const saved = {
      botId: 'b',
      added: ['Favourite tea is oolong.'],
      removed: [],
      topics: [],
      otherChanges: 0
    }
    const line = {
      ...text('Memory updated · 1 added'),
      ...junk<object>({ botMemoryUpdated: saved })
    }
    const reply = msg('assistant', [text('Saved.')], { id: 'a1' })
    const receipt = msg('system', [line], { id: 'sys1' })
    const reader: CardReader = (block) =>
      'botMemoryUpdated' in block ? [{ kind: 'memoryUpdated', value: saved }] : []
    expect(simplifyChat([reply, receipt], idle, reader)).toEqual([
      { kind: 'from-bot', id: 'a1', text: 'Saved.' },
      { kind: 'notes', id: 'sys1:0:notes:0', lines: ['Remembered: Favourite tea is oolong.'] }
    ])
  })

  it('still says "can’t show yet" for a card it can’t draw that rides with a saved note', () => {
    const saved = { botId: 'b', added: ['a'], removed: [], topics: [], otherChanges: 0 }
    const line = text('Memory updated')
    const reader: CardReader = (block) =>
      block === line
        ? [
            { kind: 'memoryUpdated', value: saved },
            junk({ kind: 'connectorOffer', value: { source: 'github' } })
          ]
        : []
    const kinds = simplifyChat([msg('system', [line], { id: 's' })], idle, reader).map(
      (i) => i.kind
    )
    expect(kinds).toEqual(['notes', 'needs-you'])
  })

  it('shows what this bot asked another bot as Orca’s own line, not "can’t show yet"', () => {
    const request = {
      toBotId: 'b2',
      toBotName: 'Wedding Music',
      purpose: 'question' as const,
      subject: 'What is the first dance?',
      messageId: 'msg_1'
    }
    const reader: CardReader = (block) =>
      'botRequest' in block ? [{ kind: 'botRequest', value: request }] : []
    const items = simplifyChat(
      [
        ...['Not this one.', 'For the June wedding.'].flatMap((body, n) => [
          msg('assistant', [
            {
              type: 'tool-call',
              name: 'Bash',
              callId: `call${n}`,
              input: {
                command: `orca orchestration send --to 'bot:Wedding Music' --type question --subject 'What is the first dance?' --body '${body}'`
              }
            }
          ]),
          msg('tool', [
            { type: 'tool-result', callId: `call${n}`, output: `messageId=msg_${n}\nNext: wait.` }
          ])
        ]),
        msg(
          'system',
          [
            {
              ...text('Asked Wedding Music: What is the first dance?'),
              ...junk<object>({ botRequest: request })
            }
          ],
          {
            id: 'sys1'
          }
        )
      ],
      idle,
      reader
    )
    expect(items).toEqual([
      {
        kind: 'to-other-bot',
        id: 'sys1:0:to:0',
        text: 'Asked Wedding Music: What is the first dance?',
        request,
        asked: 'For the June wedding.'
      }
    ])
  })

  it('never prints Orca’s NO_REPLY marker', () => {
    const items = simplifyChat(
      [
        msg('assistant', [text('Handed off.')]),
        msg('assistant', [text('NO_REPLY')]),
        msg('assistant', [text('**NO_REPLY**')]),
        msg('assistant', [text('Saved the list.\n\nNO_REPLY')])
      ],
      idle
    )
    expect(items.map((i) => ('text' in i ? i.text : i.kind))).toEqual([
      'Handed off.\n\nSaved the list.'
    ])
  })
})
