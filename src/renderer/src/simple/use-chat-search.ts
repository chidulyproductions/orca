import { useEffect, useState } from 'react'
import { MIN_SEARCH, findInChat } from './chat-search'
import { botRefKey, botTarget, callStructuredAgentSession, type Bot } from './orca'

const TYPING_PAUSE_MS = 200

export type ChatHit = { key: string; snippet: string }
export type ChatHits = {
  /** In the list's order. */
  hits: ChatHit[]
  /** Every chat has answered. */
  done: boolean
  /** Some chat couldn't be searched, such as one on a server that can't be reached. */
  missed: boolean
}

// A line of the chat, null for nothing found, false for a chat that couldn't be searched.
type Said = string | null | false
type Answers = { query: string; byChat: ReadonlyMap<string, Said> }
type Chat = { line: string; key: string; hostId: Bot['hostId']; sessionId: string }

/** The bots whose own chat holds the words, as each chat answers: a slow server keeps nobody else
 *  waiting. Null while there is nothing to search for. */
export function useChatSearch(bots: readonly Bot[], typed: string): ChatHits | null {
  const query = typed.trim()
  const [answers, setAnswers] = useState<Answers | null>(null)
  // As text: Orca rebuilds the bot objects at every refresh, and only another bot or chat asks again.
  const lines = bots
    .flatMap((bot) =>
      bot.chatSessionId ? [JSON.stringify([bot.hostId, bot.id, bot.chatSessionId])] : []
    )
    .join('\n')
  useEffect(() => {
    if (query.length < MIN_SEARCH) {
      return undefined
    }
    let live = true
    const answer = (line: string, said: Said): void => {
      if (live) {
        setAnswers((last) => ({
          query,
          byChat: new Map([...(last?.query === query ? last.byChat : []), [line, said]])
        }))
      }
    }
    const timer = setTimeout(() => {
      for (const { line, hostId, sessionId } of chatsIn(lines)) {
        const target = botTarget({ hostId })
        findInChat(
          (method, params) => callStructuredAgentSession(target, method, params),
          sessionId,
          query,
          () => !live
        )
          .then((snippet) => answer(line, snippet))
          .catch(() => answer(line, false))
      }
    }, TYPING_PAUSE_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [lines, query])
  if (query.length < MIN_SEARCH) {
    return null
  }
  const byChat = answers?.query === query ? answers.byChat : new Map<string, Said>()
  const chats = chatsIn(lines)
  return {
    hits: chats.flatMap(({ line, key }) => {
      const snippet = byChat.get(line)
      return snippet ? [{ key, snippet }] : []
    }),
    done: chats.every(({ line }) => byChat.has(line)),
    missed: chats.some(({ line }) => byChat.get(line) === false)
  }
}

function chatsIn(lines: string): Chat[] {
  return lines
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [hostId, id, sessionId]: [Bot['hostId'], string, string] = JSON.parse(line)
      return { line, key: botRefKey({ hostId, id }), hostId, sessionId }
    })
}
