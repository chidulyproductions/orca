import { describe, expect, it } from 'vitest'
import type { NativeChatMessage } from '../orca'
import { botMailText } from './bot-mail-text'
// A real message from a live run (2026-12-14): one of Orca's notes to the bot, then the answer.
import live from './bot-mail-text.fixture.json'

type From = NativeChatMessage['from']
const text = (t: string): NativeChatMessage['blocks'] => [{ type: 'text', text: t }]
// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; botMailText reads only orchestration.messages and their ranges.
const from = (value: unknown): From => value as From

/** One mail laid out as Orca writes it, with the ranges Orca would record. */
function envelope(parts: { subject: string; body?: string; payload?: string }): {
  blocks: NativeChatMessage['blocks']
  from: From
} {
  let t = '──── From: X (x) (question) ────\nSubject: '
  const subject: [number, number] = [t.length, t.length + parts.subject.length]
  t += `${parts.subject}\n`
  const content: Record<string, [number, number]> = { subject }
  if (parts.body !== undefined) {
    content.body = [t.length, t.length + parts.body.length]
    t += `${parts.body}\n`
  }
  if (parts.payload !== undefined) {
    t += '[Payload: '
    content.payload = [t.length, t.length + parts.payload.length]
    t += `${parts.payload}]\n`
  }
  return {
    blocks: text(t),
    from: from({
      kind: 'agent',
      senders: [],
      orchestration: {
        message: 'mail-notice',
        messages: [{ messageId: 'msg_1', runId: 'r', from: 'x', content }]
      }
    })
  }
}

describe('botMailText', () => {
  it('shows the answer alone, and none of Orca’s notes to the bot (live message)', () => {
    expect(botMailText(text(live.text), from(live.from))).toBe('4')
  })

  it('shows what another bot asked: its subject, then its body', () => {
    const q = envelope({
      subject: 'Build the set list',
      payload: '{"botRequest":{"from":"Chief"}}'
    })
    expect(botMailText(q.blocks, q.from)).toBe('Build the set list')
    const h = envelope({
      subject: 'Build the set list',
      body: 'First dance is at 8.',
      payload: '{"botRequest":{"from":"Chief"}}'
    })
    expect(botMailText(h.blocks, h.from)).toBe('Build the set list\n\nFirst dance is at 8.')
    const twice = envelope({ subject: 'Sky?', body: 'Sky?', payload: '{"botRequest":{}}' })
    expect(botMailText(twice.blocks, twice.from)).toBe('Sky?')
  })

  it('shows nothing for mail that is neither a bot’s request nor a bot’s answer', () => {
    const note = envelope({ subject: 'Re: x', body: 'Its chat is waiting for its owner.' })
    expect(botMailText(note.blocks, note.from)).toBe('')
    const other = envelope({ subject: 'x', body: 'y', payload: '{"somethingElse":1}' })
    expect(botMailText(other.blocks, other.from)).toBe('')
    const broken = envelope({ subject: 'x', body: 'y', payload: '{"botAnswer":' })
    expect(botMailText(broken.blocks, broken.from)).toBe('')
  })

  it('shows nothing when the envelope can’t be read', () => {
    const q = envelope({ subject: 'Hi', payload: '{"botRequest":{}}' })
    expect(botMailText([], q.from)).toBe('')
    expect(botMailText(q.blocks, undefined)).toBe('')
    expect(botMailText(text('short'), q.from)).toBe('')
  })
})
