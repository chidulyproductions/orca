import { describe, expect, it } from 'vitest'
import { arrivedSince, makeBotMode, type MakeBotMode, type OfferStateKind } from './make-bot-mode'

describe('makeBotMode', () => {
  // Every combination: the safety rule is that only an offer Chi asked for, still open, that
  // arrived while the chat was open, is made without a press.
  const cases: [boolean, boolean, OfferStateKind, MakeBotMode][] = [
    [true, true, 'open', 'make-now'],
    [true, false, 'open', 'ask'],
    [false, true, 'open', 'ask'],
    [false, false, 'open', 'ask'],
    [true, true, 'created', 'made'],
    [true, false, 'created', 'made'],
    [false, true, 'created', 'made'],
    [false, false, 'created', 'made'],
    [true, true, 'deleted', 'removed'],
    [true, false, 'deleted', 'removed'],
    [false, true, 'deleted', 'removed'],
    [false, false, 'deleted', 'removed'],
    [true, true, 'nameTaken', 'name-taken'],
    [true, false, 'nameTaken', 'name-taken'],
    [false, true, 'nameTaken', 'name-taken'],
    [false, false, 'nameTaken', 'name-taken']
  ]
  it.each(cases)(
    'askedByChi %s, arrived while open %s, offer %s → %s',
    (askedByChi, arrivedWhileOpen, state, mode) => {
      expect(makeBotMode({ askedByChi, arrivedWhileOpen, dismissed: false }, state)).toBe(mode)
    }
  )

  it('an open offer Chi said No thanks to is never made and its card stays hidden', () => {
    for (const askedByChi of [true, false]) {
      for (const arrivedWhileOpen of [true, false]) {
        expect(makeBotMode({ askedByChi, arrivedWhileOpen, dismissed: true }, 'open')).toBe(
          'dismissed'
        )
      }
    }
  })

  it('makes a bot only in the one combination', () => {
    const makes = cases.filter(
      ([a, w, s]) =>
        makeBotMode({ askedByChi: a, arrivedWhileOpen: w, dismissed: false }, s) === 'make-now'
    )
    expect(makes).toEqual([[true, true, 'open', 'make-now']])
  })
})

describe('arrivedSince', () => {
  const items = (...ids: string[]) => ids

  it('is empty until the history has loaded', () => {
    expect(arrivedSince(items('a', 'b'), null)).toEqual(new Set())
  })

  it('is everything when the history loaded empty', () => {
    expect(arrivedSince(items('a', 'b'), new Set())).toEqual(new Set(['a', 'b']))
  })

  it('is what came after the loaded history', () => {
    expect(arrivedSince(items('a', 'b', 'c', 'd'), new Set(['a', 'b']))).toEqual(
      new Set(['c', 'd'])
    )
  })

  it('never counts older history paged in above what was loaded', () => {
    expect(arrivedSince(items('old1', 'old2', 'a', 'b', 'c'), new Set(['a', 'b']))).toEqual(
      new Set(['c'])
    )
  })

  it('skips rows with no id (working / stuck)', () => {
    expect(arrivedSince(['a', undefined, 'c'], new Set(['a']))).toEqual(new Set(['c']))
  })
})
