import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { summaryPreview, summaryStuck } from './bot-status'
import {
  botRefKey,
  botTarget,
  getStructuredAgentSessionStatusFeed,
  useListedBotItemsNeedingOwner,
  type AgentSessionStatusSummary,
  type Bot
} from './orca'
import { botAction, botLook, type BotLook } from './bot-look'
import { useSmiling } from './done-smiles'

const NO_UNSUBSCRIBE = (): void => {}

/** One live subscription per row, to just this bot's session. */
export function useBotStatus(bot: Bot): {
  look: BotLook
  /** What it is doing, in a few words. */
  action: string
  status: AgentSessionStatusSummary['status'] | undefined
  outcome: AgentSessionStatusSummary['turnOutcome']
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
  const smiling = useSmiling(botRefKey(bot))
  const look = botLook({
    status: summary?.status,
    stuck: summaryStuck(summary),
    needsYou,
    usedTool: summary?.toolName !== undefined,
    smiling
  })
  return {
    look,
    action: botAction(look, summary),
    status: summary?.status,
    outcome: summary?.turnOutcome,
    preview: summaryPreview(summary),
    waitingOnOk: summary?.status === 'attention'
  }
}
