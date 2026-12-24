import type { QueuedMessageCard } from '../orca'
import { readAttached } from './attached'
import { plainMentions } from './mentions'
import { readReply } from './reply'

export type WaitingMessage = {
  id: string
  text: string
  quote?: string | null
  files: number
  held: boolean
  busy: boolean
}

/** Chi's messages the bot hasn't been given yet. `files`: how many go with it. `held`: it won't go by itself (the bot's turn
 *  failed or was stopped), so saying "waiting for the bot" would be wrong. `busy`: it is already on its way, or going. */
export function waitingMessages(
  cards: readonly Pick<
    QueuedMessageCard,
    'messageId' | 'text' | 'hold' | 'from' | 'itemOwner' | 'displayText' | 'images'
  >[],
  inFlight: (id: string) => boolean = () => false
): WaitingMessage[] {
  return (
    cards
      // A display text of its own marks a routine's run or another agent's mail.
      .filter((c) => !c.from && !c.itemOwner && c.displayText === undefined)
      .filter((c) => c.text.trim() || c.images?.length)
      .map((c) => ({ c, said: readAttached(c.text) }))
      .map(({ c, said }) => ({
        id: c.messageId,
        ...readReply(plainMentions(said.text)),
        files: said.paths.length + (c.images?.length ?? 0),
        held: c.hold !== 'turn' && c.hold !== 'sending',
        busy: c.hold === 'sending' || inFlight(c.messageId)
      }))
  )
}
