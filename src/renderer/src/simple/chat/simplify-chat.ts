import { ASK_FIRST_WHY } from '../../../../shared/simple/ask-first-why'
import {
  agentJournalItemSubagentId,
  botImportDoneText,
  botRequestCardText,
  isQuietBotResult,
  nativeChatBotCardsOf,
  stripQuietBotMarker,
  type BotCreateOfferRecord,
  type BotImportPlan,
  type NativeChatBlockBotCard,
  type NativeChatBotCardBlock,
  type NativeChatMessage
} from '../orca'
import { botMailText } from './bot-mail-text'
import { readHandover } from './finish-on-claude'
import { onOneLine } from './import-done-lines'
import { notesLines } from './notes-lines'
import { readAttached } from './attached'
import { plainMentions } from './mentions'
import { readReply } from './reply'
import { isRestartNote } from './restart-note'
import { startsAfresh } from './time-marks'
import type { OfferTurn } from './turn-by-chi'

export type SimpleChatItem =
  /** `pictures`, `files`: the paths of what went with it. `unsent`: the bot's computer took it, then refused it, so the bot never had it. */
  | {
      kind: 'from-me'
      id: string
      text: string
      /** The message this one answers, in short. */
      quote?: string
      unsent?: true
      pictures?: string[]
      files?: string[]
    }
  /** `until`: when its last words were said, once several messages are joined in it. */
  | { kind: 'from-bot'; id: string; text: string; until?: number }
  /** A bot's offer to make a new bot. `askedByChi`: it came out of a turn Chi's own message started.
   *  `firstInTurn`: the first offer of that turn (at most one bot is made per turn of his).
   *  `messageId`: the message it came in, which Orca keys the card's answer by. */
  | {
      kind: 'make-bot'
      id: string
      messageId: string
      offer: BotCreateOfferRecord
      askedByChi: boolean
      firstInTurn: boolean
    }
  /** Mail from another bot: a request to this one, or its answer to something this one asked.
   *  `botName` is null when Orca has no name for the sender. Chi didn't type it, so it is a quiet
   *  line and never his bubble. */
  | { kind: 'from-other-bot'; id: string; botName: string | null; text: string }
  /** What this bot asked of, or handed to, another bot: Orca's own line for its request card. */
  | { kind: 'to-other-bot'; id: string; text: string }
  /** What the bot saved to, or dropped from, its notes this turn: already done, so a quiet line. */
  | { kind: 'notes'; id: string; lines: string[] }
  /** What a bot plans to bring over from another app; `messageId` keys its answer, as above. */
  | {
      kind: 'import-plan'
      id: string
      messageId: string
      plan: BotImportPlan
      /** The bot has shown a newer plan since. */
      replaced: boolean
    }
  /** What came over in the end: already done, so quiet lines. */
  | { kind: 'import-done'; id: string; text: string }
  /** A routine's run that couldn't start or didn't finish, with the reason Orca kept. */
  | { kind: 'routine-failed'; id: string; text: string }
  /** A card of Orca's own that works as it is in this window: connecting Google. `line`: Orca's
   *  words for it, for when its bot can't be read. */
  | { kind: 'connect-google'; id: string; messageId: string; card: GoogleCard; line: string }
  /** Orca couldn't have the bot carry on after a restart. */
  | { kind: 'not-resumed'; id: string }
  /** An Orca bot card (another connector's offer…) the simple window can't draw. */
  | { kind: 'needs-you'; id: string; text: string }
  /** The recap sent to Claude when a free brain ran out: Chi didn't type it, so it is a quiet line. */
  | { kind: 'handover'; id: string; fromBrain: string; toBrain?: string }
  | { kind: 'working' }
  /** The bot is paused on an OK card Chi hasn't answered: it isn't working, it's waiting on him. */
  | { kind: 'waiting-for-ok' }
  /** `why`: our own reason for not starting it, when that is what stopped it. */
  | { kind: 'stuck'; why?: string }

export type GoogleCard = Extract<NativeChatBlockBotCard, { kind: 'connectorOffer' | 'googleSetup' }>

/** Google only: the other connectors' buttons open dialogs that live in the Advanced window. */
const isGoogleCard = (card: NativeChatBlockBotCard): card is GoogleCard =>
  card.kind === 'googleSetup' ||
  (card.kind === 'connectorOffer' && card.value.source === 'google' && !card.value.signIn)

export const NEEDS_YOU_TEXT = "This bot needs something the simple window can't show yet."

// The Orca cards the simple window draws itself; any other kind says "can't show yet".
const DRAWN: ReadonlySet<string> = new Set([
  'createOffer',
  'botRequest',
  'memoryUpdated',
  'importPlan',
  'importDone'
])

/** Reads the Orca bot cards a status line carries; injectable so tests need no real payloads. */
export type CardReader = (block: NativeChatBotCardBlock) => readonly NativeChatBlockBotCard[]

/** Reads what another bot said out of Orca's mail envelope (empty when it said nothing to this
 *  one); injectable for the same reason. */
export type MailReader = (
  blocks: NativeChatMessage['blocks'],
  from: NativeChatMessage['from']
) => string

