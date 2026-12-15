import type { BotMailCommand } from './bot-mail-command'
import type { OkCard } from './ok-cards'

/** The option the window answers a card with for Chi, or null when the card is his to press
 *  (design §4). Only ever the approval's own allow-once, and never from a chat still catching up.
 *  A list the bot only reads goes whoever started the turn; mail goes when `mailFlows` says so. */
export function noPressAnswer(
  card: OkCard,
  caughtUp: boolean,
  mailFlows: (mail: BotMailCommand) => boolean
): string | null {
  if (!caughtUp || card.allowOnceId === undefined) {
    return null
  }
  if (card.look !== undefined) {
    return card.allowOnceId
  }
  return card.mail !== undefined && mailFlows(card.mail) ? card.allowOnceId : null
}
