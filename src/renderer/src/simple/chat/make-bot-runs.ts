import { reportSimpleError } from '../report-error'

// Kept outside any component so a chat that remounts (Chi switches bots and back) still knows a
// make is running, and an automatic make never fires twice for one offer in this window.
type Run = 'making' | 'failed'
let runs: ReadonlyMap<string, Run> = new Map()
const listeners = new Set<() => void>()
const autoClaimed = new Set<string>()
// The colour each running make is giving its bot: a second make started before the first bot
// shows in the list must not pick the same one.
const giving = new Map<string, string>()

function setRun(key: string, run: Run | null): void {
  const next = new Map(runs)
  if (run) {
    next.set(key, run)
  } else {
    next.delete(key)
  }
  // Replaced, never mutated, for useSyncExternalStore and the React Compiler.
  runs = next
  for (const l of listeners) {
    l()
  }
}

export function subscribeMakeBotRuns(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function readMakeBotRun(key: string): Run | undefined {
  return runs.get(key)
}

/** True the first time only: the automatic make for this offer may start. */
export function claimAutoMake(key: string): boolean {
  if (autoClaimed.has(key)) {
    return false
  }
  autoClaimed.add(key)
  return true
}

/** Whether this window made the offer's bot with no press. */
export function wasAutoMade(key: string): boolean {
  return autoClaimed.has(key)
}

/** Colours being given to bots that are still being made. */
export function coloursBeingMade(): string[] {
  return [...giving.values()]
}

/** Runs `make` with the colour `pickColour` chooses (read now, counting other makes in flight)
 *  unless one for this offer is already running; a failure is shown and kept. */
export function runMakeBot(
  key: string,
  what: string,
  pickColour: (inFlight: readonly string[]) => string,
  make: (colour: string) => Promise<unknown>
): void {
  if (runs.get(key) === 'making') {
    return
  }
  const colour = pickColour(coloursBeingMade())
  giving.set(key, colour)
  setRun(key, 'making')
  make(colour)
    .then(() => setRun(key, null))
    .catch((error: unknown) => {
      setRun(key, 'failed')
      reportSimpleError(what)(error)
    })
    .finally(() => giving.delete(key))
}
