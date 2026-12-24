import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/** Orca's own paging of a chat: it opens with the newest part only. */
export type Paging = {
  hasOlder: boolean
  loadingOlder: boolean
  /** Changes when Orca starts its paging over, as it does while a chat is still opening. */
  olderHistoryGeneration: number
  loadOlder: () => Promise<'applied' | 'exhausted' | 'unchanged' | 'failed' | 'superseded'>
  /** Keeps what was paged in while the chat is open; the result lets go of it. */
  retainHistory: () => () => void
  trimHistory: () => void
}

/** Only the paging of Orca's chat. */
export const pagingOf = (chat: Paging): Paging => ({
  hasOlder: chat.hasOlder,
  loadingOlder: chat.loadingOlder,
  olderHistoryGeneration: chat.olderHistoryGeneration,
  loadOlder: chat.loadOlder,
  retainHistory: chat.retainHistory,
  trimHistory: chat.trimHistory
})

// Asked for a little before the reader gets there.
const NEAR_TOP = 400
// While searching: far enough back for years of talk, and a stop for a chat that never ends.
const MOST_PAGES = 60

/** Brings in older messages as the reader scrolls up, and all of them while `all` is set (something
 *  is being looked for). What the reader is looking at stays where it is. */
export function useOlderMessages(
  boxRef: React.RefObject<HTMLElement | null>,
  paging: Paging,
  /** The oldest message now loaded; another one means older ones came in. */
  oldest: string | null,
  all: boolean
): {
  onScroll: () => void
  /** Older messages are still being brought in for a search. */
  searchingBack: boolean
} {
  const { hasOlder, loadingOlder, loadOlder, retainHistory, trimHistory } = paging
  const attempt = `${paging.olderHistoryGeneration}:${all}`
  const busy = useRef(false)
  // How far the view is from the end, which stays true when something lands above it.
  const fromEnd = useRef<number | null>(null)
  // Pages brought in for a search so far.
  const [pages, setPages] = useState(0)
  // The last try brought nothing: asking again at once would only go round in circles.
  // Not for good: a search that starts later, or Orca starting over, tries afresh.
  const [stalledIn, setStalledIn] = useState<string | null>(null)
  const stalled = stalledIn === attempt
  useEffect(() => {
    const release = retainHistory()
    return () => {
      release()
      trimHistory()
    }
  }, [retainHistory, trimHistory])
  const load = useCallback((): void => {
    if (busy.current) {
      return
    }
    busy.current = true
    void loadOlder()
      .catch(() => 'failed' as const)
      .then((result) => {
        busy.current = false
        setStalledIn(result === 'applied' ? null : attempt)
        if (all) {
          setPages((n) => n + 1)
        }
      })
  }, [loadOlder, all, attempt])
  const placed = useRef(oldest)
  // The bot may write while older ones are on their way: that is below the reader, and doesn't move him.
  useLayoutEffect(() => {
    const box = boxRef.current
    if (box && loadingOlder && placed.current === oldest && fromEnd.current !== null) {
      fromEnd.current = box.scrollHeight - box.scrollTop
    }
  })
  useLayoutEffect(() => {
    placed.current = oldest
    const box = boxRef.current
    if (box && fromEnd.current !== null) {
      box.scrollTop = box.scrollHeight - fromEnd.current
    }
  }, [boxRef, oldest])
  // The next search gets its own share.
  if (!all && pages > 0) {
    setPages(0)
  }
  const searchingBack = all && hasOlder && !stalled && pages < MOST_PAGES
  useEffect(() => {
    const box = boxRef.current
    if (!box || !hasOlder || loadingOlder || stalled) {
      return
    }
    // Also without a scroll: a page of nothing but the bot's own steps shows no message at all. A chat
    // just opened stands at its top for a moment before it goes to its end: that is no reason.
    const nearTop =
      fromEnd.current === null
        ? box.scrollHeight - box.clientHeight < NEAR_TOP
        : box.scrollTop < NEAR_TOP
    if (searchingBack || nearTop) {
      load()
    }
    // `stalledIn` too: a try that ended in an earlier attempt leaves `stalled` as it was.
  }, [boxRef, hasOlder, loadingOlder, stalled, stalledIn, searchingBack, oldest, load])
  return {
    onScroll: () => {
      const box = boxRef.current
      if (!box) {
        return
      }
      fromEnd.current = box.scrollHeight - box.scrollTop
      setStalledIn(null)
      if (hasOlder && !loadingOlder && box.scrollTop < NEAR_TOP) {
        load()
      }
    },
    searchingBack
  }
}
