import { useEffect, useRef } from 'react'
import { updateBot, type Bot } from './orca'
import { reportSimpleError } from './report-error'
import { coloursToSave } from './roster-tools'
import type { RosterBot, RosterInput } from './roster'

/** Saves each bot's shown rainbow colour once, so deleting or moving a bot never recolours others. */
export function useSaveShownColours(
  inputs: readonly RosterInput[],
  shown: readonly RosterBot[],
  refOf: (key: string) => Bot | null
): void {
  // Keys already tried: a failing save must not loop. It is retried after the next app start.
  const tried = useRef(new Set<string>())
  useEffect(() => {
    for (const { key, color } of coloursToSave(inputs, shown)) {
      const ref = refOf(key)
      if (!ref || tried.current.has(key)) {
        continue
      }
      tried.current.add(key)
      void updateBot(ref, { avatarColor: color }).catch(reportSimpleError("save a bot's colour"))
    }
  }, [inputs, shown, refOf])
}
