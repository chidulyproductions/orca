import { useSyncExternalStore } from 'react'
import { SIMPLE_CHAT_WINDOW, SIMPLE_MAIN_WINDOW } from '../../../shared/simple/chat-window'

/** The windows that hold one bot's chat, by the bot's key. The engine opens them empty
 *  (main/window/simple-chat-window.ts) and OwnWindows.tsx draws into them from here. */
export type OwnWindows = ReadonlyMap<string, Window>

let open: OwnWindows = new Map()
const listeners = new Set<() => void>()

function publish(next: Map<string, Window>): void {
  open = next
  for (const listener of listeners) {
    listener()
  }
}

function without(key: string): Map<string, Window> {
  const next = new Map(open)
  next.delete(key)
  return next
}

const ask = (name: string): Window | null => window.open('about:blank', name)

/** From a press in a chat's own window: a page may not bring another window forward by itself. */
export function showMainWindow(): void {
  ask(SIMPLE_MAIN_WINDOW)
}

/** Opens the bot's chat in its own window, or brings the one it has to the front. False when the
 *  engine wouldn't open one. */
export function openOwnWindow(key: string): boolean {
  const has = open.get(key)
  if (has && !has.closed) {
    has.focus()
    return true
  }
  const made = ask(SIMPLE_CHAT_WINDOW + key)
  if (!made) {
    return false
  }
  // Closed by its red button: the chat goes back to the main window.
  made.addEventListener('pagehide', () => {
    if (open.get(key) === made) {
      publish(without(key))
    }
  })
  publish(new Map(open).set(key, made))
  return true
}

/** What stands in its title bar. */
export function nameWindow(which: Window, title: string): void {
  which.document.title = title
}

/** The chat goes back to the main window. */
export function closeOwnWindow(key: string): void {
  const has = open.get(key)
  if (has) {
    publish(without(key))
    // After React has taken its drawing out of it.
    setTimeout(() => has.close(), 0)
  }
}

export function closeOwnWindows(): void {
  for (const key of open.keys()) {
    closeOwnWindow(key)
  }
}

// A reload of the main window would leave them behind with nothing drawing in them.
window.addEventListener('pagehide', () => {
  for (const each of open.values()) {
    each.close()
  }
})

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useOwnWindows(): OwnWindows {
  return useSyncExternalStore(subscribe, () => open)
}
