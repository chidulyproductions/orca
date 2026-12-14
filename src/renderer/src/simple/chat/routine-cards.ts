import { formatAutomationSchedule } from '../orca'

export type RoutineFacts = {
  id: string
  name: string
  rrule: string
  enabled: boolean
  bot?: { botId: string }
  on?: readonly unknown[]
  once?: unknown
}

/** FNV-1a, 32-bit, as hex: short and stable across runs, which a card id saved in prefs needs. */
function fnv1a(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  }
  return (h >>> 0).toString(16)
}

/** The id changes when the routine is renamed, rescheduled, retriggered or paused: the things Chi
 *  would want to hear about. It must not use `updatedAt`: Orca stamps that on every run, so the
 *  card would come back each time the routine fired. */
export const routineCardId = (r: RoutineFacts): string =>
  `${r.id}@${fnv1a(JSON.stringify([r.name, r.rrule, r.on ?? null, r.enabled]))}`

// `once` automations are waits that delete themselves, not routines Chi would keep.
const isRoutine = (r: RoutineFacts): boolean => r.once === undefined

function when(r: RoutineFacts, describe: (rrule: string) => string): string {
  return r.on && r.on.length > 0 ? 'when something happens' : describe(r.rrule)
}

export type RoutineCardData = { id: string; routineId: string; name: string; text: string }

/** Design §3, as changed by the CEO review: "New routine (on): Mondays 8:00 · gig timeline check".
 *  The routine is already running when the card appears; the card says so. */
export function routineCards(input: {
  routines: readonly RoutineFacts[]
  botId: string
  seen: readonly string[]
  describe?: (rrule: string) => string
}): RoutineCardData[] {
  const describe = input.describe ?? formatAutomationSchedule
  const seen = new Set(input.seen)
  return input.routines.flatMap((r) =>
    isRoutine(r) && r.enabled && r.bot?.botId === input.botId && !seen.has(routineCardId(r))
      ? [
          {
            id: routineCardId(r),
            routineId: r.id,
            name: r.name,
            text: `New routine (on): ${when(r, describe)} · ${r.name}`
          }
        ]
      : []
  )
}

/** First look at a bot: its existing routines are old news, not new cards. Returns `p` itself once
 *  the bot has a baseline, so the caller writes prefs only once. One-off waits are left out, as
 *  they never get a card. */
export function withRoutineBaseline<
  P extends { seenRoutines: string[]; routineBaselines: string[] }
>(p: P, botKey: string, routines: readonly RoutineFacts[]): P {
  if (p.routineBaselines.includes(botKey)) {
    return p
  }
  // A paused routine gets no card, but switching it on later must not look like a new routine:
  // record its "on" id too.
  const idsOf = (r: RoutineFacts): string[] =>
    r.enabled ? [routineCardId(r)] : [routineCardId(r), routineCardId({ ...r, enabled: true })]
  return {
    ...p,
    routineBaselines: [...p.routineBaselines, botKey],
    seenRoutines: [...new Set([...p.seenRoutines, ...routines.filter(isRoutine).flatMap(idsOf)])]
  }
}

/** A bot this window just made: nothing it had before Chi saw it, so its baseline is empty and every
 *  routine it sets up from now on (even before Chi first opens it) gets a card. */
export function withNewBotBaseline<
  P extends { seenRoutines: string[]; routineBaselines: string[] }
>(p: P, botKey: string): P {
  return withRoutineBaseline(p, botKey, [])
}
