import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BotItemMarkdown,
  NativeChatBotKickoffContext,
  botRefKey,
  cn,
  openBotChat,
  type Bot,
  type NativeChatBotKickoffView
} from '../orca'
import { BRAINS } from '../brains'
import { TOGGLE_ADVANCED_EVENT } from '../use-simple-prefs'
import { reportSimpleError } from '../report-error'
import { updateSimplePrefs } from '../simple-prefs-store'
import { turnOffRoutine, useRoutineCards } from '../use-bot-routines'
import { BotIcon } from '../BotIcon'
import { switchBrain } from '../switch-brain'
import { useBotSessionId, useSimpleChat } from '../use-simple-chat'
import { handoverMessage, takeHandover } from './finish-on-claude'
import { offerRecap, pendingHandover } from './switch-recap'
import { arrivedSince, arrivedWhileOpen } from './make-bot-mode'
import { MakeBotCard } from './MakeBotCard'
import { RoutineCard } from './RoutineCard'
import { routineCardId, type RoutineCardData } from './routine-cards'
import type { SimpleChatItem } from './simplify-chat'

// A constant, not inline JSX text: the apostrophe trips react/no-unescaped-entities.
const COULDNT_OPEN = "Couldn't open this chat."

type Props = {
  bot: Bot
  color: string
  onOpenCard: () => void
  /** Selects a bot by its ref key, such as one this chat just made. */
  onSelectBot: (key: string) => void
}

