import { changeRoutine } from './turn-by-chi'
import { useSyncExternalStore } from 'react'

/** Why a message came back: it never left, or Orca couldn't tell whether it arrived. */
export type Unsent = 'returned' | 'unconfirmed'
export const UNSENT: Record<Unsent, string> = {
  returned: 'Not sent. Press Enter to try again.',
  unconfirmed:
    'This may not have arrived. If it doesn’t show in the chat above, press Enter to send it again.'
}
export type Draft = { text: string; unsent: Unsent | null }

const EMPTY: Draft = { text: '', unsent: null }

const SAVED = 'simple-shell:draft:v1:'
// The browser's store is small and shared with the settings: a pasted book stays in memory only.
const MOST = 100_000

function readSaved(): [string, Draft][] {
  try {
    return Object.keys(localStorage)
      .filter((name) => name.startsWith(SAVED))
      .flatMap((name) => {
        const draft = parseDraft(localStorage.getItem(name) ?? '')
        return draft ? [[name.slice(SAVED.length), draft]] : []
      })
  } catch {
    return []
  }
}

function parseDraft(raw: string): Draft | null {
  try {
    const saved: unknown = JSON.parse(raw)
    if (typeof saved !== 'object' || saved === null || !('text' in saved)) {
      return null
    }
    const why = 'unsent' in saved ? saved.unsent : null
    return typeof saved.text === 'string' && saved.text
      ? { text: saved.text, unsent: why === 'returned' || why === 'unconfirmed' ? why : null }
      : null
  } catch {
    return null
  }
}

/** Kept for after a restart. Words that can't be saved are still in the box, so that is no error. */
function save(key: string, draft: Draft): void {
  try {
    localStorage.removeItem(SAVED + key)
    if (draft.text && draft.text.length <= MOST) {
      localStorage.setItem(SAVED + key, JSON.stringify(draft))
    }
  } catch (error) {
    console.warn('[simple] unsent words not saved', error)
  }
}

// Outside the chat view: a message can come back up to 30 s later, when Chi is in another chat.
const drafts = new Map<string, Draft>(readSaved())
// How much of a box is messages that came back, so the next one lands after them.
const returnedLength = new Map<string, number>()
const listeners = new Set<() => void>()

function publish(key: string, draft: Draft): void {
  if (draft.text) {
    drafts.set(key, draft)
  } else {
    drafts.delete(key)
    returnedLength.delete(key)
  }
  save(key, draft)
  for (const listener of listeners) {
    listener()
  }
}

export const draftOf = (key: string): Draft => drafts.get(key) ?? EMPTY

export function setDraft(key: string, text: string): void {
  // Typing after what came back leaves it in place; editing it makes it Chi's own words.
  if (!text.startsWith(draftOf(key).text.slice(0, returnedLength.get(key) ?? 0))) {
    returnedLength.delete(key)
  }
  publish(key, { text, unsent: text ? draftOf(key).unsent : null })
}

/** Starts a change to a routine below what he had begun to write, never in its place. */
export function draftRoutineChange(key: string, routine: string): void {
  const begun = draftOf(key).text.trimEnd()
  const start = changeRoutine(routine)
  setDraft(key, begun ? `${begun}\n\n${start}` : start)
}

/** Puts an undelivered message back in the bot's box, ahead of anything typed since. */
export function giveBack(key: string, text: string, why: Unsent): void {
  const now = draftOf(key)
  const cut = returnedLength.get(key) ?? 0
  const before = [now.text.slice(0, cut), text].filter(Boolean).join('\n\n')
  const typed = now.text.slice(cut).replace(/^\n+/, '')
  returnedLength.set(key, before.length)
  publish(key, {
    text: [before, typed].filter(Boolean).join('\n\n'),
    unsent: now.unsent === 'unconfirmed' ? 'unconfirmed' : why
  })
}

export function subscribeDrafts(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useDraft(key: string): Draft {
  return useSyncExternalStore(subscribeDrafts, () => draftOf(key))
}

export function forgetDraftsForTests(): void {
  drafts.clear()
  returnedLength.clear()
}
