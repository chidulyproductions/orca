import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { summaryPreview, summaryStuck } from './bot-status'
import {
  botTarget,
  getStructuredAgentSessionStatusFeed,
  useListedBotItemsNeedingOwner,
  type Bot
} from './orca'
import { botDot, type BotDot } from './status-dot'

const NO_UNSUBSCRIBE = (): void => {}

/** One live subscription per row, to just this bot's session. */
export function useBotStatus(bot: Bot): {
  dot: BotDot
  preview: string | null
  /** The bot's chat is paused on an approval or a question. */
  waitingOnOk: boolean
} {
  // One owner per host, so `feed` is the same object across renders.
  const feed = getStructuredAgentSessionStatusFeed(botTarget(bot))
  const sessionId = bot.chatSessionId
  useEffect(() => feed.activate(), [feed])
  // The summary itself is the snapshot: the feed stores a new object on every update, so its
  // identity is the change signal. Read the value this returns, never the map again: the map
  // is mutated in place, and a value derived from it would not be recomputed on a change.
  const summary = useSyncExternalStore(
    useCallback(
      (onChange: () => void) =>
        sessionId ? feed.subscribeSession(sessionId, onChange) : NO_UNSUBSCRIBE,
      [feed, sessionId]
    ),
    () => (sessionId ? feed.getSnapshot().get(sessionId) : undefined)
  )
  const needsYou = useListedBotItemsNeedingOwner(bot)
  return {
    dot: botDot({ status: summary?.status, stuck: summaryStuck(summary), needsYou }),
    preview: summaryPreview(summary),
    waitingOnOk: summary?.status === 'attention'
  }
}
