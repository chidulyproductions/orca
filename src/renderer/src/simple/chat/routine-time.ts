import {
  LOCAL_EXECUTION_HOST_ID,
  WAIT_MAX_DEADLINE_MS,
  buildAutomationRrule,
  describeAutomationSchedule,
  hasAutomationSchedule,
  type Automation
} from '../orca'

export const EVERY = ['hourly', 'daily', 'weekdays', 'weekly'] as const
export type Every = (typeof EVERY)[number]
/** When a routine runs, as the two or three boxes on its row hold it. `time` is "09:00"; `moment` is
 *  "2026-12-28T09:00", both on this Mac's clock. */
export type RoutineTime =
  | { every: Every; time: string; day: number }
  | { every: 'once'; moment: string }

type Timed = Pick<
  Automation,
  'rrule' | 'dtstart' | 'once' | 'on' | 'timezone' | 'timezoneExplicit' | 'runContext'
>

const two = (n: number): string => String(n).padStart(2, '0')

/** The same hour at another minute; an emptied time box had none. */
export const atMinute = (time: string, minute: number): string =>
  `${time.slice(0, 3) || '00:'}${two(minute)}`

/** As a date box wants it, on this Mac's clock. */
export function momentOf(at: number): string {
  const d = new Date(at)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`
}

/** The routine's time for the boxes; null when they can't say it: a schedule of another shape, one
 *  set off by an event, or one that goes by another place's clock. */
export function routineTime(r: Timed, hostId: string): RoutineTime | null {
  if (r.on !== undefined && r.on.length > 0) {
    return null
  }
  if (r.once !== undefined) {
    return r.once.by === undefined ? null : { every: 'once', moment: momentOf(r.once.by) }
  }
  // On this Mac Orca reads the hours on the Mac's own clock, unless a zone was named. Another
  // computer may go by its own, which isn't known here.
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const onOurClock = r.timezoneExplicit ? r.timezone === zone : hostId === LOCAL_EXECUTION_HOST_ID
  if (!hasAutomationSchedule(r) || !onOurClock) {
    return null
  }
  const known = describeAutomationSchedule(r.rrule)
  if (known.kind === 'custom' || known.kind === 'invalid') {
    return null
  }
  const hour = known.kind === 'hourly' ? 0 : known.hour
  return {
    every: known.kind,
    time: `${two(hour)}:${two(known.minute)}`,
    day: known.kind === 'weekly' ? known.dayOfWeek : 1
  }
}

type TimeUpdates = Pick<Automation, 'once'> | Pick<Automation, 'rrule' | 'dtstart'>

/** What to save for the time in the boxes, or why it can't be, in words for Chi. */
export function timeUpdates(
  time: RoutineTime,
  routine: Pick<Automation, 'once' | 'createdAt'>,
  now: number
): TimeUpdates | string {
  if (time.every === 'once') {
    // Orca deletes a reminder once its run is over, whatever its time says by then.
    if ((routine.once?.by ?? 0) <= now) {
      return 'This one has just come due. Ask for a new reminder instead.'
    }
    const by = new Date(time.moment).getTime()
    if (!(by > now)) {
      return 'Pick a time still to come.'
    }
    return by > routine.createdAt + WAIT_MAX_DEADLINE_MS
      ? 'That is too far ahead for this reminder. Pick an earlier day.'
      : { once: { by } }
  }
  const [, hour, minute] = /^(\d\d):(\d\d)/.exec(time.time) ?? []
  if (hour === undefined || minute === undefined) {
    return 'Pick a time first.'
  }
  const rrule = buildAutomationRrule({
    preset: time.every,
    hour: Number(hour),
    minute: Number(minute),
    dayOfWeek: time.day
  })
  // From now on, as Orca's own editor saves it.
  return { rrule, dtstart: now }
}
