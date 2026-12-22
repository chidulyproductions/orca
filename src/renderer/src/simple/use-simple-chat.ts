import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  LOCAL_EXECUTION_HOST_ID,
  agentJournalItemSubagentId,
  agentSessionLatestFailureLine,
  botTarget,
  getStructuredAgentSessionStatusFeed,
  openBotChat,
  readBotHomeDir,
  useBotHome,
  useBots,
  useStructuredPromptResponseHold,
  useStructuredAgentSession,
  type Bot,
  type StructuredPromptItem
} from './orca'
import { currentBrain } from './brains'
import { freeLimitHit } from './chat/free-limit'
import { mailFlowsWithoutOk, mailRecipient, receivedBotMail } from './chat/bot-mail-ok'
import { noPressAnswer } from './chat/no-press'
import { notesFileIsReal } from './chat/notes-links'
import { okCardOf, type MailNames, type OkCard, type RunningTool } from './chat/ok-cards'
import { lastTurnStartedByChi, simplifyChat, type SimpleChatItem } from './chat/simplify-chat'
import { approvalTurnByChi, offerTurnReader, type ThisWindow } from './chat/turn-by-chi'
import { waitingMessages, type WaitingMessage } from './chat/waiting-messages'
import { arrivedMessages } from './chat/arrived-messages'
import { reportSimpleError } from './report-error'
import { useMyDeviceId, useServerName } from './use-computers'
import type { Unsent } from './chat/drafts'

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

/** The status feed's usage-limit signal for this chat, read like use-bot-status.ts does. The
 *  summary object itself is the snapshot (the feed stores a new one on every update). */
function useUsageLimit(bot: Bot, sessionId: string): boolean {
  const feed = getStructuredAgentSessionStatusFeed(botTarget(bot))
  useEffect(() => feed.activate(), [feed])
  const summary = useSyncExternalStore(
    useCallback(
      (onChange: () => void) => feed.subscribeSession(sessionId, onChange),
      [feed, sessionId]
    ),
    () => feed.getSnapshot().get(sessionId)
  )
  return summary?.usageLimitContinue !== undefined
}

const LINKED_TEXT = 'Wants to write through a link that may lead outside its own folder'

// A card the window answered itself that is still there after this long is shown to Chi after all.
const UNANSWERED_AFTER_MS = 20_000

// One answer without a press per request, for as long as the window is open: the request's id (with
// its chat) and the card that used it. Shared by the open chat and the background watcher, so a bot
// can't answer the same request over and over, each answer waking the bot that asked.
const answeredRequests = new Map<string, string>()

function mayAnswerRequest(sessionId: string, messageId: string, cardKey: string): boolean {
  const used = answeredRequests.get(`${sessionId}:${messageId}`)
  return used === undefined || used === cardKey
}

function noteRequestAnswered(sessionId: string, messageId: string, cardKey: string): void {
  answeredRequests.set(`${sessionId}:${messageId}`, cardKey)
}

