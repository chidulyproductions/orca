import type { SimpleChatItem } from './simplify-chat'

const clip = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max)}…` : text

/** "DeepSeek · free" → "DeepSeek": the plain name, as the limit card says it. */
export const shortBrainName = (label: string): string => label.replace(' · free', '')

// The handover's opening line is also how the chat recognises it later, after a reload too, to
// show a quiet line instead of a bubble from Chi: both sides use these, and are tested together.
const OPENING_START = 'I’m moving this over from '
const OPENING_END = ', which ran out for today.'
const OPENING = /^I’m moving this over from (.+?), which ran out for today\.(?:\s|$)/

const ASK_FIRST =
  'Some of this may already be done. Before you redo anything, ask me what’s still needed.'

type Talk = Extract<SimpleChatItem, { kind: 'from-me' | 'from-bot' }>

/** What Claude gets when a free brain runs out (design §4, "offers to finish the task on Claude"):
 *  a short recap, then what to do next. Claude is told to carry on with Chi's last message only
 *  when Chi started the last turn and the bot hadn't answered it yet; otherwise (a routine ran
 *  out, or the bot already did some of it) the recap includes everything up to now and Claude is
 *  told to ask before redoing anything. */
export function handoverMessage(input: {
  items: readonly SimpleChatItem[]
  botName: string
  fromBrain: string
  /** Chi's own message started the chat's last turn (not a routine, bot or relayed message). */
  lastTurnByChi: boolean
  maxItems?: number
  maxChars?: number
}): string | null {
  const talk = input.items.filter((i): i is Talk => i.kind === 'from-me' || i.kind === 'from-bot')
  if (talk.length === 0) {
    return null
  }
  const lastAt = talk.map((i) => i.kind).lastIndexOf('from-me')
  const last = talk[lastAt]
  const carryOn = input.lastTurnByChi && last !== undefined && lastAt === talk.length - 1
  const recap = (carryOn ? talk.slice(0, lastAt) : talk).slice(-(input.maxItems ?? 6))
  const max = input.maxChars ?? 600
  const lines = recap.map(
    (i) => `${i.kind === 'from-me' ? 'Me' : input.botName}: ${clip(i.text, max)}`
  )
  const opening = `${OPENING_START}${shortBrainName(input.fromBrain)}${OPENING_END}`
  const where = lines.length > 0 ? ` Here’s where we were:\n\n${lines.join('\n')}` : ''
  const next = carryOn && last ? `Please carry on with: ${last.text}` : ASK_FIRST
  return `${opening}${where}\n\n${next}`
}

/** The brain a handover message names, or null when the text isn't a handover. */
export function readHandover(text: string): { fromBrain: string } | null {
  const match = OPENING.exec(text)
  return match?.[1] ? { fromBrain: match[1] } : null
}

/** The handover is sent once, and only into the new chat the brain switch made. */
export function takeHandover(
  pending: { fromSession: string; text: string } | undefined,
  sessionId: string
): string | null {
  return pending && pending.fromSession !== sessionId ? pending.text : null
}
