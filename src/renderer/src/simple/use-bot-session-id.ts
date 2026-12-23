import { useEffect, useState } from 'react'
import { openBotChat, type Bot } from './orca'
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