export function useSimpleChat(
  bot: Bot,
  sessionId: string
): {
  items: SimpleChatItem[]
  /** The history's first read has come back (Orca's own 'ready'); before then `items` is empty. */
  historyLoaded: boolean
  /** The chat is loaded and up to date; until then nothing is done for Chi without a press. */
  caughtUp: boolean
  /** The cards Chi has to answer. What needs no press (design §4: mail under "Bots talking to each
   *  other", a list under "Looking without asking", a suggested bot under "Making a bot", its own
   *  notes under "Saving its own notes without asking") is answered here and never listed, unless
   *  that answer didn't go. */
  cards: { card: OkCard; prompt: StructuredPromptItem }[]
  /** Chi's messages the bot hasn't been given yet, after everything in `items`. */
  waiting: WaitingMessage[]
  /** False when Orca wouldn't take the message. `onUnsent` is called later, up to 30 s on, when one
   *  it took didn't arrive or may not have: the words are the caller's to keep, since Orca would
   *  otherwise put them in the Advanced window's own box, where Chi can't see them. */
  send: (text: string, onUnsent: (why: Unsent) => void) => boolean
  answer: (prompt: StructuredPromptItem, optionId: string) => void
  /** True while this card's answer is on its way; its buttons stay disabled. */
  holds: (prompt: StructuredPromptItem) => boolean
  /** Set when a free brain is out of today's messages; the chat offers to finish on Claude. */
  limit: { brainLabel: string } | null
  /** Chi's own message started the last turn (not a routine, another bot or a relayed message). */
  lastTurnByChi: boolean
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
  const failure = chat.isWorking
    ? null
    : (agentSessionLatestFailureLine(chat.journalItems).line?.fact ?? null)
  const stuck = failure !== null
  const usageLimit = useUsageLimit(bot, sessionId)
  const brain = currentBrain(bot)
  const hit = freeLimitHit({
    onFreeBrain: brain?.free === true,
    failureKind: failure?.kind ?? null,
    // The provider's own words, only when it sent text; never a stringified object.
    failureText: typeof failure?.detail?.text === 'string' ? failure.detail.text : '',
    usageLimit
  })
  const historyLoaded = chat.status === 'ready'
  const messages = useMemo(
    () => arrivedMessages(chat.messages, chat.pending),
    [chat.messages, chat.pending]
  )
  const lastTurnByChi = useMemo(() => lastTurnStartedByChi(messages), [messages])
  const bots = useBots()
  const myDeviceId = useMyDeviceId(bot)
  const serverName = useServerName(bot)
  // Only a bot on Claude saves its notes without a press: a free brain's rules file sits in the
  // same folder and its approvals name no tool.
  const ownHome = useBotHome(bot)
  const botHome = ownHome?.folderPath ?? null
  const notesHome = bot.agent === 'claude' ? botHome : null
  const received = useMemo(() => receivedBotMail(messages), [messages])
  // The bot's own running tool calls (sub-agents' left out): what an OpenCode approval is for.
  const journal = chat.liveJournalItems
  const submissions = chat.submissions
  // Nothing is answered for Chi from a chat that is still loading or catching up: who opened the
  // turn, and what mail came in, are read from its rows.
  const caughtUp = historyLoaded && chat.readCurrent
  const here = useMemo<ThisWindow>(
    () =>
      bot.hostId === LOCAL_EXECUTION_HOST_ID ? { on: 'this-mac' } : { on: 'server', myDeviceId },
    [bot.hostId, myDeviceId]
  )
  const cards = useMemo(() => {
    const tools: RunningTool[] = journal.flatMap((item) =>
      item.body.kind === 'tool-call' &&
      item.body.state === 'running' &&
      agentJournalItemSubagentId(item) === null
        ? [{ name: item.body.name, input: item.body.input }]
        : []
    )
    const who = { self: { id: bot.id, hostId: bot.hostId }, bots }
    const names: MailNames = {
      recipient: (to) => mailRecipient(to, who)?.name ?? null,
      asker: (messageId) => received.get(messageId) ?? null
    }
    return chat.prompts.map((prompt) => {
      // A helper the bot started is not the bot: its writes stay Chi's to press, and what it asks
      // is never read from the bot's own running tools.
      const own = agentJournalItemSubagentId(prompt) === null
      const home = own ? notesHome : null
      const card = okCardOf(prompt, own ? tools : [], names, serverName ?? undefined, home, botHome)
      // A card that comes back at a new revision is a new ask.
      const key = `${prompt.itemId}:${prompt.revision}`
      const turnByChi = (): boolean => approvalTurnByChi(prompt, journal, submissions, here)
      const flowsWith = noPressAnswer(
        card,
        caughtUp,
        (mail) =>
          mailFlowsWithoutOk(mail, {
            ...who,
            sessionId,
            received,
            turnByChi: turnByChi()
          }) &&
          (mail.kind !== 'reply' || mayAnswerRequest(sessionId, mail.messageId, key)),
        turnByChi
      )
      return { card, prompt, key, flowsWith }
    })
  }, [
    chat.prompts,
    journal,
    submissions,
    caughtUp,
    sessionId,
    bot.id,
    bot.hostId,
    bots,
    received,
    here,
    serverName,
    botHome,
    notesHome
  ])
  // What needs no press is answered once, here. One that didn't go (refused, failed, or still
  // waiting after a while) comes back as an ordinary card, so nothing is ever stuck behind a card
  // Chi can't see.
  const [notSent, setNotSent] = useState<ReadonlySet<string>>(() => new Set())
  // Notes cards whose file turned out to be a link, or behind one.
  const [linked, setLinked] = useState<ReadonlySet<string>>(() => new Set())
  // When each card was answered here.
  const tried = useRef(new Map<string, number>())
  const respond = hold.respond
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = []
    for (const { card, prompt, key, flowsWith } of cards) {
      if (flowsWith === null) {
        continue
      }
      const failed = (): void =>
        setNotSent((keys) => (keys.has(key) ? keys : new Set([...keys, key])))
      const answeredAt = tried.current.get(key)
      if (answeredAt !== undefined) {
        // Still here: if it stays past the wait (the answer never settled, or went nowhere), show it.
        timers.push(setTimeout(failed, Math.max(0, answeredAt + UNANSWERED_AFTER_MS - Date.now())))
        continue
      }
      // Checked again here: two answers to one request can be waiting in the same render.
      if (card.mail?.kind === 'reply') {
        if (!mayAnswerRequest(sessionId, card.mail.messageId, key)) {
          failed()
          continue
        }
        noteRequestAnswered(sessionId, card.mail.messageId, key)
      }
      tried.current.set(key, Date.now())
      timers.push(setTimeout(failed, UNANSWERED_AFTER_MS))
      const send = (): void => {
        void Promise.resolve(respond(prompt, { kind: 'option', optionId: flowsWith }))
          .then((result) => {
            if (result === null) {
              failed()
            }
          })
          .catch(failed)
      }
      if (card.notes === undefined) {
        send()
        continue
      }
      // A notes file is looked at on the bot's disk first: a link there could lead anywhere.
      const list = (folder: string): ReturnType<typeof readBotHomeDir> =>
        ownHome ? readBotHomeDir(ownHome, folder) : Promise.reject(new Error('no home'))
      void notesFileIsReal(card.notes.file, list)
        .then((real) => {
          if (real) {
            send()
            return
          }
          setLinked((keys) => new Set([...keys, key]))
          failed()
        })
        .catch(failed)
    }
    return () => {
      for (const timer of timers) {
        clearTimeout(timer)
      }
    }
  }, [cards, respond, sessionId, ownHome])
  const shown = useMemo(
    () =>
      cards
        .filter((c) => c.flowsWith === null || notSent.has(c.key))
        // Said plainly: "save to its own notes" would be untrue of a file that is somewhere else.
        .map((c) => (linked.has(c.key) ? { ...c, card: { ...c.card, text: LINKED_TEXT } } : c)),
    [cards, notSent, linked]
  )
  const waitingForOk = shown.length > 0
  // The rows the messages on screen are drawn from.
  const drawn = chat.journalItems
  const items = useMemo(
    () =>
      simplifyChat(messages, {
        working: chat.isWorking,
        stuck,
        waitingForOk,
        offerTurn: offerTurnReader(drawn, submissions, here)
      }),
    [messages, chat.isWorking, stuck, waitingForOk, drawn, submissions, here]
  )
  return {
    items,
    waiting: waitingMessages(chat.queuedMessages.cards),
    historyLoaded,
    caughtUp,
    cards: shown,
    send: (text, onUnsent) =>
      chat.send(text, [], {
        callerKeepsText: true,
        onSettled: (outcome) => {
          if (outcome === 'returned' || outcome === 'unconfirmed') {
            onUnsent(outcome)
          }
        }
      }) !== false,
    holds: hold.holds,
    limit: hit && brain ? { brainLabel: brain.label } : null,
    lastTurnByChi,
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
