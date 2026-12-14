import {
  agentJournalItemSubagentId,
  nativeChatBotCardsOf,
  type BotCreateOfferRecord,
  type NativeChatBlockBotCard,
  type NativeChatBotCardBlock,
  type NativeChatMessage
} from '../orca'

export type SimpleChatItem =
  | { kind: 'from-me'; id: string; text: string }
  | { kind: 'from-bot'; id: string; text: string }
  /** An Orca bot card (connector offer, Google setup, bot request…) the simple window can't draw. */
  /** A bot's offer to make a new bot. `askedByChi`: the turn it came in was started by Chi's own message.
   *  `messageId`: the message it came in, which Orca keys the card's answer by. */
  | {
      kind: 'make-bot'
      id: string
      messageId: string
      offer: BotCreateOfferRecord
      askedByChi: boolean
    }
  | { kind: 'needs-you'; id: string; text: string }
  | { kind: 'working' }
  | { kind: 'stuck' }

export const NEEDS_YOU_TEXT = "This bot needs something the simple window can't show yet."

/** Reads the Orca bot cards a status line carries; injectable so tests need no real payloads. */
export type CardReader = (block: NativeChatBotCardBlock) => readonly NativeChatBlockBotCard[]

function words(m: NativeChatMessage, hasCard: (b: NativeChatBotCardBlock) => boolean): string {
  return m.blocks
    .flatMap((b) =>
      b.type === 'text' && !b.failure && !b.providerFrame && !hasCard(b) ? [b.text.trim()] : []
    )
    .filter(Boolean)
    .join('\n\n')
}

/** "Just the answer": my messages and the bot's words; tools, reasoning and system rows never show.
 *  `working` / `stuck` are computed by the caller (the structured session's `isWorking` is not the
 *  same as its `status`, whose 'error' only means the history read failed). */
export function simplifyChat(
  messages: readonly NativeChatMessage[],
  state: { working: boolean; stuck: boolean },
  cardsOf: CardReader = nativeChatBotCardsOf
): SimpleChatItem[] {
  const hasCard = (b: NativeChatBotCardBlock): boolean => cardsOf(b).length > 0
  const items: SimpleChatItem[] = []
  // Whether the latest user-side message was Chi's own; an offer made in her turn needs no card.
  let askedByChi = false
  for (const m of messages) {
    // Sub-agent rows share the session timeline; only the bot's own thread belongs here.
    if (agentJournalItemSubagentId(m) !== null) {
      continue
    }
    // command: slash commands; from: agent-to-agent mail; asker: relayed from Slack/Discord etc.
    const fromChi =
      m.role === 'user' &&
      !m.command &&
      !m.from &&
      !m.asker &&
      !m.sentAs &&
      !m.orcaNotice &&
      !m.automationRun
    if (m.role === 'user' && m.orcaNotice !== 'card-answer') {
      // Answering an OK card is not a new turn, so it must not change who the turn belongs to.
      askedByChi = fromChi
    }
    if (fromChi) {
      const t = words(m, hasCard)
      if (t) {
        items.push({ kind: 'from-me', id: m.id, text: t })
      }
    } else if (m.role !== 'user') {
      const t = words(m, hasCard)
      const last = items.at(-1)
      if (t && m.role === 'assistant') {
        if (last?.kind === 'from-bot') {
          last.text = `${last.text}\n\n${t}`
        } else {
          items.push({ kind: 'from-bot', id: m.id, text: t })
        }
      }
      // A card the simple window can't draw must not vanish: say so, and Chi opens Advanced.
      let madeBot = false
      m.blocks.forEach((b, index) => {
        if (b.type !== 'text') {
          return
        }
        const cards = cardsOf(b)
        for (const card of cards) {
          if (card.kind === 'createOffer') {
            items.push({
              kind: 'make-bot',
              id: madeBot ? `${m.id}:${index}` : m.id,
              messageId: m.id,
              offer: card.value,
              askedByChi
            })
            madeBot = true
            break
          }
        }
        if (cards.some((c) => c.kind !== 'createOffer')) {
          items.push({ kind: 'needs-you', id: `${m.id}:${index}`, text: NEEDS_YOU_TEXT })
        }
      })
    }
  }
  if (state.working) {
    items.push({ kind: 'working' })
  }
  if (state.stuck) {
    items.push({ kind: 'stuck' })
  }
  return items
}
