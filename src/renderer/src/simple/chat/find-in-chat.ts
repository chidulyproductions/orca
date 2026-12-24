import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import './find-in-chat.css'
import {
  nativeChatFindGeometry,
  nativeChatFindScrollDelta,
  useNativeChatFind,
  type NativeChatFind
} from '../orca'
import type { SimpleChatItem } from './simplify-chat'

/** `query`: words to look for at once; null opens the bar as it was. */
export type FindRequest = { query: string | null }

const DRAWN_WITHIN_MS = 2000

const says = (item: SimpleChatItem, words: string): boolean =>
  'text' in item && item.text.toLowerCase().includes(words.toLowerCase())

type Boxes = {
  rootRef: RefObject<HTMLDivElement | null>
  boxRef: RefObject<HTMLElement | null>
  composerRef: RefObject<HTMLTextAreaElement | null>
}

/** Orca's find bar over the messages this window draws. */
export function useFindBar({
  rootRef,
  boxRef,
  composerRef,
  leaveEnd
}: Boxes & {
  /** Called before the view moves to a match: the chat stops following its newest message. */
  leaveEnd: () => void
}): NativeChatFind {
  const leave = useRef(leaveEnd)
  useEffect(() => {
    leave.current = leaveEnd
  })
  const reveal = useCallback(
    (match: Range, bar: DOMRectReadOnly | null) => {
      const box = boxRef.current
      if (!box) {
        return
      }
      const geometry = nativeChatFindGeometry(box)
      geometry.scrollIntoBoxes(match)
      if (!geometry.inView(match, bar)) {
        const view = box.getBoundingClientRect()
        leave.current()
        box.scrollTop += nativeChatFindScrollDelta(match.getBoundingClientRect(), view, bar)
      }
    },
    [boxRef]
  )
  // Orca reads these two through refs.
  const list = useRef({ revealFindMatch: reveal })
  const composer = useRef({
    focus: () => {
      composerRef.current?.focus()
      return composerRef.current !== null
    }
  })
  return useNativeChatFind(true, rootRef, composer, list)
}

/** Opens the bar for a request, once its words are on the page or nothing more is coming: the bar
 *  goes to what it finds as it opens. */
export function useFindRequest(
  { open, setQuery }: Pick<NativeChatFind, 'open' | 'setQuery'>,
  {
    boxRef,
    request,
    onAnswered,
    items,
    settled
  }: {
    boxRef: Boxes['boxRef']
    request: FindRequest | null
    /** The bar is open for it: the request is over. */
    onAnswered: () => void
    items: readonly SimpleChatItem[]
    /** No older messages are on their way. */
    settled: boolean
  }
): void {
  const words = request?.query ?? null
  const ready = useMemo(
    () =>
      request !== null && (words === null || settled || items.some((item) => says(item, words))),
    [request, words, settled, items]
  )
  useEffect(() => {
    if (!ready) {
      return undefined
    }
    if (words === null) {
      onAnswered()
      open?.()
      return undefined
    }
    // Long messages are drawn a moment after they arrive, and the bar only goes to a match that is
    // drawn when it opens.
    const giveUpAt = Date.now() + DRAWN_WITHIN_MS
    let frame = 0
    const look = (): void => {
      const box = boxRef.current
      const drawn = box?.textContent?.toLowerCase().includes(words.toLowerCase()) !== false
      if (!drawn && Date.now() < giveUpAt) {
        frame = requestAnimationFrame(look)
        return
      }
      onAnswered()
      if (box) {
        // From the end, so the bar goes to the newest match: the one the list showed. A chat just
        // opened still stands at its top here.
        box.scrollTop = box.scrollHeight
      }
      // Orca's bar stays where the reader is when it opens with words already in it, and goes to a
      // match only for words that come after.
      setQuery('')
      open?.()
      requestAnimationFrame(() => setQuery(words))
    }
    look()
    return () => cancelAnimationFrame(frame)
  }, [ready, words, setQuery, open, boxRef, onAnswered])
}
