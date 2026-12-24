import type { NativeChatMessage } from '../orca'
import { readBotMailCommand } from './bot-mail-command'
import { commandOf } from './ok-cards'

/** The whole question behind a request, by its message id: the command that sent it holds the words,
 *  and what the command printed holds the id. Null when the chat doesn't show both. */
export function questionReader(
  messages: readonly NativeChatMessage[]
): (messageId: string | undefined) => string | null {
  // Worked out at the first request, once: most chats have none, and this runs as a reply streams in.
  let read: Map<string, string> | null = null
  return (messageId) => {
    read ??= questionsIn(messages)
    return messageId === undefined ? null : (read.get(messageId) ?? null)
  }
}

function questionsIn(messages: readonly NativeChatMessage[]): Map<string, string> {
  const sent = new Map<string, string>()
  const questions = new Map<string, string>()
  for (const block of messages.flatMap((m) => m.blocks)) {
    if (block.type === 'tool-call' && block.callId) {
      const mail = readBotMailCommand(commandOf(block.input) ?? '')
      if (mail?.kind === 'send') {
        sent.set(block.callId, mail.body ?? mail.subject)
      }
    } else if (block.type === 'tool-result' && block.callId) {
      const words = sent.get(block.callId)
      const id = /^messageId=([\w-]+)$/m.exec(block.output)?.[1]
      if (words !== undefined && id !== undefined) {
        questions.set(id, words)
      }
    }
  }
  return questions
}
