import { describe, expect, it } from 'vitest'
import { handoverMessage, takeHandover } from './finish-on-claude'

const me = (id: string, text: string) => ({ kind: 'from-me' as const, id, text })
const bot = (id: string, text: string) => ({ kind: 'from-bot' as const, id, text })
const base = { botName: 'Gig Bot', fromBrain: 'DeepSeek · free' }

describe('handoverMessage', () => {
  it('is null when Chi has said nothing', () => {
    expect(handoverMessage({ ...base, items: [bot('1', 'Hi!')] })).toBeNull()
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
      'I’m moving this over from DeepSeek · free, which ran out for today. Here’s where we were:\n\n' +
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

  it('needs no recap when the last message is the only one', () => {
    expect(handoverMessage({ ...base, items: [me('1', 'Hello')] })).toBe('Hello')
  })
})

describe('takeHandover', () => {
  it('sends only in a different (new) chat', () => {
    expect(takeHandover(undefined, 's2')).toBeNull()
    expect(takeHandover({ fromSession: 's1', text: 'go' }, 's1')).toBeNull()
    expect(takeHandover({ fromSession: 's1', text: 'go' }, 's2')).toBe('go')
  })
})
