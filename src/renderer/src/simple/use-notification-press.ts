import { useEffect, useRef } from 'react'
import { botRefKey, folderWorkspaceKey, type Bot } from './orca'

/** Orca tells the window which chat a pressed Mac notification is about by the bot's folder. Its own
 *  listener only moves the hidden Advanced window. */
export function useNotificationPress(bots: readonly Bot[], open: (key: string) => void): void {
  const latest = useRef({ bots, open })
  useEffect(() => {
    latest.current = { bots, open }
  }, [bots, open])
  useEffect(
    () =>
      window.api.ui.onFocusEditorTab(({ worktreeId, paneKey, userInitiated }) => {
        // Only a notification names a pane: a bot's own `--focus` command also says "user initiated",
        // and must not change what Chi has open.
        if (!userInitiated || paneKey === undefined) {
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
