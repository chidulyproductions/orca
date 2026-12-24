import { projectStructuredAgentSessionMessages, type AgentJournalRenderItem } from './orca'
import { simplifyChat } from './chat/simplify-chat'

export type SearchCall = (method: string, params: Record<string, unknown>) => Promise<unknown>

type Hit = { itemId: string; occurrence: number; index: number }
type Found = { totalMatches: number; match: Hit | null }

/** Shorter than this matches nearly everything. */
export const MIN_SEARCH = 2
// Orca also searches what this window never shows, such as a routine's instructions.
const HIDDEN_TRIES = 40
const BEFORE = 30
const AFTER = 90

/** Without the marks for bold and code, and with a link's words but not its address. */
const plain = (text: string): string =>
  text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*`]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** What the chat shows of one stored message; '' when it shows nothing. */
function shownText(item: AgentJournalRenderItem): string {
  const messages = projectStructuredAgentSessionMessages([item], [], [])
  return simplifyChat(messages, { working: false, stuck: false, waitingForOk: false })
    .flatMap((each) => ('text' in each && each.kind !== 'needs-you' ? [each.text] : []))
    .join(' ')
}

/** The words around the match, on one line. */
export function snippetOf(text: string, query: string): string {
  const line = plain(text)
  const at = line.toLowerCase().indexOf(query.toLowerCase())
  const wanted = Math.max(0, at - BEFORE)
  // Back to the start of a word.
  const from = wanted === 0 ? 0 : line.lastIndexOf(' ', wanted) + 1
  const to = Math.max(at, 0) + query.length + AFTER
  return `${from > 0 ? '…' : ''}${line.slice(from, to)}${to < line.length ? '…' : ''}`
}

/** The newest message on show in this chat that holds the words, cut to a line; null for none.
 *  The bot's own computer searches the whole chat, not only the part this window has loaded. */
export async function findInChat(
  call: SearchCall,
  sessionId: string,
  query: string,
  /** Nobody is waiting for the answer any more. */
  stopped: () => boolean = () => false
): Promise<string | null> {
  const find = (index?: number): Promise<Found> =>
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: agentSession.find answers NativeChatFindResult, which has these fields.
    call('agentSession.find', {
      sessionId,
      query,
      ...(index === undefined ? {} : { index })
    }) as Promise<Found>
  let index = (await find()).totalMatches - 1
  for (let tries = 0; index >= 0 && tries < HIDDEN_TRIES && !stopped(); tries += 1) {
    const { match } = await find(index)
    if (!match) {
      return null
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: agentSession.item answers this shape.
    const { item } = (await call('agentSession.item', {
      sessionId,
      itemId: match.itemId
    })) as { item: AgentJournalRenderItem | null }
    const text = item ? plain(shownText(item)) : ''
    if (text.toLowerCase().includes(query.toLowerCase())) {
      return snippetOf(text, query)
    }
    // Past every match in that same message.
    index = match.index - match.occurrence - 1
  }
  return null
}
