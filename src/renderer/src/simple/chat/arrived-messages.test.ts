import { describe, expect, it } from 'vitest'
import { agentJournalSubmissionKey } from '../orca'
import { arrivedMessages } from './arrived-messages'

const row = (id: string) => ({ id: agentJournalSubmissionKey(id) })

describe('arrivedMessages', () => {
  it('leaves out a message nobody can say arrived, so the chat never claims it did', () => {
    const rows = [row('a'), row('lost')]
    const pending = [{ clientMessageId: 'lost', phase: 'unconfirmed' as const }]
    expect(arrivedMessages(rows, pending)).toEqual([row('a')])
  })
  it('keeps one still on its way, and the list itself when there is nothing to drop', () => {
    const rows = [row('a'), row('b')]
    expect(arrivedMessages(rows, [{ clientMessageId: 'b', phase: 'sending' }])).toBe(rows)
    expect(arrivedMessages(rows, [])).toBe(rows)
  })
})
