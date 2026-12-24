import { expect, it } from 'vitest'
import type { ProviderRateLimits } from './orca'
import { planUsage } from './plan-usage'

const now = new Date(2026, 11, 23, 23, 40).getTime()
const MINUTE = 60_000
const window = (usedPercent: number, resetsAt: number | null) => ({
  usedPercent,
  resetsAt,
  windowMinutes: 300,
  resetDescription: null
})
const reading = (over: Partial<ProviderRateLimits>): ProviderRateLimits => ({
  provider: 'claude',
  session: window(21.9, now + 140 * MINUTE),
  weekly: window(42, now + 440 * MINUTE),
  updatedAt: now - 5 * MINUTE,
  error: null,
  status: 'ok',
  ...over
})

it('names each limit, how much is used and when it starts over', () => {
  expect(planUsage(reading({ fableWeekly: window(28, null) }), now)).toEqual({
    limits: [
      { name: '5 hours', used: 21, startsOver: now + 140 * MINUTE },
      { name: 'Week', used: 42, startsOver: now + 440 * MINUTE },
      { name: 'Week, Fable only', used: 28, startsOver: null }
    ],
    asOf: now - 5 * MINUTE,
    old: false
  })
})

it('drops a limit that has started over since the reading, instead of showing its old number', () => {
  const usage = planUsage(reading({ session: window(97, now - MINUTE) }), now)
  expect(usage?.limits.map((l) => l.name)).toEqual(['Week'])
})

it('keeps the last numbers when a newer check failed, with the time they are from', () => {
  const usage = planUsage(reading({ status: 'error', error: 'offline' }), now)
  expect(usage?.limits).toHaveLength(2)
  expect(usage?.asOf).toBe(now - 5 * MINUTE)
})

it('has nothing to show without numbers', () => {
  expect(planUsage(null, now)).toBeNull()
  expect(planUsage(reading({ session: null, weekly: null }), now)).toBeNull()
  expect(planUsage(reading({ session: window(Number.NaN, null), weekly: null }), now)).toBeNull()
})

it('keeps a number between 0 and 100', () => {
  const usage = planUsage(reading({ session: window(-3, null), weekly: window(131, null) }), now)
  expect(usage?.limits.map((l) => l.used)).toEqual([0, 100])
})

it('drops a number whose limit must have ended, when no start-over time was given', () => {
  const session = window(0, null)
  expect(
    planUsage(reading({ session, weekly: null, updatedAt: now - 299 * MINUTE }), now)
  ).not.toBeNull()
  expect(
    planUsage(reading({ session, weekly: null, updatedAt: now - 300 * MINUTE }), now)
  ).toBeNull()
})

it('says when the numbers are old: a check that failed, or none for over an hour', () => {
  expect(planUsage(reading({ status: 'error' }), now)?.old).toBe(true)
  expect(planUsage(reading({ updatedAt: now - 61 * MINUTE }), now)?.old).toBe(true)
})

it('shows no time it can’t read, and nothing without a time of reading', () => {
  expect(planUsage(reading({ session: window(5, 9e15) }), now)?.limits[0]?.startsOver).toBeNull()
  expect(planUsage(reading({ updatedAt: Number.NaN }), now)).toBeNull()
})
