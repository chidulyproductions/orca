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
    expect(noPressAnswer(card({ look: 'bots', allowOnceId: 'a1' }), true, no)).toBe('a1')
  })

  it('answers mail only when the mail rule lets it through', () => {
    expect(noPressAnswer(card({ mail: MAIL, allowOnceId: 'a1' }), true, yes)).toBe('a1')
    expect(noPressAnswer(card({ mail: MAIL, allowOnceId: 'a1' }), true, no)).toBeNull()
  })

  it('never answers without an allow-once, from a chat still catching up, or any other card', () => {
    expect(noPressAnswer(card({ look: 'bots' }), true, yes)).toBeNull()
    expect(noPressAnswer(card({ mail: MAIL }), true, yes)).toBeNull()
    expect(noPressAnswer(card({ look: 'bots', allowOnceId: 'a1' }), false, yes)).toBeNull()
    expect(noPressAnswer(card({ mail: MAIL, allowOnceId: 'a1' }), false, yes)).toBeNull()
    expect(noPressAnswer(card({}), true, yes)).toBeNull()
    expect(noPressAnswer(card({ allowOnceId: 'a1' }), true, yes)).toBeNull()
  })
})
