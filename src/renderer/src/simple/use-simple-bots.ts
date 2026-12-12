import { useMemo } from 'react'
import { botRefKey, useBots } from './orca'
import type { RosterInput } from './roster'

/** Orca's own bot store (pushed updates, no polling), shaped for the roster. */
export function useSimpleBots(): RosterInput[] {
  const bots = useBots()
  return useMemo(
    () =>
      bots.map((bot) => ({
        key: botRefKey(bot),
        name: bot.name,
        avatarColor: bot.avatarColor ?? null,
        sidebarOrder: bot.sidebarOrder,
        createdAt: bot.createdAt
      })),
    [bots]
  )
}
