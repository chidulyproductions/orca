import type { Roster, RosterBot, RosterInput } from './roster'

export function filterRoster(roster: Roster, query: string): Roster {
  const q = query.trim().toLowerCase()
  if (!q) {
    return roster
  }
  const keep = (bots: RosterBot[]) => bots.filter((b) => b.name.toLowerCase().includes(q))
  return { pinned: keep(roster.pinned), main: keep(roster.main), hidden: keep(roster.hidden) }
}

/** Bots whose stored colour isn't the one shown: saving it once keeps colours from shifting
 *  when another bot is deleted or the order changes. */
export function coloursToSave(
  inputs: readonly RosterInput[],
  shown: readonly RosterBot[]
): { key: string; color: string }[] {
  const stored = new Map(inputs.map((b) => [b.key, b.avatarColor ?? null]))
  return shown.flatMap((b) =>
    stored.get(b.key) === b.color ? [] : [{ key: b.key, color: b.color }]
  )
}

export function nextBotName(base: string, names: readonly string[]): string {
  const taken = new Set(names.map((n) => n.trim().toLowerCase()))
  if (!taken.has(base.toLowerCase())) {
    return base
  }
  let n = 2
  while (taken.has(`${base} ${n}`.toLowerCase())) {
    n += 1
  }
  return `${base} ${n}`
}
