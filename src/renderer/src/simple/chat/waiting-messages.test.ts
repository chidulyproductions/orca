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

it('shows a message that is only a picture, and counts files without showing their paths', () => {
  const look = {
    ...card('p', 'turn'),
    text: '',
    images: [{ type: 'image-ref' as const, path: '/x/a.png' }]
  }
  const file = { ...card('f', 'turn'), text: 'Read this\n\n@"/x/set list.pdf"' }
  expect(waitingMessages([look, file]).map(({ text, files }) => ({ text, files }))).toEqual([
    { text: '', files: 1 },
    { text: 'Read this', files: 1 }
  ])
})
