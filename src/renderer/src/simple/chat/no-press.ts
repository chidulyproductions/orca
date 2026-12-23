import type { BotMailCommand } from './bot-mail-command'
import type { OkCard } from './ok-cards'

/** The option the window answers a card with for Chi, or null when the card is his to press
 *  (design §4). Only ever the approval's own allow-once, and never from a chat still catching up.
 *  A list the bot only reads, a save or a new folder in the bot's own folder, a search of its notes and its own
 *  to-dos go whoever started the turn (the caller first checks that the files are no links and that
 *  the to-do is this bot's); mail goes when `mailFlows` says so; suggesting a new bot, and a routine
 *  for the bot itself (`isSelf`), go when Chi started the turn (his words are the OK). */
export function noPressAnswer(
  card: OkCard,
  caughtUp: boolean,
  mailFlows: (mail: BotMailCommand) => boolean,
  turnByChi: () => boolean,
  isSelf: (bot: string) => boolean
): string | null {
  if (!caughtUp || card.allowOnceId === undefined) {
    return null
  }
  if (card.look ?? card.ownFile ?? card.ownFolders ?? card.todo ?? card.search) {
    return card.allowOnceId
  }
  if (card.offer !== undefined) {
    return turnByChi() ? card.allowOnceId : null
  }
  const { routine } = card
  if (routine !== undefined) {
    const goes =
      routine.does === 'help' ||
      (isSelf(routine.bot) && (routine.does === 'options' || turnByChi()))
    return goes ? card.allowOnceId : null
  }
  return card.mail !== undefined && mailFlows(card.mail) ? card.allowOnceId : null
}
