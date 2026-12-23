import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { botTarget, getStructuredAgentSessionStatusFeed, type Bot } from './orca'

/** What the status feed says of this chat, read like use-bot-status.ts does. The
 *  summary object itself is the snapshot (the feed stores a new one on every update). */
export function useChatSummary(
  bot: Bot,
  sessionId: string
): { usageLimit: boolean; agent: string | null } {
  const feed = getStructuredAgentSessionStatusFeed(botTarget(bot))
  useEffect(() => feed.activate(), [feed])
  const summary = useSyncExternalStore(
    useCallback(
      (onChange: () => void) => feed.subscribeSession(sessionId, onChange),
      [feed, sessionId]
    ),
    () => feed.getSnapshot().get(sessionId)
  )
  return { usageLimit: summary?.usageLimitContinue !== undefined, agent: summary?.agent ?? null }
}
