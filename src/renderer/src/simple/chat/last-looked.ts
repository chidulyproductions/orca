import { useEffect, useState } from 'react'
import { keep } from '../keep'
import { dayOf } from './time-marks'

const KEY = 'simple-shell:left-at:v1'

function read(): Record<string, number> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return typeof saved === 'object' && saved !== null
      ? Object.fromEntries(
          Object.entries(saved).filter((e): e is [string, number] => typeof e[1] === 'number')
        )
      : {}
  } catch {
    return {}
  }
}

/** When Chi last had this chat open, as it was on opening it now; null the first time. Kept across
 *  restarts, apart from the settings: it changes with every look. */
export function useLastLooked(botKey: string): number | null {
  const [leftAt] = useState(() => read()[botKey] ?? null)
  useEffect(() => {
    const leave = (): void => keep(KEY, JSON.stringify({ ...read(), [botKey]: Date.now() }))
    // Quitting or reloading doesn't unmount the chat.
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [botKey])
  return leftAt
}

/** When today began, also in a chat left open past midnight. */
export function useToday(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    // Looked at now and then: one long wait would stand still while the Mac sleeps.
    const timer = setTimeout(() => setNow(Date.now()), 60_000)
    return () => clearTimeout(timer)
  }, [now])
  return dayOf(now)
}
