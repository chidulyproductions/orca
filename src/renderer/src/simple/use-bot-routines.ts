import { useEffect, useMemo, useRef, useState } from 'react'
import {
  botRefKey,
  getAutomationTargetFromHostId,
  listAutomationsForTarget,
  onBotsChanged,
  updateAutomationForTarget,
  useBots,
  type Automation,
  type Bot
} from './orca'
import {
  routineCards,
  withNewBotBaseline,
  withRoutineBaseline,
  type RoutineCardData
} from './chat/routine-cards'
import { updateSimplePrefs, useSimplePrefsState } from './simple-prefs-store'

const MIN_GAP_MS = 2000

/** The bot's routines. Re-read when Orca says this host's routines changed, but at most once every
 *  2 s: the list can change several times a second while bots work. The bot list alone isn't
 *  enough: a new routine leaves the Bot records equal, so `useBots()` keeps its identity. */
export function useBotRoutines(bot: Bot): readonly Automation[] | null {
  const bots = useBots()
  const [routines, setRoutines] = useState<readonly Automation[] | null>(null)
  const lastRead = useRef(0)
  const [changes, setChanges] = useState(0)
  useEffect(
    () => onBotsChanged(() => setChanges((n) => n + 1), bot.hostId, { kinds: ['automations'] }),
    [bot.hostId]
  )
  useEffect(() => {
    let live = true
    const wait = Math.max(0, lastRead.current + MIN_GAP_MS - Date.now())
    const timer = setTimeout(() => {
      lastRead.current = Date.now()
      listAutomationsForTarget(getAutomationTargetFromHostId(bot.hostId))
        .then((all) => {
          if (live) {
            setRoutines(all.filter((a) => a.bot?.botId === bot.id))
          }
        })
        // A background read: a failure only means no new cards this time. No pop-up, or a flaky
        // host would spam Chi every 2 s.
        .catch((error: unknown) => console.error('[simple] read routines failed', error))
    }, wait)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [bot.hostId, bot.id, bots, changes])
  return routines
}

/** Call when this window has just made `bot`: it had no routines before, so whatever it sets up
 *  from now on, even before Chi first opens it, gets a card. */
export function startRoutineBaseline(bot: Bot): void {
  const key = botRefKey(bot)
  updateSimplePrefs((p) => withNewBotBaseline(p, key))
}

/** Cards for routines that are new or changed since the window first saw this bot. */
export function useRoutineCards(bot: Bot): {
  cards: RoutineCardData[]
  routines: readonly Automation[]
} {
  const routines = useBotRoutines(bot)
  const prefs = useSimplePrefsState()
  const key = botRefKey(bot)
  const baselined = prefs.routineBaselines.includes(key)
  useEffect(() => {
    if (routines && !baselined) {
      updateSimplePrefs((p) => withRoutineBaseline(p, key, routines))
    }
  }, [routines, baselined, key])
  const cards = useMemo(
    () =>
      routines && baselined
        ? routineCards({ routines, botId: bot.id, seen: prefs.seenRoutines })
        : [],
    [routines, baselined, bot.id, prefs.seenRoutines]
  )
  return { cards, routines: routines ?? [] }
}

/** Really pauses the routine in Orca and returns it paused; the caller dismisses the card. */
export async function turnOffRoutine(
  bot: Bot,
  routines: readonly Automation[],
  routineId: string
): Promise<Automation> {
  const automation = routines.find((a) => a.id === routineId)
  if (!automation) {
    throw new Error(`routine ${routineId} is no longer listed`)
  }
  return updateAutomationForTarget(
    automation,
    { enabled: false },
    getAutomationTargetFromHostId(bot.hostId)
  )
}
