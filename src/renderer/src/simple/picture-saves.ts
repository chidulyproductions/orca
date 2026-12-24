import { useSyncExternalStore } from 'react'
import { BotAvatarIntakeFailure } from './orca'
import { reportSimpleError } from './report-error'

const REFUSED = {
  too_big: 'That picture is over 10 MB. Pick a smaller one.',
  too_small: 'That picture is too small. Pick one at least 128 pixels wide and high.',
  type: 'That can’t be used as a picture. Pick a PNG or JPEG.'
}

export type PictureSave = { busy: boolean; problem: string | null }
const NONE: PictureSave = { busy: false, problem: null }

// Outside the card, which can be closed while a picture is saved: a second one sent meanwhile could
// arrive before the first and be overwritten by it.
const saves = new Map<string, PictureSave>()
const listeners = new Set<() => void>()

const saveOf = (key: string): PictureSave => saves.get(key) ?? NONE

function publish(key: string, save: PictureSave): void {
  saves.set(key, save)
  for (const listener of listeners) {
    listener()
  }
}

/** Runs one change of this bot's picture; another asked for meanwhile is not taken. */
export async function savePicture(key: string, work: () => Promise<unknown>): Promise<void> {
  if (saveOf(key).busy) {
    return
  }
  publish(key, { busy: true, problem: null })
  let problem: string | null = null
  try {
    await work()
  } catch (error) {
    if (error instanceof BotAvatarIntakeFailure) {
      problem = REFUSED[error.error]
    } else {
      reportSimpleError('change the picture')(error)
    }
  }
  publish(key, { busy: false, problem })
}

export function usePictureSave(key: string): PictureSave {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => saveOf(key)
  )
}
