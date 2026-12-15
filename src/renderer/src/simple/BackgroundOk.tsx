import type { Bot } from './orca'
import { useBotStatus } from './use-bot-status'
import { useSimpleChat } from './use-simple-chat'

/** For a bot whose chat isn't the one on screen: when it is paused on an approval, reads its chat
 *  so what needs no press (design §4: mail to another bot, a list it only reads) goes through.
 *  Without it a hand-off would wait until Chi happened to open the other bot's chat.
 *  Anything else the bot asks stays waiting, behind its orange dot. Draws nothing. */
export function BackgroundOk({ bot }: { bot: Bot }): React.JSX.Element | null {
  const { waitingOnOk } = useBotStatus(bot)
  // Only the Home Chat, where mail lands (a look from another of its chats waits for Chi); and
  // only while paused, so a resting bot costs nothing.
  return waitingOnOk && bot.chatSessionId ? (
    <BackgroundOkSession bot={bot} sessionId={bot.chatSessionId} />
  ) : null
}

function BackgroundOkSession({ bot, sessionId }: { bot: Bot; sessionId: string }): null {
  // The hook answers what the rule lets through; its cards and items are for the open chat only.
  useSimpleChat(bot, sessionId)
  return null
}
