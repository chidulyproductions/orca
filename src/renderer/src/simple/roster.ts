import { sortBotsBySidebarOrder } from './orca'
import { RAINBOW, rainbowColours } from './rainbow'
import type { SimplePrefs } from './simple-prefs'

export type RosterInput = {
  key: string
  name: string
  avatarColor?: string | null
  sidebarOrder?: number
  createdAt: number
}
/** `section`: the id of the heading it stands under. */
export type RosterBot = { key: string; name: string; color: string; section?: string }
export type Roster = { pinned: RosterBot[]; main: RosterBot[]; hidden: RosterBot[] }

export function arrangeRoster(bots: readonly RosterInput[], prefs: SimplePrefs): Roster {
  // Orca's own sidebar order, so the simple list and Advanced agree.
  const ordered = sortBotsBySidebarOrder(bots)
  // Coloured over every bot, so a bot keeps its colour when pinned, hidden or moved.
  const colours = rainbowColours(bots)
  const byKey = new Map(
    ordered.map((b) => [
      b.key,
      { key: b.key, name: b.name, color: colours.get(b.key) ?? RAINBOW[0] }
    ])
  )
  const pinned = prefs.pinned.flatMap((k) => byKey.get(k) ?? [])
  const hidden = ordered.flatMap((b) =>
    prefs.hidden.includes(b.key) ? (byKey.get(b.key) ?? []) : []
  )
  const plain = ordered.flatMap((b) =>
    prefs.pinned.includes(b.key) || prefs.hidden.includes(b.key) ? [] : (byKey.get(b.key) ?? [])
  )
  // As on screen, top to bottom: those under no heading first.
  const under = (id: string | undefined): RosterBot[] =>
    plain.flatMap((bot) => {
      const section = prefs.sections.find((s) => s.bots.includes(bot.key))?.id
      return section === id ? [{ ...bot, ...(section ? { section } : {}) }] : []
    })
  const main = [undefined, ...prefs.sections.map((s) => s.id)].flatMap(under)
  return { pinned, main, hidden }
}
