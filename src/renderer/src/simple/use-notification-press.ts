import { useEffect, useRef } from 'react'
import { groupKey } from './groups/group-rows'
import { botRefKey, chatPaneKey, folderWorkspaceKey, type Bot, type BotGroup } from './orca'

/** Orca tells the window which chat a pressed Mac notification is about by the bot's folder. Its own
 *  listener only moves the hidden Advanced window. */
export function useNotificationPress(
  bots: readonly Bot[],
  open: (key: string) => void,
  groups: readonly BotGroup[] = []
): void {
  const latest = useRef({ bots, open, groups })
  useEffect(() => {
    latest.current = { bots, open, groups }
  }, [bots, open, groups])
  useEffect(
    () =>
      window.api.ui.onFocusEditorTab(({ worktreeId, paneKey, userInitiated }) => {
        // Only a notification names a pane: a bot's own `--focus` command also says "user initiated",
        // and must not change what Chi has open.
        if (!userInitiated || paneKey === undefined) {
          return
        }
        // A bot in a group works from its own folder too, so the group is told by the chat.
        const group = latest.current.groups.find((g) =>
          g.members.some(({ sessionId }) => chatPaneKey(sessionId) === paneKey)
        )
        if (group) {
          latest.current.open(groupKey(group))
          return
        }
        const about = latest.current.bots.filter(
          (b) => folderWorkspaceKey(b.folderWorkspaceId) === worktreeId
        )
        // It doesn't say which computer, so two bots with one folder id can't be told apart.
        if (about.length === 1 && about[0]) {
          latest.current.open(botRefKey(about[0]))
        }
      }),
    []
  )
}
