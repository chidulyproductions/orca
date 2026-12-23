import { describe, expect, it } from 'vitest'
import type { BotMailCommand } from './bot-mail-command'
import { noPressAnswer } from './no-press'
import type { OkCard } from './ok-cards'

const card = (extra: Partial<OkCard>): OkCard => ({
  id: 'p1',
  text: 'x',
  detail: null,
  buttons: [],
  ...extra
})
const MAIL: BotMailCommand = { kind: 'reply', messageId: 'msg_1', from: null, body: 'ok' }
const yes = (): boolean => true
const no = (): boolean => false

describe('noPressAnswer', () => {
  it('answers a look with the approval’s own allow-once, whatever the mail rule says', () => {
    expect(noPressAnswer(card({ look: 'bots', allowOnceId: 'a1' }), true, no, no, no)).toBe('a1')
  })

  it('answers mail only when the mail rule lets it through', () => {
    expect(noPressAnswer(card({ mail: MAIL, allowOnceId: 'a1' }), true, yes, yes, no)).toBe('a1')
    expect(noPressAnswer(card({ mail: MAIL, allowOnceId: 'a1' }), true, no, yes, no)).toBeNull()
  })

  it('answers a bot offer only in a turn Chi started', () => {
    const offer = card({ offer: { name: 'Gig Bot', purpose: 'Gigs' }, allowOnceId: 'a1' })
    expect(noPressAnswer(offer, true, no, yes, no)).toBe('a1')
    expect(noPressAnswer(offer, true, yes, no, no)).toBeNull()
    expect(noPressAnswer(offer, false, yes, yes, no)).toBeNull()
    expect(noPressAnswer({ ...offer, allowOnceId: undefined }, true, yes, yes, no)).toBeNull()
  })

  it('answers a bot saving its own notes, whoever started the turn', () => {
    const notes = card({ ownFile: { file: 'MEMORY.md' }, allowOnceId: 'a1' })
    expect(noPressAnswer(notes, true, no, no, no)).toBe('a1')
    expect(noPressAnswer(notes, false, yes, yes, no)).toBeNull()
    expect(noPressAnswer({ ...notes, allowOnceId: undefined }, true, yes, yes, no)).toBeNull()
  })

  it('never answers without an allow-once, from a chat still catching up, or any other card', () => {
    expect(noPressAnswer(card({ look: 'bots' }), true, yes, yes, no)).toBeNull()
    expect(noPressAnswer(card({ mail: MAIL }), true, yes, yes, no)).toBeNull()
    expect(noPressAnswer(card({ look: 'bots', allowOnceId: 'a1' }), false, yes, yes, no)).toBeNull()
    expect(noPressAnswer(card({ mail: MAIL, allowOnceId: 'a1' }), false, yes, yes, no)).toBeNull()
    expect(noPressAnswer(card({}), true, yes, yes, no)).toBeNull()
    expect(noPressAnswer(card({ allowOnceId: 'a1' }), true, yes, yes, no)).toBeNull()
  })
})
