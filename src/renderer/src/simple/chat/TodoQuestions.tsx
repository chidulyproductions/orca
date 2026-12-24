import { useEffect, useState } from 'react'
import {
  BOTS_ITEM_COMMENT_QUESTION_ID_RUNTIME_CAPABILITY,
  BOTS_ITEM_COMMENT_REQUEST_ID_RUNTIME_CAPABILITY,
  botHostTakes,
  commentOnBotItem,
  useBotItems,
  useListedBotItemsNeedingOwner,
  type AgentSessionQuestionAnswer,
  type Bot,
  type BotItem
} from '../orca'
import { reportSimpleError } from '../report-error'
import { QuestionCard } from './QuestionCard'
import { todoAnswer, todoContext, todoQuestions, waitingForChi } from './todo-questions'

// A timer takes no more; a longer wait is started again.
const LONGEST_WAIT_MS = 24 * 60 * 60_000
// The host takes no longer id.
const REQUEST_ID_MAX = 128

const keyOf = (item: BotItem): string => `${item.uid}:${item.question?.eventId ?? item.lastEventId}`

/** The bot's to-dos that wait for an answer from Chi: what its orange dot stands for. */
export function TodoQuestions({ bot }: { bot: Bot }): React.JSX.Element | null {
  // The list is read only while the bot says something waits.
  const waits = (useListedBotItemsNeedingOwner(bot) ?? 0) > 0
  // Answered here: gone at once, unless the bot asks again. By the question, not the to-do.
  const [answered, setAnswered] = useState<ReadonlySet<string>>(new Set())
  const send = (item: BotItem, answers: AgentSessionQuestionAnswer[]): void => {
    const key = keyOf(item)
    const text = todoAnswer(item, answers)
    setAnswered((keys) => new Set([...keys, key]))
    // An older server refuses what it doesn't know. The same words sent again are one answer;
    // other words are another.
    const requestId = botHostTakes(bot, BOTS_ITEM_COMMENT_REQUEST_ID_RUNTIME_CAPABILITY)
      ? `${key}:${text}`.slice(0, REQUEST_ID_MAX)
      : undefined
    const questionId = botHostTakes(bot, BOTS_ITEM_COMMENT_QUESTION_ID_RUNTIME_CAPABILITY)
      ? item.question?.eventId
      : undefined
    commentOnBotItem(bot, item.uid, text, [], requestId, questionId).catch((error: unknown) => {
      setAnswered((keys) => new Set([...keys].filter((each) => each !== key)))
      reportSimpleError('send your answer')(error)
    })
  }
  return waits ? <Waiting bot={bot} answered={answered} onAnswer={send} /> : null
}

function Waiting({
  bot,
  answered,
  onAnswer
}: {
  bot: Bot
  answered: ReadonlySet<string>
  onAnswer: (item: BotItem, answers: AgentSessionQuestionAnswer[]) => void
}): React.JSX.Element | null {
  const { read, landed } = useBotItems(bot)
  const [now, setNow] = useState(() => Date.now())
  // A to-do put off until later comes up by itself, when its time is there.
  const next = Math.min(
    ...(read?.items ?? []).map((item) => item.snoozedUntil ?? 0).filter((until) => until > now)
  )
  useEffect(() => {
    if (next === Infinity) {
      return
    }
    const wait = Math.min(Math.max(0, next - Date.now()), LONGEST_WAIT_MS)
    const timer = setTimeout(() => setNow(Date.now()), wait)
    return () => clearTimeout(timer)
  }, [next, now])
  // Until the first read lands, the list is an old one: its questions may be answered by now.
  if (!landed || !read) {
    return null
  }
  return (
    <>
      {waitingForChi(read.items, now)
        .filter((item) => !answered.has(keyOf(item)))
        .map((item) => {
          const context = todoContext(item)
          return (
            <div key={keyOf(item)} className="flex flex-col gap-1" data-simple-todo-question>
              <div className="text-sm text-muted-foreground">
                To-do {item.number}, “{item.title}”, waits for you
              </div>
              {context && <div className="mb-1 whitespace-pre-wrap text-[15px]">{context}</div>}
              <QuestionCard
                cardId={keyOf(item)}
                questions={todoQuestions(item)}
                held={false}
                onAnswer={(answers) => onAnswer(item, answers)}
              />
            </div>
          )
        })}
    </>
  )
}
