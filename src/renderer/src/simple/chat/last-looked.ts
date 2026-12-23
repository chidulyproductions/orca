import { useEffect, useState } from 'react'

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
    const leave = (): void =>
      localStorage.setItem(KEY, JSON.stringify({ ...read(), [botKey]: Date.now() }))
    // Quitting or reloading doesn't unmount the chat.
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [botKey])
  return leftAt
}
