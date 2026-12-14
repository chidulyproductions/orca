import type { SimpleChatItem } from './simplify-chat'

const clip = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max)}…` : text

/** What Claude gets when a free brain runs out (design §4, "offers to finish the task on Claude"):
 *  a short recap of the talk before Chi's last message, then that message. */
export function handoverMessage(input: {
  items: readonly SimpleChatItem[]
  botName: string
  fromBrain: string
  maxItems?: number
  maxChars?: number
}): string | null {
  const talk = input.items.filter(
    (i): i is Extract<SimpleChatItem, { kind: 'from-me' | 'from-bot' }> =>
      i.kind === 'from-me' || i.kind === 'from-bot'
  )
  const lastAt = talk.map((i) => i.kind).lastIndexOf('from-me')
  const last = talk[lastAt]
  if (!last) {
    return null
  }
  const before = talk.slice(0, lastAt).slice(-(input.maxItems ?? 6))
  if (before.length === 0) {
    return last.text
  }
  const max = input.maxChars ?? 600
  const lines = before.map(
    (i) => `${i.kind === 'from-me' ? 'Me' : input.botName}: ${clip(i.text, max)}`
  )
  return (
    `I’m moving this over from ${input.fromBrain}, which ran out for today. Here’s where we were:\n\n` +
    `${lines.join('\n')}\n\nPlease carry on with: ${last.text}`
  )
}

/** The handover is sent once, and only into the new chat the brain switch made. */
export function takeHandover(
  pending: { fromSession: string; text: string } | undefined,
  sessionId: string
): string | null {
  return pending && pending.fromSession !== sessionId ? pending.text : null
}
