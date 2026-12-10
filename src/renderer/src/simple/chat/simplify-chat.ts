import type {
  NativeChatMessage,
  NativeChatSessionStatus
} from '../../../../shared/native-chat/native-chat-types'

export type SimpleChatItem =
  | { kind: 'from-me'; id: string; text: string }
  | { kind: 'from-bot'; id: string; text: string }
  | { kind: 'working' }
  | { kind: 'stuck' }

function words(m: NativeChatMessage): string {
  return m.blocks
    .flatMap((b) => (b.type === 'text' && !b.failure && !b.providerFrame ? [b.text.trim()] : []))
    .filter(Boolean)
    .join('\n\n')
}

/** "Just the answer": my messages and the bot's words; tools, reasoning and system rows never show. */
export function simplifyChat(
  messages: readonly NativeChatMessage[],
  status: NativeChatSessionStatus
): SimpleChatItem[] {
  const items: SimpleChatItem[] = []
  for (const m of messages) {
    if (m.role === 'user' && !m.command && !m.from && !m.sentAs) {
      const t = words(m)
      if (t) {
        items.push({ kind: 'from-me', id: m.id, text: t })
      }
    } else if (m.role === 'assistant') {
      const t = words(m)
      if (!t) {
        continue
      }
      const last = items.at(-1)
      if (last?.kind === 'from-bot') {
        last.text = `${last.text}\n\n${t}`
      } else {
        items.push({ kind: 'from-bot', id: m.id, text: t })
      }
    }
  }
  if (status === 'working') {
    items.push({ kind: 'working' })
  }
  if (status === 'error') {
    items.push({ kind: 'stuck' })
  }
  return items
}
