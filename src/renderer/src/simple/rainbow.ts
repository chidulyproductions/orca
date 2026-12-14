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

/** Each bot's rainbow colour. A bot's own rainbow colour is kept; a bot with none (made in
 *  Advanced, by the CLI or by another bot) gets the next unused one, oldest bot first, counting
 *  the colours already given out. Never by list position, which would make new bots all red. */
export function rainbowColours(
  bots: readonly { key: string; avatarColor?: string | null; createdAt: number }[]
): Map<string, string> {
  const own = (b: { avatarColor?: string | null }): string | null => {
    const c = b.avatarColor?.toLowerCase()
    return c && isRainbow(c) ? c : null
  }
  const colours = new Map<string, string>()
  const used: string[] = []
  for (const b of bots) {
    const c = own(b)
    if (c) {
      colours.set(b.key, c)
      used.push(c)
    }
  }
  const colourless = bots
    .filter((b) => own(b) === null)
    .sort((a, b) => a.createdAt - b.createdAt || a.key.localeCompare(b.key))
  for (const b of colourless) {
    const c = nextRainbowColor(used)
    colours.set(b.key, c)
    used.push(c)
  }
  return colours
}
