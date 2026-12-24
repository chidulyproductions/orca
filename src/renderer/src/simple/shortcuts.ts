import { useEffect, useRef } from 'react'
import { readSimplePrefs } from './simple-prefs-store'

export type Shortcut = { does: 'search' | 'new' | 'find' } | { does: 'open'; index: number }

type Keys = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>

/** ⌘K searches, ⌘F finds in the open chat, ⌘N makes a bot, ⌘1 to ⌘9 open the first nine in the list, top to bottom. */
export function readShortcut(e: Keys): Shortcut | null {
  if (!e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) {
    return null
  }
  const key = e.key.toLowerCase()
  if (key === 'k' || key === 'n') {
    return { does: key === 'k' ? 'search' : 'new' }
  }
  if (key === 'f') {
    return { does: 'find' }
  }
  return /^[1-9]$/.test(key) ? { does: 'open', index: Number(key) - 1 } : null
}

// Longer than the wait before a held key first repeats, at the Mac's usual settings.
const HELD_MS = 700
const TAKEN_EVENT = 'simple-shell:shortcut'

/** For Orca's own handlers of these keys. Its main process takes ⌘K, ⌘N and ⌘1 to ⌘9 before any
 *  window sees them and sends a command instead, which would act on the hidden Advanced window.
 *  True when the simple window is shown and has taken it. */
export function takenBySimpleWindow(shortcut: Shortcut): boolean {
  if (readSimplePrefs().advanced) {
    return false
  }
  window.dispatchEvent(new CustomEvent(TAKEN_EVENT, { detail: shortcut }))
  return true
}

const isShortcut = (value: unknown): value is Shortcut =>
  typeof value === 'object' && value !== null && 'does' in value

const dialogOpen = (): boolean =>
  document.querySelector('[role="dialog"], [role="alertdialog"]') !== null

/** Runs `run` for each shortcut while the window is shown, whatever has the keyboard; not while a
 *  dialog is open, which would be left behind. */
export function useShortcuts(run: (shortcut: Shortcut) => void): void {
  const latest = useRef(run)
  useEffect(() => {
    latest.current = run
  }, [run])
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const shortcut = e.repeat ? null : readShortcut(e)
      if (shortcut === null || dialogOpen()) {
        return
      }
      e.preventDefault()
      e.stopPropagation()
      latest.current(shortcut)
    }
    let lastTaken = 0
    const onTaken = (e: Event): void => {
      const shortcut: unknown = e instanceof CustomEvent ? e.detail : null
      if (!isShortcut(shortcut)) {
        return
      }
      // Orca sends a command for every repeat of a held ⌘N, without saying it is one: a row of new
      // bots. Commands that come this close together are one press.
      const held = Date.now() - lastTaken < HELD_MS
      lastTaken = Date.now()
      if (!dialogOpen() && !(held && shortcut.does === 'new')) {
        latest.current(shortcut)
      }
    }
    // A key Orca's settings give to nothing still gets here as a key.
    window.addEventListener('keydown', onKey, true)
    window.addEventListener(TAKEN_EVENT, onTaken)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener(TAKEN_EVENT, onTaken)
    }
  }, [])
}
