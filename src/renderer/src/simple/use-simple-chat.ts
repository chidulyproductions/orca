import { useEffect, useMemo, useState } from 'react'
import {
  agentSessionLatestFailureLine,
  botTarget,
  openBotChat,
  useStructuredPromptResponseHold,
  useStructuredAgentSession,
  type Bot,
  type StructuredPromptItem
} from './orca'
import { okCardOf, type OkCard } from './chat/ok-cards'
import { simplifyChat, type SimpleChatItem } from './chat/simplify-chat'
import { reportSimpleError } from './report-error'

/** The bot's Home Chat id; opens it once if the host hasn't made one yet. A failed open is shown,
 *  with a retry, never left as "Opening chat…" forever (CEO review). */
export function useBotSessionId(bot: Bot): {
  id: string | null
  failed: boolean
  retry: () => void
} {
  const [opened, setOpened] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  // Orca rebuilds bot objects on every refresh; depending on `bot` itself would re-open the chat
  // again and again while there's no chat id, so the effect keys on the two fields a ref needs.
  useEffect(() => {
    if (bot.chatSessionId) {
      return
    }
    let live = true
    setFailed(false)
    openBotChat({ hostId: bot.hostId, id: bot.id })
      .then((id) => {
        if (live) {
          setOpened(id)
        }
      })
      .catch((error: unknown) => {
        reportSimpleError('open this chat')(error)
        if (live) {
          setFailed(true)
        }
      })
    return () => {
      live = false
    }
  }, [bot.hostId, bot.id, bot.chatSessionId, attempt])
  return {
    id: bot.chatSessionId ?? opened,
    failed,
    retry: () => setAttempt((n) => n + 1)
  }
}

export function useSimpleChat(
  bot: Bot,
  sessionId: string
): {
  items: SimpleChatItem[]
  /** The history's first read has come back (Orca's own 'ready'); before then `items` is empty. */
  historyLoaded: boolean
  cards: { card: OkCard; prompt: StructuredPromptItem }[]
  send: (text: string) => boolean
  answer: (prompt: StructuredPromptItem, optionId: string) => void
  /** True while this card's answer is on its way; its buttons stay disabled. */
  holds: (prompt: StructuredPromptItem) => boolean
} {
  // Mounted bare, as Orca's BotGroupSessionReader does: no chat-pane wrappers needed.
  const chat = useStructuredAgentSession({
    sessionId,
    agent: bot.agent,
    target: botTarget(bot),
    isVisible: true,
    queueFollowUps: true
  })
  // Holds a card's buttons from the press until Orca refuses or fails; an accepted answer stays held
  // until the host retires the card, so a double-click can't answer twice.
  const hold = useStructuredPromptResponseHold(chat.respond)
  // A failed turn after the last good one, and nothing running now: the bot is stuck.
  const stuck = !chat.isWorking && agentSessionLatestFailureLine(chat.journalItems).line !== null
  const items = useMemo(
    () => simplifyChat(chat.messages, { working: chat.isWorking, stuck }),
    [chat.messages, chat.isWorking, stuck]
  )
  const cards = useMemo(
    () => chat.prompts.map((prompt) => ({ card: okCardOf(prompt), prompt })),
    [chat.prompts]
  )
  return {
    items,
    historyLoaded: chat.status === 'ready',
    cards,
    send: (text) => chat.send(text) !== false,
    holds: hold.holds,
    answer: (prompt, optionId) => {
      void Promise.resolve(hold.respond(prompt, { kind: 'option', optionId }))
        .then((result) => {
          // null: Orca refused the answer (its admit()), and the hold has already been released.
          if (result === null) {
            reportSimpleError('send your answer')(new Error('answer refused'))
          }
        })
        .catch(reportSimpleError('send your answer'))
    }
  }
}
