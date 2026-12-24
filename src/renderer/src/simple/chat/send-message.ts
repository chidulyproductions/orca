import { readBots, type useStructuredAgentSession } from '../orca'
import { attachedTo, messageWith, putBack, takeAttached } from './attached'
import { giveBack, UNSENT, type Unsent } from './drafts'
import { mentionable, namedBots } from './mentions'
import { answering, setAnswering, withReply } from './reply'

/** False when Orca wouldn't take the message. `onUnsent` is called later, up to 30 s on, when one it
 *  took didn't arrive or may not have: the words are the caller's to keep, since Orca would otherwise
 *  put them in the Advanced window's own box, where Chi can't see them. */
export type SendMessage = (
  text: string,
  onUnsent: (why: Unsent) => void,
  pictures?: readonly { path: string; previewUri: string }[]
) => boolean

type Session = Pick<ReturnType<typeof useStructuredAgentSession>, 'send' | 'acceptsImages'>

/** `seesPictures`: the bot's brain can look at pictures; another is given their names. */
export const messageSender = (chat: Session): { send: SendMessage; seesPictures: boolean } => ({
  seesPictures: chat.acceptsImages !== false,
  send: (text, onUnsent, pictures = []) =>
    chat.send(text, pictures, {
      callerKeepsText: true,
      onSettled: (outcome) => {
        if (outcome === 'returned' || outcome === 'unconfirmed') {
          onUnsent(outcome)
        }
      }
    }) !== false
})

// Not a path, such as /Volumes/Music.
const COMMAND = /^\s*\/[a-z][\w:-]*(?:\s|$)/i

/** Sends the box's words with the files waiting beside them. What doesn't go comes back to the same
 *  bot's box, words and files both, whichever chat is open by then. */
export function sendWithFiles(
  botKey: string,
  text: string,
  { send, seesPictures }: ReturnType<typeof messageSender>
): boolean {
  const { files } = attachedTo(botKey)
  // A quoted line ahead of it would make a slash command mere words.
  const answered = COMMAND.test(text) ? null : answering(botKey)
  const said = answered === null ? text : withReply(text, answered)
  const { text: words, pictures } = messageWith(
    COMMAND.test(text) ? said : namedBots(said, mentionable(readBots(), botKey), readBots()),
    files,
    seesPictures
  )
  const comeBack = (why: Unsent): void => {
    // An empty box keeps no reason, so files sent without words carry it themselves.
    if (text.trim()) {
      const now = answering(botKey)
      // Chi is answering something else by now: these words keep their own quote with them.
      giveBack(botKey, answered === null || now === null || now === answered ? text : said, why)
    }
    if (answered !== null && answering(botKey) === null) {
      setAnswering(botKey, answered)
    }
    putBack(botKey, files, text.trim() ? null : UNSENT[why])
  }
  const taken = send(words, comeBack, pictures)
  if (taken) {
    takeAttached(botKey)
    setAnswering(botKey, null)
  }
  return taken
}
