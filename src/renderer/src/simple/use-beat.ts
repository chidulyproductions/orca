import { useEffect, useState } from 'react'

const BEAT_MS = 1700

/** Now and then, one short movement for a face that is otherwise still: a blink, sometimes a glance. */
export function useBeat(on: boolean): 'blink' | 'glance' | undefined {
  // Odd counts are beats, even counts the rests between them.
  const [count, setCount] = useState(0)
  const moving = count % 2 === 1
  useEffect(() => {
    if (!on) {
      return
    }
    const rest = 4000 + Math.random() * 5000
    const timer = setTimeout(() => setCount((n) => n + 1), moving ? BEAT_MS : rest)
    return () => clearTimeout(timer)
  }, [on, count, moving])
  if (!on || !moving) {
    return undefined
  }
  return count % 6 === 5 ? 'glance' : 'blink'
}