export function SimpleChat({ bot, color, onOpenCard, onSelectBot }: Props): React.JSX.Element {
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
        <SimpleChatSession
          key={sessionId}
          bot={bot}
          sessionId={sessionId}
          onSelectBot={onSelectBot}
        />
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

function SimpleChatSession({
  bot,
  sessionId,
  onSelectBot
}: {
  bot: Bot
  sessionId: string
  onSelectBot: (key: string) => void
}): React.JSX.Element {
  const chat = useSimpleChat(bot, sessionId)
  // The rows already there when the history first loaded, recorded once (set during render, as
  // React allows, so no ref is read or written). An offer among them is old: it never makes a bot
  // by surprise. An offer counts as arrived only with all three checks in arrivedWhileOpen, so
  // history reaching the list a render after 'ready' can't make an old offer look new.
  const [openedAt] = useState(() => Date.now())
  // Chi sent a message from this open chat; a reload or bot switch starts it false again.
  const [sentHere, setSentHere] = useState(false)
  const [loadedIds, setLoadedIds] = useState<ReadonlySet<string> | null>(null)
  if (loadedIds === null && chat.historyLoaded) {
    setLoadedIds(new Set(chat.items.flatMap((item) => ('id' in item ? [item.id] : []))))
  }
  const arrived = useMemo(
    () =>
      arrivedSince(
        chat.items.map((item) => ('id' in item ? item.id : undefined)),
        loadedIds
      ),
    [chat.items, loadedIds]
  )
  // Orca's offer answers (No thanks) read this chat's session and send through this context, as
  // NativeChatBotHomeScope gives it in Advanced.
  const chatSend = chat.send
  const kickoff = useMemo<NativeChatBotKickoffView>(
    () => ({
      live: false,
      bot,
      sessionId,
      firstScreen: null,
      firstKickoffId: null,
      send: (text) => Promise.resolve(chatSend(text)),
      sendBlockedReason: () => undefined
    }),
    [bot, sessionId, chatSend]
  )
  // "Wait till tomorrow" hides the limit card; it comes back if the bot is asked and fails again.
  const [waiting, setWaiting] = useState(false)
  if (waiting && !chat.limit) {
    setWaiting(false)
  }
  const [switching, setSwitching] = useState(false)
  const showLimit = chat.limit !== null && !waiting
  // Pressing the button is itself the confirmation: no confirm dialog. The handover (a recap, then
  // what to do next) goes to Claude once, into the fresh chat the switch makes (sent by the effect
  // below with the chat's own send, not submit: it isn't something Chi typed, and shows as a
  // quiet line, not his bubble).
  const finishOnClaude = (): void => {
    const claude = BRAINS.find((b) => b.id === 'claude')
    if (!claude || switching) {
      return
    }
    setSwitching(true)
    const key = botRefKey(bot)
    const text = handoverMessage({
      items: chat.items,
      botName: bot.name,
      fromBrain: chat.limit?.brainLabel ?? 'the free brain',
      lastTurnByChi: chat.lastTurnByChi
    })
    if (text) {
      pendingHandover.set(key, { fromSession: sessionId, text, at: Date.now() })
    }
    // Claude needs no rules file, so this switches straight away.
    switchBrain(bot, claude, null)
      // The new chat exists right away, so the handover has somewhere to go.
      .then(() => openBotChat(bot))
      .catch((error: unknown) => {
        pendingHandover.delete(key)
        setSwitching(false)
        reportSimpleError('switch to Claude')(error)
      })
  }
  useEffect(() => {
    const key = botRefKey(bot)
    const text = takeHandover(pendingHandover.get(key), sessionId)
    if (text && chat.send(text)) {
      pendingHandover.delete(key)
    }
  }, [bot, sessionId, chat])
  // What a brain switch from the bot's card recaps: this chat's talk, as it stands at the switch.
  const botKey = botRefKey(bot)
  const { items, lastTurnByChi } = chat
  useEffect(
    () => offerRecap(botKey, () => ({ sessionId, items, lastTurnByChi })),
    [botKey, sessionId, items, lastTurnByChi]
  )
  const [draft, setDraft] = useState('')
  const [shown, setShown] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const { cards: routineCardsShown, routines } = useRoutineCards(bot)
  const seen = (id: string): void =>
    updateSimplePrefs((p) => ({ ...p, seenRoutines: [...new Set([...p.seenRoutines, id])] }))
  const change = (card: RoutineCardData): void => {
    seen(card.id)
    setDraft(`Change the routine “${card.name}”: `)
    composer.current?.focus()
  }
  const turnOff = (card: RoutineCardData): void => {
    turnOffRoutine(bot, routines, card.routineId)
      .then((paused) => {
        // Pausing changes `enabled`, so the paused routine has a new card id: mark both seen, or
        // it would come back as a "new" card.
        seen(card.id)
        seen(routineCardId(paused))
      })
      .catch(reportSimpleError('turn off the routine'))
  }
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [chat.items, chat.cards, routineCardsShown, showLimit])
  // A message that didn't go stays in the box with a visible reason, never silently (CEO review).
  const [notSent, setNotSent] = useState(false)
  const submit = (): void => {
    if (!draft.trim()) {
      return
    }
    if (chat.send(draft)) {
      setDraft('')
      setNotSent(false)
      setSentHere(true)
    } else {
      setNotSent(true)
    }
  }
  return (
    <NativeChatBotKickoffContext.Provider value={kickoff}>
      <div className="scrollbar-sleek flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto flex max-w-[720px] flex-col gap-3">
          {chat.items
            // The limit card takes the place of the "got stuck" line.
            .filter((item) => !(showLimit && item.kind === 'stuck'))
            .map((item) => (
              <ChatItem
                key={'id' in item ? item.id : item.kind}
                item={item}
                bot={bot}
                arrived={
                  item.kind === 'make-bot' &&
                  arrivedWhileOpen({
                    rowArrived: arrived.has(item.id),
                    offeredAt: item.offer.offeredAt,
                    openedAt,
                    sentHere
                  })
                }
                onSelectBot={onSelectBot}
              />
            ))}
          {chat.limit && showLimit && (
            <div className="rounded-2xl border bg-card p-4" data-simple-limit-card>
              <div className="text-[15px] font-medium">
                {bot.name} used up today’s free {chat.limit.brainLabel.replace(' · free', '')}{' '}
                messages. Finish on Claude?
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                Claude starts a fresh chat with a short recap and your last message.
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={switching}
                  onClick={finishOnClaude}
                  className="rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
                >
                  Finish on Claude
                </button>
                <button
                  type="button"
                  onClick={() => setWaiting(true)}
                  className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent"
                >
                  Wait till tomorrow
                </button>
              </div>
            </div>
          )}
          {chat.cards.map(({ card, prompt }) => (
            <div key={card.id} className="rounded-2xl border bg-card p-4" data-simple-ok-card>
              <div className="text-[15px] font-medium">{card.text}</div>
              {card.summary && (
                <div className="mt-2 whitespace-pre-wrap border-l-2 pl-3 text-[15px]">
                  {card.summary}
                </div>
              )}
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
          {routineCardsShown.map((card) => (
            <RoutineCard
              key={card.id}
              card={card}
              onGotIt={() => seen(card.id)}
              onChange={() => change(card)}
              onTurnOff={() => turnOff(card)}
            />
          ))}
          <div ref={end} />
        </div>
      </div>
      <div className="shrink-0 px-6 pb-5">
        <textarea
          ref={composer}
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
    </NativeChatBotKickoffContext.Provider>
  )
}

/** One row of the chat. Every kind is drawn on purpose: the switch is exhaustive, so a new kind
 *  can't fall into another kind's look (such as "got stuck") by accident. */
function ChatItem({
  item,
  bot,
  arrived,
  onSelectBot
}: {
  item: SimpleChatItem
  bot: Bot
  arrived: boolean
  onSelectBot: (key: string) => void
}): React.JSX.Element {
  switch (item.kind) {
    case 'from-me':
      return (
        <div className="ml-auto max-w-[80%] whitespace-pre-wrap rounded-2xl bg-accent px-4 py-2 text-[15px]">
          {item.text}
        </div>
      )
    case 'from-bot':
      return (
        <div className="max-w-[90%]">
          <BotItemMarkdown text={item.text} className="text-[15px] leading-[22px]" />
        </div>
      )
    case 'make-bot':
      return (
        <MakeBotCard
          offer={item.offer}
          cardId={item.messageId}
          askedByChi={item.askedByChi}
          arrivedWhileOpen={arrived}
          firstInTurn={item.firstInTurn}
          proposer={bot}
          onOpen={onSelectBot}
        />
      )
    case 'from-other-bot':
      return (
        <div className="max-w-[90%] border-l-2 pl-3" data-simple-bot-mail="in">
          <div className="text-xs text-muted-foreground">From {item.botName ?? 'another bot'}</div>
          <BotItemMarkdown text={item.text} className="text-[15px] leading-[22px]" />
        </div>
      )
    case 'to-other-bot':
      return (
        <div className="text-sm text-muted-foreground" data-simple-bot-mail="out">
          {item.text}
        </div>
      )
    case 'needs-you':
      return (
        <div className="rounded-2xl border bg-card p-4" data-simple-ok-card>
          <div className="text-[15px] font-medium">{item.text}</div>
          <OpenAdvancedButton />
        </div>
      )
    case 'handover':
      return (
        <div className="text-sm text-muted-foreground" data-simple-handover>
          {item.toBrain
            ? `Switched from ${item.fromBrain} to ${item.toBrain}, with a recap.`
            : `Moved to Claude — ${item.fromBrain} ran out for today.`}
        </div>
      )
    case 'working':
      return <div className="text-sm text-muted-foreground">Working on it…</div>
    case 'waiting-for-ok':
      return <div className="text-sm text-muted-foreground">Waiting for your OK</div>
    case 'stuck':
      return <div className="text-sm text-destructive">{bot.name} got stuck. Try asking again.</div>
  }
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
