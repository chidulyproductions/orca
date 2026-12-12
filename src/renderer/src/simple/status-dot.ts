export type BotDot = 'none' | 'blue' | 'orange' | 'red'

/** Design §2: none = resting, blue = working, orange = needs you, red = stuck. Worst wins. */
export function botDot(s: {
  status: 'working' | 'attention' | 'idle' | null | undefined
  stuck: boolean
  needsYou: number | null
}): BotDot {
  if (s.stuck) {
    return 'red'
  }
  if (s.status === 'attention' || (s.needsYou ?? 0) > 0) {
    return 'orange'
  }
  return s.status === 'working' ? 'blue' : 'none'
}
