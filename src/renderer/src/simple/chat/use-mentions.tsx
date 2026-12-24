import { useState, type KeyboardEvent, type RefObject } from 'react'
import { BotIcon } from '../BotIcon'
import { cn, useBots, type Bot } from '../orca'
import { useBotFace } from '../use-bot-face'
import { setDraft } from './drafts'
import { botsMatching, mentionAt, mentionable } from './mentions'

const MOST = 6

/** Typing @ in the message box lists the bots; arrows and Enter (or a click) put one in. */
export function useMentions(
  botKey: string,
  text: string,
  boxRef: RefObject<HTMLTextAreaElement | null>,
  /** The bots of a group; in one bot's chat, the others it can be told about. */
  among?: readonly Bot[]
): {
  list: React.JSX.Element | null
  /** True when the key was the list's own. */
  onKey: (event: KeyboardEvent) => boolean
  /** Words were typed, up to here. */
  onTyped: (text: string, caret: number) => void
  /** The caret moved by itself: the list is only for a name being typed. */
  onMoved: (caret: number) => void
} {
  const bots = useBots()
  const [caret, setCaret] = useState<number | null>(null)
  const [chosen, setChosen] = useState(0)
  // The @ that was already answered, or closed with Esc.
  const [closedAt, setClosedAt] = useState<number | null>(null)
  const typed = caret === null ? null : mentionAt(text, caret)
  const found =
    typed && typed.start !== closedAt
      ? botsMatching(among ?? mentionable(bots, botKey), typed.query).slice(0, MOST)
      : []
  const at = Math.min(chosen, found.length - 1)
  const pick = (bot: Bot): void => {
    if (!typed || caret === null) {
      return
    }
    const upTo = `${text.slice(0, typed.start)}@${bot.name} `
    setDraft(botKey, upTo + text.slice(caret))
    setClosedAt(typed.start)
    setCaret(upTo.length)
    setChosen(0)
    const shownIn = boxRef.current?.ownerDocument.defaultView ?? window
    shownIn.requestAnimationFrame(() => {
      boxRef.current?.focus()
      boxRef.current?.setSelectionRange(upTo.length, upTo.length)
    })
  }
  return {
    onTyped: (words, now) => {
      setCaret(now)
      setChosen(0)
      // A new @, or the old one gone, starts over.
      if (closedAt !== null && (words[closedAt] !== '@' || now === closedAt + 1)) {
        setClosedAt(null)
      }
    },
    onMoved: (now) => {
      if (now !== caret) {
        setCaret(null)
      }
    },
    onKey: (event) => {
      const bot = found[at]
      if (!bot || event.shiftKey) {
        return false
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const step = event.key === 'ArrowDown' ? 1 : -1
        setChosen((at + step + found.length) % found.length)
      } else if (event.key === 'Enter' || event.key === 'Tab') {
        pick(bot)
      } else if (event.key === 'Escape') {
        setClosedAt(typed?.start ?? null)
      } else {
        return false
      }
      event.preventDefault()
      return true
    },
    list:
      found.length === 0 ? null : (
        <div
          role="listbox"
          aria-label="Bots"
          className="absolute bottom-full left-0 z-10 mb-2 w-72 rounded-2xl border bg-card p-1 shadow-md"
          data-simple-mentions
        >
          {found.map((bot, index) => (
            <button
              key={bot.id}
              type="button"
              role="option"
              aria-selected={index === at}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(bot)}
              className={cn(
                'flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-sm hover:bg-accent',
                index === at && 'bg-accent'
              )}
            >
              <Face bot={bot} />
              <span className="truncate">{bot.name}</span>
            </button>
          ))}
        </div>
      )
  }
}

function Face({ bot }: { bot: Bot }): React.JSX.Element {
  return <BotIcon color={bot.avatarColor ?? '#3b82f6'} size={24} {...useBotFace(bot)} />
}
