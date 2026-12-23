import { expect, it } from 'vitest'
import { inListOrder, routineWhen, type ListedRoutine } from './routine-words'

const at = new Date(2026, 11, 28, 9).getTime()
const routine = (extra: Partial<ListedRoutine> = {}): ListedRoutine => ({
  id: 'r',
  name: 'Backup',
  prompt: 'p',
  rrule: 'FREQ=WEEKLY',
  enabled: true,
  dtstart: 0,
  nextRunAt: at,
  ...extra
})
const say = (): string => 'Mondays 9:00'

it('says when a routine runs, and next', () => {
  // The start Orca gives a routine that has no schedule.
  const events = { on: [{}], dtstart: Date.UTC(9999, 0, 1) }
  expect(routineWhen(routine(), say)).toMatch(/^Mondays 9:00 · next .*28.*9:00/)
  // A paused one has no next run.
  expect(routineWhen(routine({ enabled: false }), say)).toBe('Off · Mondays 9:00')
  expect(routineWhen(routine({ on: [{}] }), say)).toMatch(/next .*, and when something happens$/)
  expect(routineWhen(routine(events), say)).toBe('When something happens')
  const once = { ...events, on: [], once: { by: at } }
  expect(routineWhen(routine(once), say)).toMatch(/^Once · Mon.*28.*9:00/)
  expect(routineWhen(routine({ ...once, on: [{}] }), say)).toMatch(
    /^Once · when something happens, or at the latest Mon/
  )
  expect(routineWhen(routine({ ...events, once: {} }), say)).toBe('Once · when something happens')
})

it('lists the soonest on top, on or off', () => {
  const list = [
    routine({ id: 'late' }),
    routine({ id: 'off', enabled: false, nextRunAt: at - 500 }),
    routine({ id: 'reminder', once: { by: at - 1000 }, nextRunAt: at + 9e9 })
  ]
  expect(inListOrder(list).map((r) => r.id)).toEqual(['reminder', 'off', 'late'])
})
