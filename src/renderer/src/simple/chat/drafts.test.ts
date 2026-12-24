import { beforeEach, describe, expect, it } from 'vitest'
import {
  draftOf,
  forgetDraftsForTests,
  giveBack,
  setDraft,
  subscribeDrafts,
  draftRoutineChange
} from './drafts'

const KEY = 'runtime:e1\u0000bot'

describe('drafts', () => {
  beforeEach(forgetDraftsForTests)

  it('gives an unsent message back to an empty box, with the reason', () => {
    giveBack(KEY, 'Are you there?', 'returned')
    expect(draftOf(KEY)).toEqual({ text: 'Are you there?', unsent: 'returned' })
  })
  it('never overwrites what Chi has typed since', () => {
    setDraft(KEY, 'next thought')
    giveBack(KEY, 'Are you there?', 'returned')
    expect(draftOf(KEY).text).toBe('Are you there?\n\nnext thought')
  })
  it('keeps two messages that came back in the order they were sent', () => {
    giveBack(KEY, 'one', 'returned')
    giveBack(KEY, 'two', 'returned')
    expect(draftOf(KEY).text).toBe('one\n\ntwo')
  })
  it('keeps the two in order when Chi has typed since the first', () => {
    giveBack(KEY, 'one', 'returned')
    setDraft(KEY, 'one\n\nthree')
    giveBack(KEY, 'two', 'returned')
    expect(draftOf(KEY).text).toBe('one\n\ntwo\n\nthree')
  })
  it('says "may have arrived" if any of them may have', () => {
    giveBack(KEY, 'one', 'unconfirmed')
    giveBack(KEY, 'two', 'returned')
    expect(draftOf(KEY).unsent).toBe('unconfirmed')
  })
  it('keeps each bot’s box apart, and drops the reason once the box is emptied', () => {
    giveBack(KEY, 'one', 'returned')
    expect(draftOf('other').text).toBe('')
    setDraft(KEY, 'one!')
    expect(draftOf(KEY).unsent).toBe('returned')
    setDraft(KEY, '')
    expect(draftOf(KEY).unsent).toBeNull()
  })
  it('tells an open chat, and reads the same object until something changes', () => {
    let calls = 0
    const stop = subscribeDrafts(() => (calls += 1))
    giveBack(KEY, 'one', 'returned')
    expect(calls).toBe(1)
    expect(draftOf(KEY)).toBe(draftOf(KEY))
    expect(draftOf('none')).toBe(draftOf('none'))
    stop()
    setDraft(KEY, 'x')
    expect(calls).toBe(1)
  })
})

it('starts a change to a routine below what he had begun to write', () => {
  setDraft('begun', 'Call Ana \n')
  draftRoutineChange('begun', 'Van')
  expect(draftOf('begun').text).toBe('Call Ana\n\nChange the routine “Van”: ')
  draftRoutineChange('empty', 'Van')
  expect(draftOf('empty').text).toBe('Change the routine “Van”: ')
})
