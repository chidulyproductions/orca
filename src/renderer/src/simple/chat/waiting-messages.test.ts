import { describe, expect, it } from 'vitest'
import { waitingMessages } from './waiting-messages'

const card = (id: string, hold: 'turn' | 'sending' | 'queue-paused' | 'paused' | 'returned') => ({
  messageId: id,
  text: id,
  hold
})

describe('waitingMessages', () => {
  it('tells a message that will go by itself from one that won’t', () => {
    expect(waitingMessages([card('a', 'turn'), card('b', 'sending')]).map((w) => w.held)).toEqual([
      false,
      false
    ])
    expect(
      waitingMessages([card('a', 'queue-paused'), card('b', 'paused'), card('c', 'returned')]).map(
        (w) => w.held
      )
    ).toEqual([true, true, true])
  })
  it('leaves out another bot’s mail and a routine’s run: Chi didn’t write them', () => {
    const mail = { ...card('m', 'turn'), itemOwner: { botId: 'b', name: 'Other' } }
    const run = { ...card('r', 'turn'), displayText: 'Monday bills' }
    expect(waitingMessages([mail, run])).toEqual([])
  })
})
