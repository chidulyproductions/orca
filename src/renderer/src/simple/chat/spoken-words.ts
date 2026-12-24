import { flushSync } from 'react-dom'
import { dictationSeparators } from '../orca'
import { draftOf, setDraft } from './drafts'

/** Puts spoken words in a bot's box, where its caret stands. `box` is the one they were spoken
 *  into: once Chi has opened another chat it is gone, and they go at the end of what was typed. */
export function landSpoken(key: string, spoken: string, box: HTMLTextAreaElement | null): void {
  const { text } = draftOf(key)
  const shown = box?.isConnected && box.value === text ? box : null
  // After what is selected, never over it: he may be marking words while he talks.
  const at = shown?.selectionEnd ?? text.length
  const before = text.slice(0, at)
  const after = text.slice(at)
  const { leading, trailing } = dictationSeparators(before, spoken, after)
  const upTo = before + leading + spoken
  // Drawn at once: the next words can come right behind, and read the caret again.
  flushSync(() => setDraft(key, upTo + trailing + after))
  shown?.setSelectionRange(upTo.length, upTo.length)
}
