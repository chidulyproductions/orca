import { useMemo, type ReactNode } from 'react'
import {
  NativeChatVisualOwnerContext,
  botTarget,
  folderWorkspaceKey,
  type ExecutionHostId
} from '../orca'

export type BotPlace = { hostId: ExecutionHostId; folderWorkspaceId: string }

/** Tells Orca which computer a card's bot is on. Without it Orca takes every card's bot to be on
 *  this Mac, so an answer to one on the server goes nowhere. */
export function OnBotsComputer({
  bot,
  sessionId,
  children
}: {
  bot: BotPlace
  sessionId: string
  children: ReactNode
}): React.JSX.Element {
  const { hostId, folderWorkspaceId } = bot
  const owner = useMemo(
    () => ({
      target: botTarget({ hostId }),
      sessionId,
      worktreeId: folderWorkspaceKey(folderWorkspaceId)
    }),
    [hostId, folderWorkspaceId, sessionId]
  )
  return (
    <NativeChatVisualOwnerContext.Provider value={owner}>
      {children}
    </NativeChatVisualOwnerContext.Provider>
  )
}
