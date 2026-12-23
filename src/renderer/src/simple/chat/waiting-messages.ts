import type { QueuedMessageCard } from '../orca'

export type WaitingMessage = { id: string; text: string; held: boolean; busy: boolean }

/** Chi's messages the bot hasn't been given yet. `held`: it won't go by itself (the bot's turn
 *  failed or was stopped), so saying "waiting for the bot" would be wrong. `busy`: it is already on its way, or going. */
export function waitingMessages(
  cards: readonly Pick<
    QueuedMessageCard,
    'messageId' | 'text' | 'hold' | 'from' | 'itemOwner' | 'displayText'
  >[],
  inFlight: (id: string) => boolean = () => false
): WaitingMessage[] {
  return (
    cards
      // A display text of its own marks a routine's run or another agent's mail.
      .filter((c) => !c.from && !c.itemOwner && c.displayText === undefined && c.text.trim())
      .map((c) => ({
        id: c.messageId,
        text: c.text,
        held: c.hold !== 'turn' && c.hold !== 'sending',
        busy: c.hold === 'sending' || inFlight(c.messageId)
      }))
  )
}
