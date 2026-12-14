import { describe, expect, it } from 'vitest'
import { handoverMessage, readHandover, takeHandover } from './finish-on-claude'

const me = (id: string, text: string) => ({ kind: 'from-me' as const, id, text })
const bot = (id: string, text: string) => ({ kind: 'from-bot' as const, id, text })
const base = { botName: 'Gig Bot', fromBrain: 'DeepSeek · free', lastTurnByChi: true }
const ASK_FIRST =
  'Some of this may already be done. Before you redo anything, ask me what’s still needed.'

describe('handoverMessage', () => {
  it('is null when there is no talk at all', () => {
    expect(handoverMessage({ ...base, items: [{ kind: 'working' }] })).toBeNull()
  })

  it('recaps the talk before Chi’s last message, then repeats it', () => {
    const text = handoverMessage({
      ...base,
      items: [
        me('1', 'List my May gigs'),
        bot('2', 'You have three.'),
        me('3', 'Now draft the timeline'),
        { kind: 'stuck' }
      ]
    })
    expect(text).toBe(
      'I’m moving this over from DeepSeek, which ran out for today. Here’s where we were:\n\n' +
        'Me: List my May gigs\n' +
        'Gig Bot: You have three.\n\n' +
        'Please carry on with: Now draft the timeline'
    )
  })

  it('keeps only the last few items and shortens long ones', () => {
    const items = [
      ...Array.from({ length: 10 }, (_, i) => bot(`b${i}`, `reply ${i}`)),
      bot('long', 'x'.repeat(50)),
      me('last', 'go')
    ]
    const text = handoverMessage({ ...base, items, maxItems: 2, maxChars: 10 }) ?? ''
    expect(text).not.toContain('reply 8')
    expect(text).toContain('Gig Bot: reply 9')
    expect(text).toContain(`Gig Bot: ${'x'.repeat(10)}…`)
  })

  it('still opens with the handover line when the last message is the only one', () => {
    expect(handoverMessage({ ...base, items: [me('1', 'Hello')] })).toBe(
      'I’m moving this over from DeepSeek, which ran out for today.\n\nPlease carry on with: Hello'
    )
  })

  it('includes what the bot said after Chi’s last message and asks before redoing', () => {
    const text = handoverMessage({
      ...base,
      items: [me('1', 'Draft the timeline'), bot('2', 'Done the first half.')]
    })
    expect(text).toBe(
      `I’m moving this over from DeepSeek, which ran out for today. Here’s where we were:\n\nMe: Draft the timeline\nGig Bot: Done the first half.\n\n${ASK_FIRST}`
    )
    expect(text).not.toContain('Please carry on with')
  })

  it('never asks Claude to carry on with an old message when a routine started the last turn', () => {
    const text = handoverMessage({
      ...base,
      lastTurnByChi: false,
      items: [me('1', 'Check my inbox'), bot('2', 'Nothing new.')]
    })
    expect(text).not.toContain('Please carry on with')
    expect(text).toContain('Me: Check my inbox')
    expect(text?.endsWith(ASK_FIRST)).toBe(true)
  })

  it('asks first even when the routine’s turn left no words, and when Chi never typed anything', () => {
    expect(
      handoverMessage({ ...base, lastTurnByChi: false, items: [me('1', 'Old request')] })
    ).toBe(
      `I’m moving this over from DeepSeek, which ran out for today. Here’s where we were:\n\nMe: Old request\n\n${ASK_FIRST}`
    )
    expect(
      handoverMessage({ ...base, lastTurnByChi: false, items: [bot('1', 'Ran the check.')] })
    ).toBe(
      `I’m moving this over from DeepSeek, which ran out for today. Here’s where we were:\n\nGig Bot: Ran the check.\n\n${ASK_FIRST}`
    )
  })
})

describe('readHandover', () => {
  it('reads back every message handoverMessage writes, with the brain’s short name', () => {
    const shapes = [
      [me('1', 'Hello')],
      [me('1', 'a'), bot('2', 'b'), me('3', 'c')],
      [me('1', 'a'), bot('2', 'b')]
    ]
    for (const items of shapes) {
      for (const lastTurnByChi of [true, false]) {
        const text = handoverMessage({ ...base, items, lastTurnByChi }) ?? ''
        expect(readHandover(text)).toEqual({ fromBrain: 'DeepSeek' })
      }
    }
  })

  it('is null for ordinary messages', () => {
    expect(readHandover('Hello')).toBeNull()
    expect(readHandover('I’m moving this over to the new folder')).toBeNull()
    expect(readHandover('')).toBeNull()
  })
})

describe('takeHandover', () => {
  it('sends only in a different (new) chat', () => {
    expect(takeHandover(undefined, 's2')).toBeNull()
    expect(takeHandover({ fromSession: 's1', text: 'go' }, 's1')).toBeNull()
    expect(takeHandover({ fromSession: 's1', text: 'go' }, 's2')).toBe('go')
  })
})
