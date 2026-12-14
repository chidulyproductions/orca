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
    return 'botRequest' in parsed ? 'request' : 'botAnswer' in parsed ? 'answer' : null
  } catch {
    return null
  }
}

/** The words another bot sent, out of Orca's mail envelope: what it asked (subject, then body), or
 *  its answer (the body alone, since the subject only repeats the question). Empty when the mail
 *  holds nothing a bot said to this one. */
export function botMailText(blocks: Blocks, from: From): string {
  const only = blocks.length === 1 ? blocks[0] : undefined
  if (from?.orchestration?.message !== 'mail-notice' || only?.type !== 'text') {
    return ''
  }
  const text = only.text
  const parts: string[] = []
  for (const mail of from.orchestration.messages) {
    const kind = mailKind(slice(text, mail.content?.payload))
    const subject = slice(text, mail.content?.subject)
    const body = slice(text, mail.content?.body)
    if (kind === 'request') {
      // Bots often repeat the subject as the body (seen live): once is enough.
      parts.push([subject, body === subject ? '' : body].filter(Boolean).join('\n\n'))
    } else if (kind === 'answer') {
      parts.push(body || subject)
    }
  }
  return parts.filter(Boolean).join('\n\n')
}
