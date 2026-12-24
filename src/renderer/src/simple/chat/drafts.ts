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

// Outside the chat view: a message can come back up to 30 s later, when Chi is in another chat.
const drafts = new Map<string, Draft>()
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
