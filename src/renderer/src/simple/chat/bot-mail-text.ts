import type { NativeChatMessage } from '../orca'

type Blocks = NativeChatMessage['blocks']
type From = NativeChatMessage['from']
type Range = readonly [number, number] | undefined

const slice = (text: string, range: Range): string => {
  if (!range) {
    return ''
  }
  const [start, end] = range
  const ok = Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && end >= start
  return ok && end <= text.length ? text.slice(start, end).trim() : ''
}

/** What a mail's payload says it is. Orca marks a bot's request and a bot's answer there; mail
 *  with neither is Orca's own bookkeeping for the receiving agent ("its chat is waiting for its
 *  owner…", seen live 2026-12-14), which is not for people. */
function mailKind(payload: string): 'request' | 'answer' | null {
  if (!payload) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(payload)
    if (typeof parsed !== 'object' || parsed === null) {
      return null
    }
    // The mail's own payload keys (orchestration-peer-mail-params.ts), not a chat card's fields.
    const keys = Object.keys(parsed)
    return keys.includes('botRequest') ? 'request' : keys.includes('botAnswer') ? 'answer' : null
  } catch {
    return null
  }
}

/** One piece of mail in a notice, read out of Orca's envelope by its own ranges. */
export type BotMail = {
  messageId: string
  /** The sender's address, as the notice's `senders` list names it. */
  from: string
  kind: 'request' | 'answer' | null
  subject: string
  body: string
}

/** Every mail a notice carries. Empty for anything that is not an orchestration mail notice. */
export function readBotMail(blocks: Blocks, from: From): BotMail[] {
  const only = blocks.length === 1 ? blocks[0] : undefined
  if (from?.orchestration?.message !== 'mail-notice' || only?.type !== 'text') {
    return []
  }
  const text = only.text
  return from.orchestration.messages.map((mail) => ({
    messageId: mail.messageId,
    from: mail.from,
    kind: mailKind(slice(text, mail.content?.payload)),
    subject: slice(text, mail.content?.subject),
    body: slice(text, mail.content?.body)
  }))
}

/** The words another bot sent, out of Orca's mail envelope: what it asked (subject, then body), or
 *  its answer (the body alone, since the subject only repeats the question). Empty when the mail
 *  holds nothing a bot said to this one. */
export function botMailText(blocks: Blocks, from: From): string {
  const parts = readBotMail(blocks, from).map(({ kind, subject, body }) => {
    if (kind === 'request') {
      // Bots often repeat the subject as the body (seen live): once is enough.
      return [subject, body === subject ? '' : body].filter(Boolean).join('\n\n')
    }
    return kind === 'answer' ? body || subject : ''
  })
  return parts.filter(Boolean).join('\n\n')
}

/** Who mail from other bots is from, as Orca named them when it wrote; null when it had no name. */
export function mailSender(from: NonNullable<NativeChatMessage['from']>): string | null {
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
