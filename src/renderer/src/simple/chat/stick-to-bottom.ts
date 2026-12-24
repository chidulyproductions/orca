import { useEffect, useRef, useState } from 'react'
import type { SimpleChatItem } from './simplify-chat'

// Coming back down to within this many pixels of the end counts as "at the bottom" again.
const SLACK = 48

/** Whether the chat should keep following the newest message after a scroll. Any move up by the
 *  reader stops it. Text arriving under the view moves nothing, and the window's own scroll and
 *  the browser's clamp when the chat gets shorter both land at the very end, so neither does. */
export function staysAtBottom(following: boolean, moved: { gap: number; rose: boolean }): boolean {
  if (moved.gap <= 1) {
    return true
  }
  if (moved.rose) {
    return false
  }
  return moved.gap <= SLACK ? true : following
}

/** What is at the end of a chat, to tell later whether more has arrived. */
export type Newest = { last: string; routines: readonly string[] }

export function newestOf(shown: {
  items: readonly SimpleChatItem[]
  routines: readonly string[]
}): Newest {
  // The "working" lines come and go without being news.
  const item = shown.items.findLast(
    (each) => each.kind !== 'working' && each.kind !== 'waiting-for-ok'
  )
  if (!item) {
    return { last: '', routines: shown.routines }
  }
  if (!('id' in item)) {
    return { last: item.kind, routines: shown.routines }
  }
  // The length too: a message still being written is news as it grows.
  const size = 'text' in item ? item.text.length : 'lines' in item ? item.lines.length : 0
  return { last: JSON.stringify([item.id, size]), routines: shown.routines }
}

/** Whether something arrived since `left`. A card that went away is not news. */
export function newSince(left: Newest, now: Newest): boolean {
  return left.last !== now.last || now.routines.some((id) => !left.routines.includes(id))
}

/** Keeps a chat at its newest message only while the reader is already there: reading back is
 *  never pulled down. `arrived` says something new came in while they were away from the bottom. */
export function useStickToBottom(
  // The scrolling box and the column of messages in it. The caller's own refs: a hook result
  // that holds refs can't be read while drawing.
  boxRef: React.RefObject<HTMLElement | null>,
  columnRef: React.RefObject<HTMLElement | null>,
  newest: Newest
): {
  onScroll: (event: React.UIEvent<HTMLElement>) => void
  following: boolean
  arrived: boolean
  follow: () => void
  /** The window itself takes the reader somewhere else, such as to a found message: a scroll alone can
   *  look like one of its own on the way to the end. */
  leave: () => void
} {
  const lastTop = useRef(0)
  const lastHeight = useRef(0)
  // What was newest when the reader left the bottom; null while they are at it.
  const [leftAt, setLeftAt] = useState<Newest | null>(null)
  const following = leftAt === null
  useEffect(() => {
    const el = boxRef.current
    if (!el) {
      return undefined
    }
    const toEnd = (): void => {
      el.scrollTop = el.scrollHeight
      // Recorded now, not at the scroll event: a move up right after this still reads as up.
      lastTop.current = el.scrollTop
    }
    if (following) {
      toEnd()
    }
    // Sizes change with no scroll event: a message growing, a card leaving, the window resized.
    // The one of the window the chat is drawn in: the main one's sleeps while that is hidden.
    const Watcher = el.ownerDocument.defaultView?.ResizeObserver ?? ResizeObserver
    const watch = new Watcher(() => {
      const shrank = el.scrollHeight < lastHeight.current
      lastHeight.current = el.scrollHeight
      if (following) {
        toEnd()
      } else if (shrank && el.scrollHeight - el.scrollTop - el.clientHeight <= SLACK) {
        // The chat got shorter and the end came into view by itself.
        setLeftAt(null)
      }
    })
    watch.observe(el)
    if (columnRef.current) {
      watch.observe(columnRef.current)
    }
    return () => watch.disconnect()
  }, [following, boxRef, columnRef])
  const onScroll = (event: React.UIEvent<HTMLElement>): void => {
    const el = event.currentTarget
    const top = el.scrollTop
    const moved = { gap: el.scrollHeight - top - el.clientHeight, rose: top < lastTop.current }
    lastTop.current = top
    setLeftAt((left) => (staysAtBottom(left === null, moved) ? null : (left ?? newest)))
  }
  return {
    onScroll,
    following,
    arrived: leftAt !== null && newSince(leftAt, newest),
    follow: () => setLeftAt(null),
    leave: () => setLeftAt((left) => left ?? newest)
  }
}
