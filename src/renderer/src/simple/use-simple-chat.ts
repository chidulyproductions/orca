import { useEffect, useMemo, useRef, useState } from 'react'
import {
  botRefKey,
  agentJournalItemSubagentId,
  agentSessionLatestFailureLine,
  botTarget,
  readBotHomeDir,
  useBotHome,
  useBots,
  useStructuredPromptResponseHold,
  useStructuredAgentSession,
  type Bot,
  type StructuredPromptItem
} from './orca'
import { useOwnFilesPageOpen } from './bot-screen'
import { currentBrain } from './brains'
import { linkedText, lookFirst, onceFor, staysChis } from './chat/before-answering'
import { mayAnswerRequest, noteRequestAnswered } from './chat/answered-requests'
import { alwaysFor, asksFirst, byChisRules, type AlwaysAllow } from './chat/bot-rules'
import { savedDrafts } from './chat/email-drafts'
import { freeBrainStop, refusedSend, type FreeStop } from './chat/free-limit'
import { isThisBot, mailFlowsWithoutOk, mailRecipient, receivedBotMail } from './chat/bot-mail-ok'
import { noPressAnswer } from './chat/no-press'
import { okCardOf, type MailNames, type OkCard } from './chat/ok-cards'
import { responseOf, type Chosen } from './chat/question-picks'
import { runningTools } from './chat/running-tools'
import { lastTurnStartedByChi, simplifyChat, type SimpleChatItem } from './chat/simplify-chat'
import { approvalTurnWords, offerTurnReader } from './chat/turn-by-chi'
import { whileWorking, type WhileWorking } from './chat/while-working'
import { arrivedMessages } from './chat/arrived-messages'
import { reportSimpleError } from './report-error'
import { allowAlways, rulesFor } from './simple-prefs'
import { readSimplePrefs, updateSimplePrefs, useSimplePrefsState } from './simple-prefs-store'
import { useChatSummary } from './use-chat-summary'
import { useServerName } from './use-computers'
import { useThisWindow } from './use-this-window'
import { messageSender, type SendMessage } from './chat/send-message'
import { pagingOf, type Paging } from './chat/older-messages'

// A card the window answered itself that is still there after this long is shown to Chi after all.
const UNANSWERED_AFTER_MS = 20_000

