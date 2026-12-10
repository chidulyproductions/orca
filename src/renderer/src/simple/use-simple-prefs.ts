import { useCallback, useEffect, useRef, useState } from 'react'
import { PREFS_KEY, parseSimplePrefs, toggleAdvanced, type SimplePrefs } from './simple-prefs'

export const TOGGLE_ADVANCED_EVENT = 'simple-shell:toggle-advanced'

export function useSimplePrefs(): [SimplePrefs, (update: (p: SimplePrefs) => SimplePrefs) => void] {
  const [prefs, setPrefs] = useState(() => parseSimplePrefs(localStorage.getItem(PREFS_KEY)))
  const loaded = useRef(prefs)
  const update = useCallback((fn: (p: SimplePrefs) => SimplePrefs) => setPrefs(fn), [])
  // Save after React commits, not inside the updater (React may run updaters twice).
  useEffect(() => {
    if (prefs !== loaded.current) {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
    }
  }, [prefs])
  useEffect(() => {
    const onToggle = (): void => update(toggleAdvanced)
    window.addEventListener(TOGGLE_ADVANCED_EVENT, onToggle)
    return () => window.removeEventListener(TOGGLE_ADVANCED_EVENT, onToggle)
  }, [update])
  return [prefs, update]
}
