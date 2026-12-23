import { formatAutomationSchedule, hasAutomationSchedule } from '../orca'
import type { RoutineFacts } from './routine-cards'

export type ListedRoutine = RoutineFacts & {
  nextRunAt: number
  /** Orca marks a routine with no schedule here (`hasAutomationSchedule`). */
  dtstart: number
  prompt: string
}

const moment = (at: number): string =>
  new Date(at).toLocaleString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })

const onceAt = ({ once }: RoutineFacts): number | null => {
  const by: unknown =
    typeof once === 'object' && once !== null ? Reflect.get(once, 'by') : undefined
  return typeof by === 'number' ? by : null
}

/** When a routine runs, in one line: "Every Monday at 9:00 AM · next Mon, Dec 28, 9:00 AM". */
export function routineWhen(
  r: ListedRoutine,
  describe: (rrule: string) => string = formatAutomationSchedule
): string {
  const by = onceAt(r)
  const onEvent = r.on !== undefined && r.on.length > 0
  const event = 'when something happens'
  const when = (): string => {
    if (r.once !== undefined) {
      const parts = [onEvent ? event : null, by === null ? null : moment(by)].filter(Boolean)
      return `Once · ${parts.join(', or at the latest ')}`
    }
    if (!hasAutomationSchedule(r)) {
      return 'When something happens'
    }
    const next = r.enabled ? ` · next ${moment(r.nextRunAt)}` : ''
    return `${describe(r.rrule)}${next}${onEvent ? `, and ${event}` : ''}`
  }
  return r.enabled ? when() : `Off · ${when()}`
}

/** The soonest first. Off ones keep their place, or one would jump away as Chi switches it. */
export const inListOrder = <R extends ListedRoutine>(routines: readonly R[]): R[] =>
  routines.toSorted((a, b) => (onceAt(a) ?? a.nextRunAt) - (onceAt(b) ?? b.nextRunAt))
