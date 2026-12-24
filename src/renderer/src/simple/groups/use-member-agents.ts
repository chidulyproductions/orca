import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { getStructuredAgentSessionStatusFeed } from '../orca'
import type { Member } from './group-rows'

/** What each member's chat in the group runs on; null while not known. A chat keeps the brain it
 *  began with, so the bot's own card can't say. */
export function useMemberAgents(members: readonly Member[]): (string | null)[] {
  // Groups live on this Mac only.
  const feed = getStructuredAgentSessionStatusFeed({ kind: 'local' })
  useEffect(() => feed.activate(), [feed])
  const read = (): (string | null)[] =>
    members.map(({ sessionId }) => feed.getSnapshot().get(sessionId)?.agent ?? null)
  // As one text: a new list each time would never settle.
  const agents = useSyncExternalStore(
    useCallback(
      (onChange: () => void) => {
        const stops = members.map(({ sessionId }) => feed.subscribeSession(sessionId, onChange))
        return () => {
          for (const stop of stops) {
            stop()
          }
        }
      },
      [feed, members]
    ),
    () => JSON.stringify(read())
  )
  const known: unknown = JSON.parse(agents)
  return Array.isArray(known) ? known.map((each) => (typeof each === 'string' ? each : null)) : []
}
