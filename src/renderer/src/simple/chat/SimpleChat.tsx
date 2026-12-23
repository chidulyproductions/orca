import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  NativeChatBotKickoffContext,
  botRefKey,
  cn,
  openBotChat,
  type Bot,
  type NativeChatBotKickoffView
} from '../orca'
import { BRAINS } from '../brains'
import { reportSimpleError } from '../report-error'
import { updateSimplePrefs } from '../simple-prefs-store'
import { turnOffRoutine, useRoutineCards } from '../use-bot-routines'
import { LiveFace } from '../LiveFace'
import { useAskRules } from '../use-ask-rules'
import { useOffline, useServerName } from '../use-computers'
import { switchBrain } from '../switch-brain'
import { useBotSessionId } from '../use-bot-session-id'
import { useSimpleChat } from '../use-simple-chat'
import { AskRulesLine } from './AskRulesLine'
import { ChatItem } from './ChatItem'
import { Composer } from './Composer'
import { WaitingMessages } from './WaitingMessages'
import { giveBack, setDraft, type Unsent } from './drafts'
import { handoverMessage, takeHandover } from './finish-on-claude'
import { offerRecap, pendingHandover } from './switch-recap'
import { arrivedSince, arrivedWhileOpen } from './make-bot-mode'
import { OpenAdvancedButton } from './OpenAdvancedButton'
import { RoutineCard } from './RoutineCard'
import { routineCardId, type RoutineCardData } from './routine-cards'
import { newestOf, useStickToBottom } from './stick-to-bottom'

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
        {/* The header drags the window, which would swallow the hover. */}
        <LiveFace bot={bot} color={color} size={32} className="[-webkit-app-region:no-drag]" />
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
          color={color}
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
  color,
  sessionId,
  onSelectBot
}: {
  bot: Bot
  color: string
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
  const botKey = botRefKey(bot)
  const offline = useOffline(bot)
  const asks = useAskRules(bot, chat.agent, offline === null)
  const asksFirst = asks.state === 'ready'
  const maySend = asksFirst && offline === null
  const chatSend = chat.send
  // Nothing is sent to a bot that may not ask first; the words stay in the box. Words that didn't
  // go come back to this bot's box, whichever chat is open by then.
  const sendOrGiveBack = useCallback(
    (text: string) => asksFirst && chatSend(text, (why) => giveBack(botKey, text, why)),
    [asksFirst, chatSend, botKey]
  )
  const kickoff = useMemo<NativeChatBotKickoffView>(
    () => ({
      live: false,
      bot,
      sessionId,
      firstScreen: null,
      firstKickoffId: null,
      send: (text) => Promise.resolve(sendOrGiveBack(text)),
      sendBlockedReason: () => undefined
    }),
    [bot, sessionId, sendOrGiveBack]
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
  const serverName = useServerName(bot)
  useEffect(() => {
    // Waits for the server and the ask-first check: the recap keeps for 5 minutes (switch-recap.ts).
    const text = offline || !asksFirst ? null : takeHandover(pendingHandover.get(botKey), sessionId)
    const lost = (why: Unsent): void => {
      if (why === 'returned') {
        reportSimpleError('bring the recap along')(new Error('recap not delivered'))
      }
    }
    if (text && chat.send(text, lost)) {
      pendingHandover.delete(botKey)
    }
  }, [botKey, sessionId, chat, offline, asksFirst])
  // What a brain switch from the bot's card recaps: this chat's talk, as it stands at the switch.
  const { items, lastTurnByChi } = chat
  useEffect(
    () => offerRecap(botKey, () => ({ sessionId, items, lastTurnByChi })),
    [botKey, sessionId, items, lastTurnByChi]
  )
  const [shown, setShown] = useState<string | null>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const { cards: routineCardsShown, routines } = useRoutineCards(bot)
  const seen = (id: string): void =>
    updateSimplePrefs((p) => ({ ...p, seenRoutines: [...new Set([...p.seenRoutines, id])] }))
  const change = (card: RoutineCardData): void => {
    seen(card.id)
    setDraft(botKey, `Change the routine “${card.name}”: `)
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
  // Follows the newest message only while the bottom is in view: reading back is never pulled down.
  const scrollBox = useRef<HTMLDivElement>(null)
  const messages = useRef<HTMLDivElement>(null)
  const stick = useStickToBottom(
    scrollBox,
    messages,
    newestOf({ items: chat.items, routines: routineCardsShown.map((card) => card.id) })
  )
  // A card the bot is stopped on is announced for as long as the reader is away from the bottom.
  const stoppedOnYou = chat.cards.length > 0 || showLimit
  const submit = (text: string): boolean => {
    const taken = sendOrGiveBack(text)
    if (taken) {
      setSentHere(true)
      // A message just sent is always brought into view.
      stick.follow()
    }
    return taken
  }
  return (
    <NativeChatBotKickoffContext.Provider value={kickoff}>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-6 py-5"
          ref={scrollBox}
          onScroll={stick.onScroll}
          data-simple-chat-scroll
        >
          <div ref={messages} className="mx-auto flex max-w-[720px] flex-col gap-3">
            {chat.items
              // The limit card takes the place of the "got stuck" line.
              .filter((item) => !(showLimit && item.kind === 'stuck'))
              .map((item) => (
                <ChatItem
                  key={'id' in item ? item.id : item.kind}
                  item={item}
                  bot={bot}
                  color={color}
                  caughtUp={chat.caughtUp}
                  maySend={maySend}
                  sessionId={sessionId}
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
            <WaitingMessages
              waiting={chat.waiting}
              botName={bot.name}
              sendNow={maySend && chat.cards.length === 0 ? chat.sendNow : null}
              sendingStops={chat.sendingStops}
              remove={chat.remove}
            />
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
            {chat.cards.map(({ card, prompt, always }) => (
              <div key={card.id} className="rounded-2xl border bg-card p-4" data-simple-ok-card>
                <div className="break-words text-[15px] font-medium">{card.text}</div>
                {card.warning && (
                  <div className="mt-1 break-words text-sm text-destructive" data-simple-ok-warning>
                    {card.warning}
                  </div>
                )}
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
                  {always !== null && (
                    <button
                      type="button"
                      disabled={chat.holds(prompt)}
                      onClick={() => chat.allowAlways(prompt)}
                      className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent disabled:opacity-50"
                    >
                      Always allow
                    </button>
                  )}
                </div>
                {always !== null && (
                  <div className="mt-2 break-all text-xs text-muted-foreground">
                    Always allow is for {bot.name} only, and only for exactly:{' '}
                    <code>{always.command}</code>
                  </div>
                )}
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
          </div>
        </div>
        {!stick.following && (stoppedOnYou || stick.arrived) && (
          <button
            type="button"
            // Keeps the typing place in the message box.
            onMouseDown={(event) => event.preventDefault()}
            onClick={stick.follow}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border bg-card px-4 py-1.5 text-sm font-medium shadow-md hover:bg-accent"
            data-simple-jump
          >
            {stoppedOnYou ? 'Needs you ↓' : 'New messages ↓'}
          </button>
        )}
      </div>
      {!offline && (
        <AskRulesLine
          state={asks.state}
          retry={() => {
            // A switch whose new chat never opened: this opens it.
            if (chat.agent !== null && chat.agent !== bot.agent) {
              openBotChat(bot).catch(reportSimpleError('open the new chat'))
            }
            asks.retry()
          }}
        />
      )}
      <Composer
        boxRef={composer}
        draftKey={botKey}
        botName={bot.name}
        serverName={serverName}
        offline={offline}
        send={submit}
        stop={offline ? null : chat.stop}
      />
    </NativeChatBotKickoffContext.Provider>
  )
}
