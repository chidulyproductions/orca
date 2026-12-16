import type { BotMailCommand } from './bot-mail-command'
import type { OkCard } from './ok-cards'

/** The option the window answers a card with for Chi, or null when the card is his to press
 *  (design §4). Only ever the approval's own allow-once, and never from a chat still catching up.
 *  A list the bot only reads goes whoever started the turn; mail goes when `mailFlows` says so;
 *  suggesting a new bot goes when Chi started the turn (his words are the OK). */
export function noPressAnswer(
  card: OkCard,
  caughtUp: boolean,
  mailFlows: (mail: BotMailCommand) => boolean,
  turnByChi: () => boolean
): string | null {
  if (!caughtUp || card.allowOnceId === undefined) {
    return null
  }
  if (card.look !== undefined) {
    return card.allowOnceId
  }
  if (card.offer !== undefined) {
    return turnByChi() ? card.allowOnceId : null
  }
  return card.mail !== undefined && mailFlows(card.mail) ? card.allowOnceId : null
}
