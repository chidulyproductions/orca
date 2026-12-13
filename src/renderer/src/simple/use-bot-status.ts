import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { summaryPreview, summaryStuck } from './bot-status'
import {
  botTarget,
  getStructuredAgentSessionStatusFeed,
  useListedBotItemsNeedingOwner,
  type AgentSessionStatusSummary,
  type Bot
} from './orca'
import { botDot, type BotDot } from './status-dot'

const NO_UNSUBSCRIBE = (): void => {}

/** The feed's map is updated in place, so React needs a primitive to compare: the fields the row shows. */
function summaryKey(s: AgentSessionStatusSummary | undefined): string {
  return JSON.stringify([
    s?.status,
    s?.turnOutcome,
    s?.usageLimitContinue !== undefined,
    s?.lastAssistantMessage,
    s?.latestPrompt
  ])
}

/** One live subscription per row, to just this bot's session. */
export function useBotStatus(bot: Bot): { dot: BotDot; preview: string | null } {
  // One owner per host, so `feed` is the same object across renders.
  const feed = getStructuredAgentSessionStatusFeed(botTarget(bot))
  const sessionId = bot.chatSessionId
  useEffect(() => feed.activate(), [feed])
  useSyncExternalStore(
    useCallback(
      (onChange: () => void) =>
        sessionId ? feed.subscribeSession(sessionId, onChange) : NO_UNSUBSCRIBE,
      [feed, sessionId]
    ),
    () => summaryKey(sessionId ? feed.getSnapshot().get(sessionId) : undefined)
  )
  const needsYou = useListedBotItemsNeedingOwner(bot)
  const s = sessionId ? feed.getSnapshot().get(sessionId) : undefined
  return {
    dot: botDot({ status: s?.status, stuck: summaryStuck(s), needsYou }),
    preview: summaryPreview(s)
  }
}
