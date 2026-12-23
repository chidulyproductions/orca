import { useSyncExternalStore } from 'react'
import {
  PREFS_KEY,
  applyPrefsUpdate,
  parseSimplePrefs,
  toggleAdvanced,
  type SimplePrefs
} from './simple-prefs'

export const TOGGLE_ADVANCED_EVENT = 'simple-shell:toggle-advanced'

// One store for the whole window, so Orca's status bar and shortcuts can read Advanced too.
// The snapshot is replaced (never mutated) on every change, as useSyncExternalStore and the
// React Compiler both need.
let prefs: SimplePrefs = parseSimplePrefs(localStorage.getItem(PREFS_KEY))
const listeners = new Set<() => void>()

function publish(next: SimplePrefs): void {
  if (JSON.stringify(next) === JSON.stringify(prefs)) {
    return
  }
  prefs = next
  for (const l of listeners) {
    l()
  }
}

export function updateSimplePrefs(fn: (p: SimplePrefs) => SimplePrefs): void {
  // Start from what is saved now: another window may have changed it since we loaded.
  const next = applyPrefsUpdate(localStorage.getItem(PREFS_KEY), fn)
  localStorage.setItem(PREFS_KEY, JSON.stringify(next))
  publish(next)
}

/** The settings as they are this moment, for code that runs after a wait. */
export const readSimplePrefs = (): SimplePrefs => prefs

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

window.addEventListener(TOGGLE_ADVANCED_EVENT, () => updateSimplePrefs(toggleAdvanced))
// "storage" fires only in the app's other windows, never the one that wrote.
window.addEventListener('storage', (e) => {
  if (e.key === PREFS_KEY || e.key === null) {
    publish(parseSimplePrefs(localStorage.getItem(PREFS_KEY)))
  }
})

export function useSimplePrefsState(): SimplePrefs {
  return useSyncExternalStore(
    subscribe,
    () => prefs,
    () => prefs
  )
}

export function useSimpleWindowShown(): boolean {
  return !useSimplePrefsState().advanced
}
