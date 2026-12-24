const HOUR_MS = 60 * 60 * 1000

export const dayOf = (at: number): number => new Date(at).setHours(0, 0, 0, 0)

/** "Today 2:14 PM", "Yesterday …", "Monday …" within a week, else the date (with its year when it
 *  isn't this one). */
export function timeLabel(at: number, now: number): string {
  const time = new Date(at).toLocaleTimeString([], { timeStyle: 'short' })
  // Rounded: a day is 23 or 25 hours long when the clocks change.
  const days = Math.round((dayOf(now) - dayOf(at)) / (24 * HOUR_MS))
  if (days === 0 || days === 1) {
    return `${days === 0 ? 'Today' : 'Yesterday'} ${time}`
  }
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear()
  const day =
    days > 1 && days < 7
      ? new Date(at).toLocaleDateString([], { weekday: 'long' })
      : new Date(at).toLocaleDateString([], {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          ...(sameYear ? {} : { year: 'numeric' })
        })
  return `${day} ${time}`
}

/** Whether something said at `at` starts afresh after `before`: a new day, or an hour's silence. */
export const startsAfresh = (before: number, at: number): boolean =>
  dayOf(at) !== dayOf(before) || at - before >= HOUR_MS

/** An item's own time: its id is its message's, or starts with it (`<message>:<part>`). */
function timeOf(id: string, times: ReadonlyMap<string, number>): number | null {
  for (let key = id; key !== ''; key = key.slice(0, Math.max(0, key.lastIndexOf(':')))) {
    const at = times.get(key)
    if (at !== undefined) {
      return at
    }
  }
  return null
}

const cameBetween = (at: number, { from, to }: { from: number | null; to: number }): boolean =>
  from !== null && at > from && at <= to

type Item = { kind: string; id?: string; until?: number }
type Message = { id: string; timestamp: number | null }

/** What stands above which rows: a time where the talk starts, on a new day and after an hour's
 *  silence; and the first thing that came after Chi last looked. Both by the row's id. `newest`: the
 *  last time of all. */
export function chatMarks(
  items: readonly Item[],
  messages: readonly Message[],
  /** Chi's last look at this chat, and when he opened it now: what came since is seen as it comes. */
  away: { from: number | null; to: number }
): { times: ReadonlyMap<string, number>; newFrom: string | null; newest: number } {
  const sent = new Map(messages.flatMap((m) => (m.timestamp === null ? [] : [[m.id, m.timestamp]])))
  const times = new Map<string, number>()
  let last: number | null = null
  let newFrom: string | null = null
  for (const { id, kind, until } of items) {
    const at = id === undefined ? null : timeOf(id, sent)
    if (id === undefined || at === null) {
      continue
    }
    if (last === null || startsAfresh(last, at)) {
      times.set(id, at)
    }
    last = Math.max(at, until ?? at, last ?? at)
    // What he typed himself is not news to him.
    if (newFrom === null && cameBetween(at, away) && kind !== 'from-me') {
      newFrom = id
    }
  }
  return { times, newFrom, newest: last ?? 0 }
}
