import { expect, it } from 'vitest'
import { atMinute, routineTime, timeUpdates } from './routine-time'

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
const base = { dtstart: 1, timezone: zone, rrule: 'FREQ=WEEKLY;BYDAY=MO;BYHOUR=9;BYMINUTE=5' }

it('reads the times a bot sets, and writes the same ones back', () => {
  for (const [rrule, time] of [
    [base.rrule, { every: 'weekly', time: '09:05', day: 1 }],
    ['FREQ=DAILY;BYHOUR=18;BYMINUTE=30', { every: 'daily', time: '18:30', day: 1 }],
    [
      'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=7;BYMINUTE=0',
      { every: 'weekdays', time: '07:00', day: 1 }
    ],
    ['FREQ=HOURLY;BYMINUTE=15', { every: 'hourly', time: '00:15', day: 1 }]
  ] as const) {
    expect(routineTime({ ...base, rrule }, 'local')).toEqual(time)
    expect(timeUpdates(time, { createdAt: 0 }, 7)).toEqual({ rrule, dtstart: 7 })
  }
  expect(routineTime({ ...base, rrule: '30 18 * * 0' }, 'local')).toEqual({
    every: 'weekly',
    time: '18:30',
    day: 0
  })
})

it('moves a reminder, only to a time still to come', () => {
  const by = new Date(2026, 11, 28, 9, 5).getTime()
  const time = routineTime({ ...base, once: { by } }, 'local')
  expect(time).toEqual({ every: 'once', moment: '2026-12-28T09:05' })
  const made = { once: { by }, createdAt: by - 1000 }
  const to = (moment: string, now = by - 1): unknown =>
    timeUpdates({ every: 'once', moment }, made, now)
  expect(to('2026-12-29T09:05')).toEqual({ once: { by: new Date(2026, 11, 29, 9, 5).getTime() } })
  expect(to('2026-12-27T09:05')).toMatch(/still to come/)
  expect(to('')).toMatch(/still to come/)
  expect(to('2028-01-01T09:05')).toMatch(/too far/)
  // Its run may be on its way: Orca would drop it with its new time.
  expect(to('2026-12-29T09:05', by)).toMatch(/come due/)
})

it('leaves to the bot what the boxes can’t say', () => {
  const other = zone === 'Asia/Tokyo' ? 'Europe/Paris' : 'Asia/Tokyo'
  for (const [routine, host] of [
    [{ ...base, rrule: '0 9 1 * *' }, 'local'],
    [{ ...base, rrule: 'nonsense' }, 'local'],
    [{ ...base, once: {} }, 'local'],
    [{ ...base, timezone: other, timezoneExplicit: true }, 'local'],
    [{ ...base, timezone: other }, 'runtime:e1'],
    [base, 'runtime:e1']
  ] as const) {
    expect(routineTime(routine, host), JSON.stringify(routine)).toBeNull()
  }
  // This Mac's own routines go by its clock, wherever they were made.
  expect(routineTime({ ...base, timezone: other }, 'local')).not.toBeNull()
  expect(routineTime({ ...base, timezoneExplicit: true }, 'runtime:e1')).not.toBeNull()
  expect(timeUpdates({ every: 'daily', time: '', day: 1 }, { createdAt: 0 }, 0)).toMatch(/Pick/)
})

it('takes a minute after the time box was emptied', () => {
  expect(atMinute('', 5)).toBe('00:05')
  expect(atMinute('18:30', 5)).toBe('18:05')
})
