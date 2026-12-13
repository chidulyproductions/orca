import { describe, expect, it } from 'vitest'
import type { NativeChatMessage } from '../orca'
import { simplifyChat } from './simplify-chat'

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
const idle = { working: false, stuck: false }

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

  it('adds a working line while busy and a stuck line when stuck', () => {
    expect(simplifyChat([], { working: true, stuck: false })).toEqual([{ kind: 'working' }])
    expect(simplifyChat([], { working: false, stuck: true })).toEqual([{ kind: 'stuck' }])
    expect(simplifyChat([], idle)).toEqual([])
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
    const reader = (block: unknown): unknown[] => (block === cardLine ? [{}] : [])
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
})
