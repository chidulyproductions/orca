import { validResetAt, type ProviderRateLimits, type RateLimitWindow } from './orca'

export type PlanLimit = { name: string; used: number; startsOver: number | null }
export type PlanUsageShown = { limits: PlanLimit[]; asOf: number; old: boolean }

const MINUTE_MS = 60_000
/** Orca reads about every 15 minutes while the window is in use. */
export const OLD_AFTER_MS = 60 * MINUTE_MS

/** When a limit is over: its own time, or its full length after the reading when none was given. */
export const limitEnds = (window: RateLimitWindow, readAt: number): number =>
  validResetAt(window.resetsAt) ?? readAt + window.windowMinutes * MINUTE_MS

/** Chi's Claude plan as Orca last read it: each limit still running, when it was read, and whether
 *  that is too long ago to pass for now. */
export function planUsage(reading: ProviderRateLimits | null, now: number): PlanUsageShown | null {
  const asOf = validResetAt(reading?.updatedAt)
  if (!reading || asOf === null) {
    return null
  }
  const limits = [
    { name: '5 hours', window: reading.session },
    { name: 'Week', window: reading.weekly },
    { name: 'Week, Fable only', window: reading.fableWeekly }
  ].flatMap(({ name, window }) => {
    // A limit that has started over since is not known any more.
    if (!window || !Number.isFinite(window.usedPercent) || limitEnds(window, asOf) <= now) {
      return []
    }
    const used = Math.min(100, Math.max(0, Math.floor(window.usedPercent)))
    return [{ name, used, startsOver: validResetAt(window.resetsAt) }]
  })
  const old = reading.status === 'error' || now - asOf > OLD_AFTER_MS
  return limits.length > 0 ? { limits, asOf, old } : null
}