export function useSimpleChat(
  bot: Bot,
  sessionId: string,
  /** When Chi last looked at this chat, for the "New" line; the background has no use for it. */
  leftAt: number | null = null,
  /** In a group: every card is Chi's to press, whatever rules he has. The words that reach a bot
   *  there quote other bots, so nothing in them can be read as his asking. */
  asksAll = false
): WhileWorking & {
  items: SimpleChatItem[]
  /** Orca's own rows behind `items`, for when each was said. */
  messages: readonly { id: string; timestamp: number | null }[]
  /** For bringing in what was said before the part Orca opens with. */
  older: Paging
  /** What this chat itself runs on (a bot just switched may be on another); null until known. */
  agent: string | null
  /** The history's first read has come back (Orca's own 'ready'); before then `items` is empty. */
  historyLoaded: boolean
  /** The chat is loaded and up to date; until then nothing is done for Chi without a press. */
  caughtUp: boolean
  /** The cards Chi has to answer. What needs no press (design §4: mail under "Bots talking to each
   *  other", a list under "Looking without asking", a suggested bot under "Making a bot", its own
   *  files, to-dos and routines under "Ordinary work without asking") is answered here and never
   *  listed, unless that answer didn't go. */
  cards: {
    card: OkCard
    prompt: StructuredPromptItem
    /** Set when this card's exact command may be allowed for good. */
    always: AlwaysAllow | null
  }[]
  send: SendMessage
  seesPictures: boolean
  answer: (prompt: StructuredPromptItem, chosen: Chosen) => void
  /** Allows a card's exact command now, and for this bot from now on. */
  allowAlways: (prompt: StructuredPromptItem) => void
  /** True while this card's answer is on its way; its buttons stay disabled. */
  holds: (prompt: StructuredPromptItem) => boolean
  /** Set when a free brain can't go on; the chat offers to finish on Claude. */
  limit: { brainLabel: string; why: FreeStop } | null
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
  // The provider's own words, only when it sent text; never a stringified object.
  const failureText = typeof failure?.detail?.text === 'string' ? failure.detail.text : ''
  const { usageLimit, agent } = useChatSummary(bot, sessionId)
  const brain = currentBrain(bot)
  const stop = freeBrainStop({
    onFreeBrain: brain?.free === true,
    // A refusal for another reason (he pressed Stop) says nothing about why the last answer failed.
    failures: [
      chat.isWorking ? null : refusedSend(chat.submissions),
      failure && { kind: failure.kind, text: failureText }
    ],
    usageLimit
  })
  const historyLoaded = chat.status === 'ready'
  const messages = useMemo(
    () => arrivedMessages(chat.messages, chat.pending),
    [chat.messages, chat.pending]
  )
  const lastTurnByChi = useMemo(() => lastTurnStartedByChi(messages), [messages])
  const bots = useBots()
  const serverName = useServerName(bot)
  // Only a bot on Claude saves its files without a press: a free brain's rules file sits in the
  // same folder and its approvals name no tool.
  const ownHome = useBotHome(bot)
  const botHome = ownHome?.folderPath ?? null
  const notesHome = bot.agent === 'claude' ? botHome : null
  const received = useMemo(() => receivedBotMail(messages), [messages])
  const drafts = useMemo(() => savedDrafts(messages), [messages])
  const journal = chat.liveJournalItems
  const submissions = chat.submissions
  // Nothing is answered for Chi from a chat that is still loading or catching up: who opened the
  // turn, and what mail came in, are read from its rows.
  const caughtUp = historyLoaded && chat.readCurrent
  const here = useThisWindow(bot)
  const rulesKey = botRefKey(bot)
  const filesShown = useOwnFilesPageOpen()
  const rules = rulesFor(useSimplePrefsState(), rulesKey)
  const cards = useMemo(() => {
    const tools = runningTools(journal)
    const who = { self: { id: bot.id, hostId: bot.hostId }, bots }
    const names: MailNames = {
      recipient: (to) => mailRecipient(to, who)?.name ?? null,
      asker: (messageId) => received.get(messageId) ?? null,
      draft: (ref) => drafts.get(ref) ?? null
    }
    return chat.prompts.map((prompt) => {
      // A helper the bot started is not the bot: its writes stay Chi's to press, and what it asks
      // is never read from the bot's own running tools.
      const own = agentJournalItemSubagentId(prompt) === null
      const home = own ? notesHome : null
      const card = okCardOf(prompt, own ? tools : [], names, serverName ?? undefined, home, botHome)
      // A card that comes back at a new revision is a new ask.
      const key = `${prompt.itemId}:${prompt.revision}`
      const words = (): string | null => approvalTurnWords(prompt, journal, submissions, here)
      const turnByChi = (): boolean => words() !== null
      const flowsWith = noPressAnswer(
        card,
        caughtUp,
        (mail) =>
          mailFlowsWithoutOk(mail, {
            ...who,
            sessionId,
            received,
            turnByChi: turnByChi()
          }),
        turnByChi,
        (named) => isThisBot(named, who)
      )
      const once = onceFor(card, prompt)
      const used = once !== null && !mayAnswerRequest(sessionId, once, key)
      const goes = flowsWith !== null && !used && !staysChis(card, own, words, journal, filesShown)
      const always = alwaysFor(prompt, card, home)
      const answer = asksAll
        ? null
        : byChisRules(card, rules, goes ? flowsWith : null, caughtUp ? always : null)
      return { card, prompt, key, once, flowsWith: answer, always: asksAll ? null : always }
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
    drafts,
    here,
    serverName,
    botHome,
    notesHome,
    rules,
    asksAll,
    filesShown
  ])
  // What needs no press is answered once, here. One that didn't go (refused, failed, or still
  // waiting after a while) comes back as an ordinary card, so nothing is ever stuck behind a card
  // Chi can't see.
  const [notSent, setNotSent] = useState<ReadonlySet<string>>(() => new Set())
  // File and search cards whose file turned out to be a link, or behind one.
  const [linked, setLinked] = useState<ReadonlySet<string>>(() => new Set())
  // When each card was answered here.
  const tried = useRef(new Map<string, number>())
  // Cards given to Chi after all: a slow look at the disk never answers one already on screen.
  const given = useRef(new Set<string>())
  const respond = hold.respond
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = []
    for (const { card, prompt, key, once, flowsWith } of cards) {
      if (flowsWith === null) {
        continue
      }
      const failed = (): void => {
        given.current.add(key)
        setNotSent((keys) => (keys.has(key) ? keys : new Set([...keys, key])))
      }
      const answeredAt = tried.current.get(key)
      if (answeredAt !== undefined) {
        // Still here: if it stays past the wait (the answer never settled, or went nowhere), show it.
        timers.push(setTimeout(failed, Math.max(0, answeredAt + UNANSWERED_AFTER_MS - Date.now())))
        continue
      }
      // Checked again here: two answers to one request can be waiting in the same render.
      if (once !== null) {
        if (!mayAnswerRequest(sessionId, once, key)) {
          failed()
          continue
        }
        noteRequestAnswered(sessionId, once, key)
      }
      tried.current.set(key, Date.now())
      timers.push(setTimeout(failed, UNANSWERED_AFTER_MS))
      const send = (): void => {
        if (given.current.has(key)) {
          return
        }
        // Read this moment: he may have ticked it while the window was looking at the disk.
        if (asksFirst(card, rulesFor(readSimplePrefs(), rulesKey))) {
          failed()
          return
        }
        void Promise.resolve(respond(prompt, { kind: 'option', optionId: flowsWith }))
          .then((result) => {
            if (result === null) {
              failed()
            }
          })
          .catch(failed)
      }
      const list = (folder: string): ReturnType<typeof readBotHomeDir> =>
        ownHome ? readBotHomeDir(ownHome, folder) : Promise.reject(new Error('no home'))
      const looked = lookFirst(card, bot, list)
      if (looked === null) {
        send()
        continue
      }
      void looked
        .then((fine) => {
          if (fine) {
            send()
            return
          }
          if (card.ownFile ?? card.ownFolders ?? card.search) {
            setLinked((keys) => new Set([...keys, key]))
          }
          failed()
        })
        .catch(failed)
    }
    return () => {
      for (const timer of timers) {
        clearTimeout(timer)
      }
    }
  }, [cards, respond, sessionId, ownHome, bot, rulesKey])
  const shown = useMemo(
    () =>
      cards
        .filter((c) => c.flowsWith === null || notSent.has(c.key))
        // Said plainly: "its own file" would be untrue of a file that is somewhere else.
        .map((c) =>
          linked.has(c.key) ? { ...c, card: { ...c.card, text: linkedText(c.card) } } : c
        ),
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
        stuckOn: failureText,
        waitingForOk,
        leftAt,
        offerTurn: offerTurnReader(drawn, submissions, here)
      }),
    [messages, chat.isWorking, stuck, failureText, waitingForOk, leftAt, drawn, submissions, here]
  )
  const answer: ReturnType<typeof useSimpleChat>['answer'] = (prompt, chosen) => {
    // His own press uses up the one that goes without: a second in the same go asks as well.
    const pressed = cards.find((c) => c.prompt === prompt)
    if (pressed && pressed.once !== null) {
      noteRequestAnswered(sessionId, pressed.once, pressed.key)
    }
    void Promise.resolve(hold.respond(prompt, responseOf(chosen)))
      .then((result) => {
        // null: Orca refused the answer (its admit()), and the hold has already been released.
        if (result === null) {
          reportSimpleError('send your answer')(new Error('answer refused'))
        }
      })
      .catch(reportSimpleError('send your answer'))
  }
  return {
    items,
    messages,
    older: pagingOf(chat),
    agent,
    ...whileWorking(chat),
    historyLoaded,
    caughtUp,
    cards: shown,
    ...messageSender(chat),
    holds: hold.holds,
    limit: stop && brain ? { brainLabel: brain.label, why: stop } : null,
    lastTurnByChi,
    answer,
    allowAlways: (prompt) => {
      const card = cards.find((c) => c.prompt === prompt)
      const allow = card?.always
      if (!card || !allow) {
        return
      }
      // Counted as answered before the rule is saved, or the rule would answer this card again.
      tried.current.set(card.key, Date.now())
      answer(prompt, allow.optionId)
      updateSimplePrefs((p) => allowAlways(p, rulesKey, allow.command))
    }
  }
}
