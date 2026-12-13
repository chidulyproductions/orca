import { useEffect, useRef, useState } from 'react'
import { BotItemMarkdown, cn, type Bot } from '../orca'
import { TOGGLE_ADVANCED_EVENT } from '../use-simple-prefs'
import { BotIcon } from '../BotIcon'
import { useBotSessionId, useSimpleChat } from '../use-simple-chat'

// A constant, not inline JSX text: the apostrophe trips react/no-unescaped-entities.
const COULDNT_OPEN = "Couldn't open this chat."

type Props = { bot: Bot; color: string; onOpenCard: () => void }

export function SimpleChat({ bot, color, onOpenCard }: Props): React.JSX.Element {
  const session = useBotSessionId(bot)
  const sessionId = session.id
  return (
    <section className="flex h-full min-w-0 flex-1 flex-col" data-simple-chat>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b px-5 [-webkit-app-region:drag]">
        <BotIcon color={color} size={32} />
        <button
          type="button"
          onClick={onOpenCard}
          className="truncate text-[16px] font-semibold hover:underline [-webkit-app-region:no-drag]"
        >
          {bot.name}
        </button>
      </header>
      {sessionId ? (
        <SimpleChatSession key={sessionId} bot={bot} sessionId={sessionId} />
      ) : session.failed ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
          {COULDNT_OPEN}
          <button
            type="button"
            onClick={session.retry}
            className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent"
          >
            Try again
          </button>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center text-muted-foreground">
          Opening chat…
        </div>
      )}
    </section>
  )
}

function SimpleChatSession({ bot, sessionId }: { bot: Bot; sessionId: string }): React.JSX.Element {
  const chat = useSimpleChat(bot, sessionId)
  const [draft, setDraft] = useState('')
  const [shown, setShown] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [chat.items, chat.cards])
  // A message that didn't go stays in the box with a visible reason, never silently (CEO review).
  const [notSent, setNotSent] = useState(false)
  const submit = (): void => {
    if (!draft.trim()) {
      return
    }
    if (chat.send(draft)) {
      setDraft('')
      setNotSent(false)
    } else {
      setNotSent(true)
    }
  }
  return (
    <>
      <div className="scrollbar-sleek flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto flex max-w-[720px] flex-col gap-3">
          {chat.items.map((item) =>
            item.kind === 'from-me' ? (
              <div
                key={item.id}
                className="ml-auto max-w-[80%] whitespace-pre-wrap rounded-2xl bg-accent px-4 py-2 text-[15px]"
              >
                {item.text}
              </div>
            ) : item.kind === 'from-bot' ? (
              <div key={item.id} className="max-w-[90%]">
                <BotItemMarkdown text={item.text} className="text-[15px] leading-[22px]" />
              </div>
            ) : item.kind === 'needs-you' ? (
              <div key={item.id} className="rounded-2xl border bg-card p-4" data-simple-ok-card>
                <div className="text-[15px] font-medium">{item.text}</div>
                <OpenAdvancedButton />
              </div>
            ) : item.kind === 'working' ? (
              <div key="working" className="text-sm text-muted-foreground">
                Working on it…
              </div>
            ) : (
              <div key="stuck" className="text-sm text-destructive">
                {bot.name} got stuck. Try asking again.
              </div>
            )
          )}
          {chat.cards.map(({ card, prompt }) => (
            <div key={card.id} className="rounded-2xl border bg-card p-4" data-simple-ok-card>
              <div className="text-[15px] font-medium">{card.text}</div>
              {card.detail && (
                <button
                  type="button"
                  className="mt-1 text-xs text-muted-foreground hover:underline"
                  onClick={() => setShown(shown === card.id ? null : card.id)}
                >
                  {shown === card.id ? 'Hide details' : 'Show details'}
                </button>
              )}
              {card.detail && shown === card.id && (
                <pre className="mt-2 whitespace-pre-wrap break-all rounded-lg bg-muted p-2 text-xs">
                  {card.detail}
                </pre>
              )}
              <div className="mt-3 flex gap-2">
                {card.openAdvanced && <OpenAdvancedButton />}
                {card.buttons.map((b) => (
                  <button
                    key={b.optionId}
                    type="button"
                    disabled={chat.holds(prompt)}
                    onClick={() => chat.answer(prompt, b.optionId)}
                    className={cn(
                      'rounded-full px-4 py-1.5 text-sm font-medium disabled:opacity-50',
                      b.primary ? 'bg-primary text-primary-foreground' : 'border hover:bg-accent'
                    )}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>
      </div>
      <div className="shrink-0 px-6 pb-5">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
          rows={2}
          placeholder={`Message ${bot.name}…`}
          className="mx-auto block w-full max-w-[720px] resize-none rounded-2xl border bg-background px-4 py-3 text-[15px] outline-none focus:ring-2 focus:ring-ring"
        />
        {notSent && (
          <div className="mx-auto mt-1 max-w-[720px] text-xs text-destructive">
            Not sent. Press Enter to try again.
          </div>
        )}
      </div>
    </>
  )
}

function OpenAdvancedButton(): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(TOGGLE_ADVANCED_EVENT))}
      className="mt-3 rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent"
    >
      Open Advanced
    </button>
  )
}
