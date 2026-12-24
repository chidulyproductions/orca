import {
  botItemAnswersText,
  botItemPicksText,
  type AgentJournalQuestion,
  type AgentSessionQuestionAnswer,
  type BotItem
} from '../orca'

type Asked = NonNullable<BotItem['question']>

/** The bot's to-dos that wait for Chi, oldest first. One put off for later is out of sight till then. */
export const waitingForChi = (items: readonly BotItem[], now: number): BotItem[] =>
  items
    .filter((item) => item.status === 'needs_you' && (item.snoozedUntil ?? 0) <= now)
    .sort((a, b) => a.number - b.number)

const decisionsOf = (question: Asked | null): NonNullable<Asked['decisions']> =>
  question?.decisions ?? []

/** What the bot says before its decisions; null when that is all it says, or nothing. */
export function todoContext(item: Pick<BotItem, 'question'>): string | null {
  const [first] = decisionsOf(item.question)
  if (!item.question || !first) {
    return null
  }
  // One text holds both, the decisions last, numbered when there are several.
  const at = item.question.text.lastIndexOf(first.question)
  const before = at === -1 ? item.question.text : item.question.text.slice(0, at)
  return before.replace(/(?:^|\n)\s*1\.\s*$/, '').trim() || null
}

/** What a to-do asks, as the question card takes it: each decision with its quick replies, or just
 *  room for his words. Own words are always taken. */
export function todoQuestions(item: Pick<BotItem, 'question' | 'title'>): AgentJournalQuestion[] {
  const decisions = decisionsOf(item.question)
  if (decisions.length === 0) {
    const question = item.question?.text.trim() || item.title
    return [{ id: '0', question, multiSelect: false, options: [], freeTextQuestionId: '0' }]
  }
  return decisions.map((decision, at) => ({
    id: String(at),
    question: decision.question,
    multiSelect: decision.multi === true,
    options: decision.replies.map((reply) => ({
      id: reply.label,
      label: reply.recommended ? `${reply.label} (Recommended)` : reply.label,
      ...(reply.detail ? { description: reply.detail } : {})
    })),
    freeTextQuestionId: String(at)
  }))
}

/** His answers in the words Orca's own window would post, so the bot reads them the same way. */
export function todoAnswer(
  item: Pick<BotItem, 'question'>,
  answers: readonly AgentSessionQuestionAnswer[]
): string {
  const decisions = decisionsOf(item.question)
  const words = (at: number): string => {
    const answer = answers.find((each) => each.questionId === String(at))
    const replies = decisions[at]?.replies ?? []
    return answer ? botItemPicksText(replies, new Set(answer.optionIds), answer.other) : ''
  }
  return decisions.length === 0
    ? words(0)
    : botItemAnswersText(
        { body: '', decisions },
        decisions.map((_, at) => words(at))
      )
}
