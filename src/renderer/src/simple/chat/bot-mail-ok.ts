import { agentJournalItemSubagentId, type NativeChatMessage } from '../orca'
import type { BotMailCommand } from './bot-mail-command'
import { readBotMail } from './bot-mail-text'

type BotRef = { id: string; name: string; hostId: string }

/** What the window knows when a bot wants to send mail to another bot. */
export type MailFacts = {
  /** Chi's own typed message, and nothing else, opened the turn this approval belongs to
   *  (`approvalTurnByChi`). */
  turnByChi: boolean
  /** This chat's own session id. */
  sessionId: string
  /** The bot whose chat this is. */
  self: { id: string; hostId: string }
  bots: readonly BotRef[]
  /** Requests bots on this computer sent into this chat (`receivedBotMail`): each one's id, and
   *  the sending bot's name (null when Orca had none). */
  received: ReadonlyMap<string, string | null>
}

/** The bot a `bot:<name or id>` address means: exactly one other bot on this bot's own computer.
 *  Matched as Orca matches (shared/bot-roster.ts: by id, or by name in any case), but only when
 *  no second bot anywhere could be meant, so the window and Orca can never pick differently.
 *  Null when it is unknown, ambiguous, on another computer or the sender itself. */
export function mailRecipient(to: string, facts: Pick<MailFacts, 'self' | 'bots'>): BotRef | null {
  const name = to.trim()
  const key = name.toLowerCase()
  const matches = facts.bots.filter((b) => b.id === name || b.name.toLowerCase() === key)
  const only = matches.length === 1 ? matches[0] : undefined
  return only && only.hostId === facts.self.hostId && only.id !== facts.self.id ? only : null
}

/** Whether a bot named in a command (by name or id) is this very bot: matched as above, so a name
 *  a second bot shares is nobody's. */
export function isThisBot(named: string, facts: Pick<MailFacts, 'self' | 'bots'>): boolean {
  const name = named.trim()
  const key = name.toLowerCase()
  const matches = facts.bots.filter((b) => b.id === name || b.name.toLowerCase() === key)
  const only = matches.length === 1 ? matches[0] : undefined
  return only?.id === facts.self.id && only.hostId === facts.self.hostId
}

/** Design §4, "Bots talking to each other": whether this mail goes without an OK card.
 *  A hand-off or question flows when Chi's own message opened the turn (his words are the OK).
 *  An answer flows when it answers a request a bot on this computer really sent into this chat.
 *  Anything else, such as a bot handing work over on its own, still asks. */
export function mailFlowsWithoutOk(mail: BotMailCommand, facts: MailFacts): boolean {
  // A sender address, when the command gives one, must be this chat's own (the one Orca's mail
  // suggests); any other would pose as someone else.
  const own = `orca_session_id:${facts.sessionId}`.toLowerCase()
  if (mail.from !== null && mail.from.toLowerCase() !== own) {
    return false
  }
  return mail.kind === 'send'
    ? facts.turnByChi && mailRecipient(mail.to, facts) !== null
    : facts.received.has(mail.messageId)
}

// However far back Chi has scrolled: which requests were answered is remembered only until the next
// restart, and an old one must not be answered again without a press.
const NEWEST_ROWS = 75

/** Requests other bots on this computer sent into the newest part of this chat, by id. Left out, so answering them
 *  still asks: mail from a worker or a terminal agent (an answer can steer its work), mail from
 *  another computer (`host`: that Orca's word for who sent it grants nothing here, and the answer
 *  would leave this Mac), and anything that is not a request (an answer, Orca's own notes), so two
 *  bots can't keep answering each other's answers. */
export function receivedBotMail(
  messages: readonly NativeChatMessage[]
): ReadonlyMap<string, string | null> {
  const received = new Map<string, string | null>()
  for (const m of messages.slice(-NEWEST_ROWS)) {
    const from = m.role === 'user' ? m.from : undefined
    if (!from || agentJournalItemSubagentId(m) !== null) {
      continue
    }
    for (const mail of readBotMail(m.blocks, from)) {
      const sender = from.senders.find((s) => s.party.address === mail.from)
      if (mail.kind === 'request' && sender?.bot && !sender.host) {
        received.set(mail.messageId, sender.name?.trim() || null)
      }
    }
  }
  return received
}
