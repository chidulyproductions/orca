import { describe, expect, it } from 'vitest'
import {
  arrivedSince,
  arrivedWhileOpen,
  canUndoMade,
  makeBotMode,
  type MakeBotMode,
  type OfferStateKind
} from './make-bot-mode'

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
      expect(
        makeBotMode(
          { askedByChi, arrivedWhileOpen, caughtUp: true, firstInTurn: true, dismissed: false },
          state
        )
      ).toBe(mode)
    }
  )

  it('an open offer Chi said No thanks to is never made and its card stays hidden', () => {
    for (const askedByChi of [true, false]) {
      for (const arrivedWhileOpen of [true, false]) {
        expect(
          makeBotMode(
            { askedByChi, arrivedWhileOpen, caughtUp: true, firstInTurn: true, dismissed: true },
            'open'
          )
        ).toBe('dismissed')
      }
    }
  })

  it('makes a bot only in the one combination', () => {
    const makes = cases.filter(
      ([a, w, s]) =>
        makeBotMode(
          {
            askedByChi: a,
            arrivedWhileOpen: w,
            caughtUp: true,
            firstInTurn: true,
            dismissed: false
          },
          s
        ) === 'make-now'
    )
    expect(makes).toEqual([[true, true, 'open', 'make-now']])
  })

  it('makes at most one bot per message Chi sends: a later offer in the same turn asks', () => {
    expect(
      makeBotMode(
        {
          askedByChi: true,
          arrivedWhileOpen: true,
          caughtUp: true,
          firstInTurn: false,
          dismissed: false
        },
        'open'
      )
    ).toBe('ask')
  })

  it('asks while the chat is out of touch with the bot’s computer', () => {
    expect(
      makeBotMode(
        {
          askedByChi: true,
          arrivedWhileOpen: true,
          caughtUp: false,
          firstInTurn: true,
          dismissed: false
        },
        'open'
      )
    ).toBe('ask')
  })
})

describe('canUndoMade', () => {
  it('offers Undo only on a made line that arrived while this chat was open', () => {
    expect(canUndoMade({ mode: 'made', arrivedWhileOpen: true })).toBe(true)
  })

  it('never offers Undo on an old made line (reopened later, or after switching bots)', () => {
    expect(canUndoMade({ mode: 'made', arrivedWhileOpen: false })).toBe(false)
  })

  it('never offers Undo when nothing was made', () => {
    for (const mode of ['make-now', 'ask', 'dismissed', 'removed', 'name-taken'] as const) {
      expect(canUndoMade({ mode, arrivedWhileOpen: true })).toBe(false)
    }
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

  it('fails safe: when none of the loaded rows can be found, nothing counts as arrived', () => {
    expect(arrivedSince(items('x', 'y', 'z'), new Set(['a', 'b']))).toEqual(new Set())
  })
})

describe('arrivedWhileOpen', () => {
  const opened = 1_000
  const fresh = { rowArrived: true, offeredAt: opened + 5, openedAt: opened, sentHere: true }

  it('is true for an offer made after this chat opened, in a turn Chi sent from it', () => {
    expect(arrivedWhileOpen(fresh)).toBe(true)
  })

  it('a brand-new empty chat (Chief of Staff’s first conversation) still counts', () => {
    // Empty history latched, Chi asks here, the offer lands after opening.
    const rowArrived = arrivedSince(['me1', 'offer1'], new Set()).has('offer1')
    expect(arrivedWhileOpen({ ...fresh, rowArrived })).toBe(true)
  })

  it('history that shows up one step after ready never counts as arrived', () => {
    // The latch caught an empty list; the old history (with an old, open offer) lands a render later.
    const rowArrived = arrivedSince(['me0', 'old-offer'], new Set()).has('old-offer')
    expect(rowArrived).toBe(true)
    expect(
      arrivedWhileOpen({
        rowArrived,
        offeredAt: opened - 60_000,
        openedAt: opened,
        sentHere: false
      })
    ).toBe(false)
    // Even after Chi sends something new here, the old offer stays old.
    expect(
      arrivedWhileOpen({ rowArrived, offeredAt: opened - 60_000, openedAt: opened, sentHere: true })
    ).toBe(false)
  })

  it('an offer made before this chat opened is old', () => {
    expect(arrivedWhileOpen({ ...fresh, offeredAt: opened - 1 })).toBe(false)
  })

  it('without a message Chi sent from this chat, nothing is made (a reload mid-turn asks)', () => {
    expect(arrivedWhileOpen({ ...fresh, sentHere: false })).toBe(false)
  })

  it('a row that was in the loaded history is old', () => {
    expect(arrivedWhileOpen({ ...fresh, rowArrived: false })).toBe(false)
  })
})