/** The turn the offer in this message came out of (`offerTurnReader`). Never read from the messages
 *  here: they don't say whose turn it is. */
export type OfferTurnReader = (messageId: string, botName: string) => OfferTurn | null

/** Orca tells a bot to answer `NO_REPLY` when it has nothing for its owner: that is never shown. */
const spoken = (t: string): string => (isQuietBotResult(t) ? '' : stripQuietBotMarker(t))

/** Who mail from other bots is from, as Orca named them when it wrote; null when it had no name. */
function mailSender(from: NonNullable<NativeChatMessage['from']>): string | null {
  // A sender on another computer is marked, so it can't pass for the bot of that name here.
  const names = [
    ...new Set(
      from.senders.flatMap((s) =>
        s.name?.trim() ? [s.host ? `${s.name.trim()} (on ${s.host})` : s.name.trim()] : []
      )
    )
  ]
  return names.length > 0 ? names.join(', ') : null
}

function words(m: NativeChatMessage, hasCard: (b: NativeChatBotCardBlock) => boolean): string {
  return m.blocks
    .flatMap((b) =>
      b.type === 'text' && !b.failure && !b.providerFrame && !hasCard(b) ? [b.text.trim()] : []
    )
    .filter(Boolean)
    .join('\n\n')
}

/** Orca wraps our own reasons in a sentence for programmers; any other reason is shown as it is. */
const askFirstWhy = (error: string): string | undefined =>
  Object.values(ASK_FIRST_WHY).find((why) => error.includes(why))
const plainWhy = (error: string): string => askFirstWhy(error) ?? error

/** What to say of a routine's run that failed; null for any other message. '' when a chat took
 *  the same run later (`ran`). */
function routineFailure(m: NativeChatMessage, ran: ReadonlySet<string>): string | null {
  const unstarted = m.automationRunNotStarted
  if (unstarted) {
    return ran.has(unstarted.run.runId)
      ? ''
      : `The routine “${unstarted.run.automation.name}” didn’t start. ${plainWhy(unstarted.error)}`
  }
  const result = m.blocks.flatMap((b) => (b.type === 'text' ? [b.automationResult] : []))[0]
  return result?.outcome === 'couldNotFinish'
    ? `The routine “${result.automationName}” didn’t finish. ${plainWhy(result.result)}`
    : null
}

const noCard = (): boolean => false

/** Chi's own message: not a slash command, agent-to-agent mail, something relayed from
 *  Slack/Discord, a special delivery, Orca's own notice or restart note, or a routine run. */
function typedByChi(m: NativeChatMessage): boolean {
  return (
    m.role === 'user' &&
    !m.command &&
    !m.from &&
    !m.asker &&
    !m.sentAs &&
    !m.orcaNotice &&
    !m.automationRun &&
    !isRestartNote(words(m, noCard))
  )
}

/** A user-side row that starts a turn. Answering an OK card is not a new turn, and after a restart
 *  Orca has the bot carry on with the one it was in. */
const startsTurn = (m: NativeChatMessage): boolean =>
  m.role === 'user' && m.orcaNotice !== 'card-answer' && !isRestartNote(words(m, noCard))

/** Whether Chi himself started the turn this row opens. The handover is sent by the window, not
 *  typed by Chi, so its turn never counts as his (nothing it leads to is made without a press). */
function turnByChi(m: NativeChatMessage): boolean {
  return typedByChi(m) && readHandover(words(m, noCard)) === null
}

/** Whether the chat's last turn was started by Chi's own message (not a routine, another bot, a
 *  relayed message or a handover). */
export function lastTurnStartedByChi(messages: readonly NativeChatMessage[]): boolean {
  let byChi = false
  for (const m of messages) {
    if (agentJournalItemSubagentId(m) === null && startsTurn(m)) {
      byChi = turnByChi(m)
    }
  }
  return byChi
}

/** "Just the answer": my messages and the bot's words; tools, reasoning and system rows never show.
 *  `working` / `stuck` are computed by the caller (the structured session's `isWorking` is not the
 *  same as its `status`, whose 'error' only means the history read failed). */
