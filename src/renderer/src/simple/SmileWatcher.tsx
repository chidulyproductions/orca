import { useEffect } from 'react'
import { endSmile, noteStatus } from './done-smiles'
import { botRefKey, type Bot } from './orca'
import { useBotStatus } from './use-bot-status'

const SEEN_AFTER_MS = 4000

/** Keeps one bot's "done" smile, and ends it once Chi has seen its chat. Draws nothing. */
export function SmileWatcher({
  bot,
  shownIn
}: {
  bot: Bot
  /** The window its chat is open in; null when it isn't. */
  shownIn: Window | null
}): null {
  const { look, status, outcome } = useBotStatus(bot)
  const key = botRefKey(bot)
  useEffect(() => noteStatus(key, status, outcome), [key, status, outcome])
  const seen = look === 'done' ? shownIn : null
  useEffect(() => {
    if (!seen) {
      return
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    const start = (): void => {
      clearTimeout(timer)
      timer = setTimeout(() => endSmile(key), SEEN_AFTER_MS)
    }
    // Behind another app nobody sees it: the few seconds start when the window is back in front.
    if (seen.document.hasFocus()) {
      start()
    }
    seen.addEventListener('focus', start)
    return () => {
      clearTimeout(timer)
      seen.removeEventListener('focus', start)
    }
  }, [seen, key])
  return null
}
