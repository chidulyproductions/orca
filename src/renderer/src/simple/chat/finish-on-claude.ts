import type { FreeStop } from './free-limit'
import type { SimpleChatItem } from './simplify-chat'
import type { WaitingMessage } from './waiting-messages'

const clip = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max)}…` : text

/** "DeepSeek · free" → "DeepSeek": the plain name, as the limit card says it. */
export const shortBrainName = (label: string): string => label.replace(' · free', '')

// The handover's opening line is also how the chat recognises it later, after a reload too, to
// show a quiet line instead of a bubble from Chi: both sides use these, and are tested together.
const OPENING_START = 'I’m moving this over from '
const OPENING_END = { limit: ', which ran out for today.', gone: ', which is no longer offered.' }
const OPENING =
  /^I’m moving this over from (.+?), which (ran out for today|is no longer offered)\.(?:\s|$)/
// An ordinary switch from the bot's card (design §4, "A recap on every brain switch").
const SWITCH_START = 'I’ve switched this bot’s brain from '
const SWITCH_OPENING = /^I’ve switched this bot’s brain from (.+?) to (.+?)\.(?:\s|$)/

const ASK_FIRST =
  'Some of this may already be done. Before you redo anything, ask me what’s still needed.'
// After an ordinary switch nothing is owed: the new brain must not redo or start anything.
const WAIT =
  'There’s nothing new to do yet. Say in one line that you’re caught up, then wait for what I ask next.'

type Talk = Extract<SimpleChatItem, { kind: 'from-me' | 'from-bot' }>

/** Chi's words with what they answer, or "Do that one" would mean nothing to the new brain. */
const saidIn = (i: Talk): string =>
  i.kind === 'from-me' && i.quote ? `(answering “${i.quote}”) ${i.text}` : i.text

type HandoverInput = {
  items: readonly SimpleChatItem[]
  /** Messages of Chi's the bot never got: sent while it was busy, and refused as well. */
  waiting?: readonly Pick<WaitingMessage, 'id' | 'text' | 'quote'>[]
  botName: string
  fromBrain: string
  /** Set for an ordinary switch: the brain the bot is moving to. */
  toBrain?: string
  /** Why the free brain can't go on, without `toBrain`. */
  why?: FreeStop
  /** Chi's own message started the chat's last turn (not a routine, bot or relayed message). */
  lastTurnByChi: boolean
  maxItems?: number
  maxChars?: number
}

/** Chi's last message, when it is his and still waits for an answer: the new brain carries on with
 *  it. Without one it asks him first (or waits). */
function unanswered(talk: readonly Talk[], byChi: boolean): Talk | null {
  const last = talk.at(-1)
  return byChi && last?.kind === 'from-me' ? last : null
}

type Moved = Pick<HandoverInput, 'items' | 'waiting' | 'lastTurnByChi'>

const talkOf = ({ items, waiting = [] }: Moved): Talk[] => [
  ...items.filter((i): i is Talk => i.kind === 'from-me' || i.kind === 'from-bot'),
  ...waiting.map(({ id, text, quote }): Talk => ({
    kind: 'from-me',
    id,
    text,
    ...(quote ? { quote } : {})
  }))
]

const byChi = (input: Moved): boolean => input.lastTurnByChi || (input.waiting ?? []).length > 0

/** What Claude gets when it takes over: a recap and Chi's last message to carry on with, a recap and
 *  the word to ask him first, or nothing, when there was no talk. */
export function bringsAlong(input: Moved): 'message' | 'recap' | 'nothing' {
  const talk = talkOf(input)
  return talk.length === 0 ? 'nothing' : unanswered(talk, byChi(input)) ? 'message' : 'recap'
}

/** What the new brain gets when a bot changes brains: a short recap, then what to do next. Sent
 *  when a free brain runs out (design §4, "offers to finish the task on Claude") and, with
 *  `toBrain`, on an ordinary switch from the bot's card. The new brain is told to carry on with
 *  Chi's last message only when Chi started the last turn and the bot hadn't answered it yet.
 *  Otherwise the recap includes everything up to now, and the new brain is told to ask before
 *  redoing anything (a brain that ran out mid-task) or just to wait (an ordinary switch). */
export function handoverMessage(input: HandoverInput): string | null {
  const talk = talkOf(input)
  if (talk.length === 0) {
    return null
  }
  const last = unanswered(talk, byChi(input))
  const recap = (last ? talk.slice(0, -1) : talk).slice(-(input.maxItems ?? 6))
  const max = input.maxChars ?? 600
  const lines = recap.map(
    (i) => `${i.kind === 'from-me' ? 'Me' : input.botName}: ${clip(saidIn(i), max)}`
  )
  const from = shortBrainName(input.fromBrain)
  const opening =
    input.toBrain === undefined
      ? `${OPENING_START}${from}${OPENING_END[input.why ?? 'limit']}`
      : `${SWITCH_START}${from} to ${shortBrainName(input.toBrain)}.`
  const where = lines.length > 0 ? ` Here’s where we were:\n\n${lines.join('\n')}` : ''
  const otherwise = input.toBrain === undefined ? ASK_FIRST : WAIT
  const next = last ? `Please carry on with: ${saidIn(last)}` : otherwise
  return `${opening}${where}\n\n${next}`
}

/** The brains a handover message names (`toBrain` null: a free brain ran out, or is `gone`, and
 *  Claude took over), or null when the text isn't a handover. */
export function readHandover(
  text: string
): { fromBrain: string; toBrain: string | null; gone?: true } | null {
  const stopped = OPENING.exec(text)
  if (stopped?.[1]) {
    const gone = stopped[2] === 'is no longer offered' ? { gone: true as const } : {}
    return { fromBrain: stopped[1], toBrain: null, ...gone }
  }
  const switched = SWITCH_OPENING.exec(text)
  return switched?.[1] && switched[2] ? { fromBrain: switched[1], toBrain: switched[2] } : null
}

/** A handover waiting for the new chat a brain switch opens. */
export type PendingHandover = { fromSession: string; text: string; at: number }

// A switch opens its new chat within seconds; a recap still waiting after this is for a chat that
// never opened, and must not land in some later one.
const HANDOVER_KEEP_MS = 5 * 60_000

/** The handover is sent once, and only into the new chat the brain switch made. */
export function takeHandover(
  pending: PendingHandover | undefined,
  sessionId: string,
  now: number = Date.now()
): string | null {
  return pending && pending.fromSession !== sessionId && now - pending.at <= HANDOVER_KEEP_MS
    ? pending.text
    : null
}