export function simplifyChat(
  messages: readonly NativeChatMessage[],
  state: {
    working: boolean
    stuck: boolean
    /** The failure's own words. */
    stuckOn?: string
    waitingForOk: boolean
    /** Without it every offer asks. */
    offerTurn?: OfferTurnReader
    /** When Chi last looked at this chat. */
    leftAt?: number | null
  },
  cardsOf: CardReader = nativeChatBotCardsOf,
  mailText: MailReader = botMailText
): SimpleChatItem[] {
  const hasCard = (b: NativeChatBotCardBlock): boolean => cardsOf(b).length > 0
  // When the bot last spoke: what it says next joins that bubble unless a time or "New" belongs
  // between the two.
  let spokeAt: number | null = null
  const apart = (at: number | null): boolean => {
    const before = spokeAt
    const { leftAt } = state
    return (
      before !== null &&
      at !== null &&
      (startsAfresh(before, at) || (leftAt != null && before <= leftAt && at > leftAt))
    )
  }
  const items: SimpleChatItem[] = []
  // Turns that already led to an offer, proven or not: only a turn's first can need no press.
  const offeredIn = new Set<string>()
  const ran = new Set(messages.flatMap((m) => (m.automationRun ? [m.automationRun.runId] : [])))
  for (const m of messages) {
    // Sub-agent rows share the session timeline; only the bot's own thread belongs here.
    if (agentJournalItemSubagentId(m) !== null) {
      continue
    }
    const failed = routineFailure(m, ran)
    if (failed !== null) {
      if (failed) {
        items.push({ kind: 'routine-failed', id: m.id, text: failed })
      }
    } else if (typedByChi(m)) {
      const t = words(m, hasCard)
      const pictures = m.blocks.flatMap((b) => (b.type === 'image-ref' && b.path ? [b.path] : []))
      const handover = readHandover(t)
      if (handover) {
        const to = handover.toBrain ? { toBrain: handover.toBrain } : {}
        items.push({ kind: 'handover', id: m.id, fromBrain: handover.fromBrain, ...to })
      } else if (t || pictures.length > 0) {
        const { text: said, paths } = readAttached(t)
        const { quote, text } = readReply(plainMentions(said))
        items.push({
          kind: 'from-me',
          id: m.id,
          text,
          ...(quote === null ? {} : { quote }),
          ...(pictures.length > 0 ? { pictures } : {}),
          ...(paths.length > 0 ? { files: paths } : {}),
          ...(m.unsent ? { unsent: true as const } : {})
        })
      }
    } else if (m.role === 'user') {
      // Only what another bot asked or answered is drawn; a worker's task, a relayed ask and
      // Orca's own notes to the bot stay out, as before.
      const said =
        m.from?.orchestration?.message === 'mail-notice' ? mailText(m.blocks, m.from) : ''
      if (m.unsent && isRestartNote(words(m, noCard))) {
        // Orca's own line about it is a system row, which this window never draws.
        items.push({ kind: 'not-resumed', id: m.id })
      } else if (m.from && said) {
        items.push({ kind: 'from-other-bot', id: m.id, botName: mailSender(m.from), text: said })
      }
    } else {
      const t = spoken(words(m, hasCard))
      const last = items.at(-1)
      if (t && m.role === 'assistant') {
        if (last?.kind === 'from-bot' && !apart(m.timestamp)) {
          last.text = `${last.text}\n\n${t}`
          if (m.timestamp !== null) {
            last.until = m.timestamp
          }
        } else {
          items.push({ kind: 'from-bot', id: m.id, text: t })
        }
        spokeAt = m.timestamp
      }
      // A card the simple window can't draw must not vanish: say so, and Chi opens Advanced.
      let madeBot = false
      m.blocks.forEach((b, index) => {
        if (b.type !== 'text') {
          return
        }
        const cards = cardsOf(b)
        for (const [n, card] of cards.entries()) {
          if (card.kind === 'botRequest') {
            items.push({
              kind: 'to-other-bot',
              // Its own key: the same status line can also carry a card the window can't draw.
              id: `${m.id}:${index}:to:${n}`,
              text: botRequestCardText(card.value)
            })
          } else if (card.kind === 'memoryUpdated') {
            items.push({
              kind: 'notes',
              id: `${m.id}:${index}:notes:${n}`,
              lines: notesLines(card.value)
            })
          } else if (card.kind === 'importPlan') {
            const id = `${m.id}:${index}:plan:${n}`
            for (const item of items) {
              if (item.kind === 'import-plan') {
                item.replaced = true
              }
            }
            items.push({
              kind: 'import-plan',
              id,
              messageId: m.id,
              plan: card.value,
              replaced: false
            })
          } else if (card.kind === 'importDone') {
            const text = botImportDoneText(onOneLine(card.value))
            items.push({ kind: 'import-done', id: `${m.id}:${index}:done:${n}`, text })
          } else if (isGoogleCard(card)) {
            items.push({
              kind: 'connect-google',
              id: `${m.id}:${index}:google:${n}`,
              messageId: m.id,
              card,
              line: b.text
            })
          } else if (card.kind === 'createOffer') {
            const turn = state.offerTurn?.(m.id, card.value.proposal.name) ?? null
            items.push({
              kind: 'make-bot',
              id: madeBot ? `${m.id}:${index}` : m.id,
              messageId: m.id,
              offer: card.value,
              askedByChi: turn?.byChi === true,
              firstInTurn: turn !== null && !offeredIn.has(turn.turnId)
            })
            if (turn !== null) {
              offeredIn.add(turn.turnId)
            }
            madeBot = true
            break
          }
        }
        if (cards.some((c) => !DRAWN.has(c.kind) && !isGoogleCard(c))) {
          items.push({ kind: 'needs-you', id: `${m.id}:${index}`, text: NEEDS_YOU_TEXT })
        }
      })
    }
  }
  if (state.working) {
    items.push(state.waitingForOk ? { kind: 'waiting-for-ok' } : { kind: 'working' })
  }
  if (state.stuck) {
    const why = askFirstWhy(state.stuckOn ?? '')
    items.push({ kind: 'stuck', ...(why ? { why } : {}) })
  }
  return items
}
