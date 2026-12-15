import { describe, expect, it } from 'vitest'
import type { BotCreateOfferRecord, NativeChatMessage } from '../orca'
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
      (block) => (block === cardLine ? [junk({ kind: 'connectorOffer' })] : [])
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

  it('keeps card lines out of the bot words and sub-agent cards out of the chat', () => {
    const cardLine = {
      ...text('Offer text'),
      connectorOffer: { botId: 'b', source: 'github' as const }
    }
    const reader: CardReader = (block) =>
      block === cardLine ? [junk({ kind: 'connectorOffer' })] : []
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
        idle,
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

    it('marks only the first offer after a message as firstInTurn, and starts again on the next message', () => {
      const second = text('OFFER 2')
      const reader: CardReader = (block) =>
        block === offerLine || block === second ? [junk({ kind: 'createOffer', value: offer })] : []
      const items = simplifyChat(
        [
          msg('user', [text('make me two bots')]),
          msg('system', [offerLine], { id: 's1' }),
          msg('system', [second], { id: 's2' }),
          msg('assistant', [offerLine, second], { id: 'a1' }),
          msg('user', [text('and another')]),
          msg('system', [second], { id: 's3' })
        ],
        idle,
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

    const askedBy = (...before: NativeChatMessage[]) =>
      simplifyChat([...before, offerMsg()], idle, readOffer).find((i) => i.kind === 'make-bot')

    it('is askedByChi when Chi’s own message started the turn', () => {
      expect(askedBy(msg('user', [text('make a bot')]))).toMatchObject({ askedByChi: true })
    })

    it.each<[string, Partial<NativeChatMessage>]>([
      ['an automation run', { automationRun: junk({}) }],
      ['another bot', { from: junk({}) }],
      ['a relayed message', { asker: junk({}) }]
    ])('is not askedByChi when %s started the turn', (_name, extra) => {
      expect(
        askedBy(msg('user', [text('make a bot')]), msg('user', [text('later')], extra))
      ).toMatchObject({ askedByChi: false })
    })

    it('is not askedByChi when nothing user-side came before the offer', () => {
      expect(askedBy()).toMatchObject({ askedByChi: false })
    })

    it('looks past a card answer, which does not start a new turn', () => {
      expect(
        askedBy(
          msg('user', [text('make a bot')]),
          msg('user', [text('ok')], { orcaNotice: 'card-answer' })
        )
      ).toMatchObject({ askedByChi: true })
    })

    it('is not askedByChi in the turn a handover started (Chi did not type it)', () => {
      const handover =
        handoverMessage({
          items: [{ kind: 'from-me', id: 'x', text: 'make a bot' }],
          botName: 'Gig Bot',
          fromBrain: 'DeepSeek · free',
          lastTurnByChi: true
        }) ?? ''
      expect(askedBy(msg('user', [text(handover)]))).toMatchObject({ askedByChi: false })
    })

    it('keeps any other card on the status line as needs-you', () => {
      const other = text('Connect?')
      const items = simplifyChat([msg('system', [other], { id: 'sys2' })], idle, (b) =>
        b === other ? [junk({ kind: 'connectorOffer' })] : []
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
        ? [{ kind: 'memoryUpdated', value: saved }, junk({ kind: 'connectorOffer' })]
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
        text: 'Asked Wedding Music: What is the first dance?'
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
