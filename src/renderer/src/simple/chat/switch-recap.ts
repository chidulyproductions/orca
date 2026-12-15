import { handoverMessage, type PendingHandover } from './finish-on-claude'
import type { SimpleChatItem } from './simplify-chat'

// Module level: survives the chat re-keying on the new chat id a brain switch makes.
export const pendingHandover = new Map<string, PendingHandover>()

type RecapSource = () => {
  sessionId: string
  items: readonly SimpleChatItem[]
  lastTurnByChi: boolean
}

// The chat on screen for each bot: the only place a recap can be read from.
const sources = new Map<string, RecapSource>()

/** The open chat offers its talk for a recap; the returned function withdraws the offer. */
export function offerRecap(botKey: string, source: RecapSource): () => void {
  sources.set(botKey, source)
  return () => {
    if (sources.get(botKey) === source) {
      sources.delete(botKey)
    }
  }
}

/** Design §4, "A recap on every brain switch": queues "here's where we were" for the chat the
 *  switch is about to open. False when there is nothing to recap (no open chat, or no talk yet). */
export function queueSwitchRecap(
  botKey: string,
  swap: { botName: string; fromBrain: string; toBrain: string },
  now: number = Date.now()
): boolean {
  const source = sources.get(botKey)?.()
  const text = source
    ? handoverMessage({ ...swap, items: source.items, lastTurnByChi: source.lastTurnByChi })
    : null
  if (!source || !text) {
    return false
  }
  pendingHandover.set(botKey, { fromSession: source.sessionId, text, at: now })
  return true
}

/** The switch didn't happen: its recap must not reach any chat. */
export function dropRecap(botKey: string): void {
  pendingHandover.delete(botKey)
}
