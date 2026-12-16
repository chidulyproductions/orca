import { useSyncExternalStore } from 'react'

export type Smile = { busy: boolean; smiling: boolean }
type Status = 'working' | 'attention' | 'idle' | null | undefined

/** One step of a bot's smile: work this window saw running, then end well. */
export function nextSmile(was: Smile, status: Status, outcome: string | undefined): Smile {
  if (status === 'working' || status === 'attention') {
    return { busy: true, smiling: false }
  }
  // No status is a connection gap, and no verdict may still be on its way: neither ends the work.
  if (status !== 'idle' || outcome === undefined || !was.busy) {
    return was
  }
  return { busy: false, smiling: outcome === 'success' }
}

// In memory only: a smile is news, and old news after a restart.
const smiles = new Map<string, Smile>()
const listeners = new Set<() => void>()

function put(key: string, next: Smile): void {
  const changed = smiles.get(key)?.smiling !== next.smiling
  smiles.set(key, next)
  if (changed) {
    for (const listener of listeners) {
      listener()
    }
  }
}

const smileOf = (key: string): Smile => smiles.get(key) ?? { busy: false, smiling: false }

export function noteStatus(key: string, status: Status, outcome: string | undefined): void {
  put(key, nextSmile(smileOf(key), status, outcome))
}

export function endSmile(key: string): void {
  put(key, { ...smileOf(key), smiling: false })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useSmiling(key: string): boolean {
  return useSyncExternalStore(subscribe, () => smiles.get(key)?.smiling === true)
}
