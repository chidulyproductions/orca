export const RAINBOW = [
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#14b8a6',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899'
] as const

const RAINBOW_SET: ReadonlySet<string> = new Set(RAINBOW)
const isRainbow = (c: string): boolean => RAINBOW_SET.has(c)

/** The least-used rainbow colour, earliest in the rainbow on ties. */
export function nextRainbowColor(used: readonly (string | null | undefined)[]): string {
  const counts = new Map<string, number>(RAINBOW.map((c) => [c, 0]))
  for (const raw of used) {
    const c = raw?.toLowerCase()
    if (c && isRainbow(c)) {
      counts.set(c, (counts.get(c) ?? 0) + 1)
    }
  }
  const fewest = Math.min(...counts.values())
  return RAINBOW.find((c) => counts.get(c) === fewest) ?? RAINBOW[0]
}

/** Bots Orca coloured outside the rainbow still show as rainbow, by list position. */
export function displayColor(avatarColor: string | null | undefined, position: number): string {
  const c = avatarColor?.toLowerCase()
  return c && isRainbow(c) ? c : RAINBOW[position % RAINBOW.length]
}
