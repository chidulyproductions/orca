import { describe, expect, it } from 'vitest'
import {
  routineCardId,
  routineCards,
  withNewBotBaseline,
  withRoutineBaseline
} from './routine-cards'

const describe_ = (rrule: string) => `every ${rrule}`
const r = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: `Routine ${id}`,
  rrule: 'MONDAY',
  enabled: true,
  bot: { botId: 'b1' },
  ...extra
})

describe('routineCardId', () => {
  it('starts with the routine id and is stable', () => {
    expect(routineCardId(r('a'))).toMatch(/^a@[0-9a-f]+$/)
    expect(routineCardId(r('a'))).toBe(routineCardId(r('a')))
  })

  it('ignores anything outside the hash, such as updatedAt, so Orca’s run stamps never bring a card back', () => {
    expect(routineCardId(r('a', { updatedAt: 1 }))).toBe(routineCardId(r('a', { updatedAt: 999 })))
  })

  it('changes when the routine is renamed, rescheduled, retriggered or paused', () => {
    const was = routineCardId(r('a'))
    expect(routineCardId(r('a', { name: 'New name' }))).not.toBe(was)
    expect(routineCardId(r('a', { rrule: 'TUESDAY' }))).not.toBe(was)
    expect(routineCardId(r('a', { on: [{}] }))).not.toBe(was)
    expect(routineCardId(r('a', { enabled: false }))).not.toBe(was)
  })
})

describe('routineCards', () => {
  it('cards only this bot’s routines that are not yet seen', () => {
    const cards = routineCards({
      routines: [r('a'), r('b', { bot: { botId: 'other' } }), r('c'), r('d', { bot: undefined })],
      botId: 'b1',
      seen: [routineCardId(r('c'))],
      describe: describe_
    })
    expect(cards).toEqual([
      {
        id: routineCardId(r('a')),
        routineId: 'a',
        name: 'Routine a',
        text: 'New routine (on): every MONDAY · Routine a'
      }
    ])
  })

  it('shows a renamed routine again', () => {
    const cards = routineCards({
      routines: [r('a', { name: 'Renamed' })],
      botId: 'b1',
      seen: [routineCardId(r('a'))],
      describe: describe_
    })
    expect(cards.map((c) => c.routineId)).toEqual(['a'])
  })

  it('gives a paused routine no card, so it never claims to be "(on)"', () => {
    const cards = routineCards({
      routines: [r('b', { enabled: false })],
      botId: 'b1',
      seen: [routineCardId(r('b'))],
      describe: describe_
    })
    expect(cards).toEqual([])
  })

  it('after Turn off, the paused routine and its old card id leave no card', () => {
    const cards = routineCards({
      routines: [r('b', { enabled: false })],
      botId: 'b1',
      seen: [routineCardId(r('b')), routineCardId(r('b', { enabled: false }))],
      describe: describe_
    })
    expect(cards).toEqual([])
  })

  it('shows a routine again when it is switched back on as something new', () => {
    const cards = routineCards({
      routines: [r('b', { name: 'Renamed while paused' })],
      botId: 'b1',
      seen: [routineCardId(r('b')), routineCardId(r('b', { enabled: false }))],
      describe: describe_
    })
    expect(cards.map((c) => c.routineId)).toEqual(['b'])
  })

  it('does not show a routine again when only updatedAt moved', () => {
    const cards = routineCards({
      routines: [r('a', { updatedAt: 500 })],
      botId: 'b1',
      seen: [routineCardId(r('a', { updatedAt: 1 }))],
      describe: describe_
    })
    expect(cards).toEqual([])
  })

  it('words event routines without a schedule', () => {
    const cards = routineCards({
      routines: [r('e', { on: [{}] })],
      botId: 'b1',
      seen: [],
      describe: describe_
    })
    expect(cards.map((c) => c.text)).toEqual([
      'New routine (on): when something happens · Routine e'
    ])
  })

  it('skips one-off waits, which delete themselves and are not routines', () => {
    const cards = routineCards({
      routines: [r('o', { once: { by: 5 } })],
      botId: 'b1',
      seen: [],
      describe: describe_
    })
    expect(cards).toEqual([])
  })
})

describe('withRoutineBaseline', () => {
  const noBaselines: string[] = []
  const prefs = { seenRoutines: ['x@1'], routineBaselines: noBaselines }

  it('on the first look, marks the bot’s current routines seen', () => {
    const next = withRoutineBaseline(prefs, 'local\u0000b1', [r('a'), r('b', { enabled: false })])
    expect(next.routineBaselines).toEqual(['local\u0000b1'])
    expect(next.seenRoutines).toEqual([
      'x@1',
      routineCardId(r('a')),
      routineCardId(r('b', { enabled: false })),
      routineCardId(r('b'))
    ])
  })

  it('a routine paused before the first look can be switched on later without a card', () => {
    const next = withRoutineBaseline(prefs, 'k', [r('b', { enabled: false })])
    const cards = routineCards({
      routines: [r('b')],
      botId: 'b1',
      seen: next.seenRoutines,
      describe: describe_
    })
    expect(cards).toEqual([])
  })

  it('after that, changes nothing (same object, so no prefs write)', () => {
    const once = withRoutineBaseline(prefs, 'k', [r('a')])
    expect(withRoutineBaseline(once, 'k', [r('a'), r('c')])).toBe(once)
  })

  it('never duplicates a seen id', () => {
    const id = routineCardId(r('a'))
    const next = withRoutineBaseline({ seenRoutines: [id], routineBaselines: [] }, 'k', [r('a')])
    expect(next.seenRoutines).toEqual([id])
  })

  it('leaves one-off waits out of the baseline, as they never get a card', () => {
    const next = withRoutineBaseline({ seenRoutines: [], routineBaselines: [] }, 'k', [
      r('o', { once: { by: 5 } })
    ])
    expect(next.seenRoutines).toEqual([])
    expect(next.routineBaselines).toEqual(['k'])
  })
})

describe('withNewBotBaseline', () => {
  it('a bot this window just made starts with an empty baseline, so its first routine gets a card', () => {
    const next = withNewBotBaseline({ seenRoutines: ['x@1'], routineBaselines: [] }, 'k')
    expect(next).toEqual({ seenRoutines: ['x@1'], routineBaselines: ['k'] })
    // The first look at the bot (routines already set up) must not swallow them.
    expect(withRoutineBaseline(next, 'k', [r('a')])).toBe(next)
    expect(
      routineCards({
        routines: [r('a')],
        botId: 'b1',
        seen: next.seenRoutines,
        describe: describe_
      })
    ).toHaveLength(1)
  })

  it('leaves a bot that already has a baseline alone', () => {
    const p = { seenRoutines: [], routineBaselines: ['k'] }
    expect(withNewBotBaseline(p, 'k')).toBe(p)
  })
})
