import { agentJournalItemSubagentId, type NativeChatMessage } from '../orca'
import type { BotMailCommand } from './bot-mail-command'

type BotRef = { id: string; name: string; hostId: string }

/** What the window knows when a bot wants to send mail to another bot. */
export type MailFacts = {
  /** Chi's own typed message started this chat's last turn. */
  lastTurnByChi: boolean
  /** This chat's own session id. */
  sessionId: string
  /** The bot whose chat this is. */
  self: { id: string; hostId: string }
  bots: readonly BotRef[]
  /** Mail other bots sent into this chat: each one's id, and the sending bot's name (null when
   *  Orca had none). */
  received: ReadonlyMap<string, string | null>
}

/** The bot a `bot:<name or id>` address means: exactly one other bot on this bot's own computer,
 *  matched exactly. Null when it is unknown, ambiguous, on another computer or the sender itself;
 *  the window never guesses who mail is going to. */
export function mailRecipient(to: string, facts: Pick<MailFacts, 'self' | 'bots'>): BotRef | null {
  const here = facts.bots.filter((b) => b.hostId === facts.self.hostId)
  const matches = here.filter((b) => b.id === to || b.name === to)
  const only = matches.length === 1 ? matches[0] : undefined
  return only && only.id !== facts.self.id ? only : null
}

/** Design §4, "Bots talking to each other": whether this mail goes without an OK card.
 *  A hand-off or question flows when Chi's own message started the turn (his words are the OK).
 *  An answer flows when it answers mail another bot really sent into this chat. Anything else,
 *  such as a bot handing work over on its own, still asks. */
export function mailFlowsWithoutOk(mail: BotMailCommand, facts: MailFacts): boolean {
  // A sender address, when the command gives one, must be this chat's own (the one Orca's mail
  // suggests); any other would pose as someone else.
  const own = `orca_session_id:${facts.sessionId}`.toLowerCase()
  if (mail.from !== null && mail.from.toLowerCase() !== own) {
    return false
  }
  return mail.kind === 'send'
    ? facts.lastTurnByChi && mailRecipient(mail.to, facts) !== null
    : facts.received.has(mail.messageId)
}

/** Mail other bots sent into this chat, by id. Only a bot's mail counts: an answer to a worker or
 *  a terminal agent can steer its work, so that still asks. */
export function receivedBotMail(
  messages: readonly NativeChatMessage[]
): ReadonlyMap<string, string | null> {
  const received = new Map<string, string | null>()
  for (const m of messages) {
    const from = m.role === 'user' ? m.from : undefined
    if (from?.orchestration?.message !== 'mail-notice' || agentJournalItemSubagentId(m) !== null) {
      continue
    }
    for (const mail of from.orchestration.messages) {
      const sender = from.senders.find((s) => s.party.address === mail.from)
      if (sender?.bot) {
        received.set(mail.messageId, sender.name?.trim() || null)
      }
    }
  }
  return received
}
