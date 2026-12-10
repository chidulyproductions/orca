import { displayColor } from './rainbow'
import type { SimplePrefs } from './simple-prefs'

export type RosterInput = {
  key: string
  name: string
  avatarColor?: string | null
  sidebarOrder?: number
  createdAt: number
}
export type RosterBot = { key: string; name: string; color: string }

export function arrangeRoster(
  bots: readonly RosterInput[],
  prefs: SimplePrefs
): { pinned: RosterBot[]; main: RosterBot[]; hidden: RosterBot[] } {
  const ordered = [...bots].sort(
    (x, y) =>
      (x.sidebarOrder ?? Number.MAX_SAFE_INTEGER) - (y.sidebarOrder ?? Number.MAX_SAFE_INTEGER) ||
      x.createdAt - y.createdAt
  )
  // Colour by overall position so a bot keeps its colour when pinned or hidden.
  const byKey = new Map(
    ordered.map((b, i) => [
      b.key,
      { key: b.key, name: b.name, color: displayColor(b.avatarColor, i) }
    ])
  )
  const pinned = prefs.pinned.flatMap((k) => byKey.get(k) ?? [])
  const hidden = ordered.filter((b) => prefs.hidden.includes(b.key)).map((b) => byKey.get(b.key)!)
  const main = ordered
    .filter((b) => !prefs.pinned.includes(b.key) && !prefs.hidden.includes(b.key))
    .map((b) => byKey.get(b.key)!)
  return { pinned, main, hidden }
}
