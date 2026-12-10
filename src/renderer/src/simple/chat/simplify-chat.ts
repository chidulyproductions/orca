import { agentJournalItemSubagentId } from '../../../../shared/agent-session/journal/agent-session-journal-producer'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'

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

/** "Just the answer": my messages and the bot's words; tools, reasoning and system rows never show.
 *  `working` / `stuck` are computed by the caller (the structured session's `isWorking` is not the
 *  same as its `status`, whose 'error' only means the history read failed). */
export function simplifyChat(
  messages: readonly NativeChatMessage[],
  state: { working: boolean; stuck: boolean }
): SimpleChatItem[] {
  const items: SimpleChatItem[] = []
  for (const m of messages) {
    // Sub-agent rows share the session timeline; only the bot's own thread belongs here.
    if (agentJournalItemSubagentId(m) !== null) {
      continue
    }
    // command: slash commands; from: agent-to-agent mail; asker: relayed from Slack/Discord etc.
    if (m.role === 'user' && !m.command && !m.from && !m.asker && !m.sentAs) {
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
  if (state.working) {
    items.push({ kind: 'working' })
  }
  if (state.stuck) {
    items.push({ kind: 'stuck' })
  }
  return items
}
