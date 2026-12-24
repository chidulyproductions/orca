import {
  agentSessionPromptQuestions,
  isValidAgentSessionQuestionAnswers,
  type AgentJournalQuestion,
  type AgentSessionPromptResponse,
  type AgentSessionQuestionAnswer
} from '../orca'

/** What a press on a card says: one of its buttons, or the answers to its questions. */
export type Chosen = string | AgentSessionQuestionAnswer[]

export const responseOf = (chosen: Chosen): AgentSessionPromptResponse =>
  typeof chosen === 'string'
    ? { kind: 'option', optionId: chosen }
    : { kind: 'answers', answers: chosen }

/** What Chi has chosen so far for one question. */
export type Picked = { optionIds: string[]; other: string }
/** By question id. */
export type Picks = Readonly<Record<string, Picked>>

type Question = AgentJournalQuestion

/** Untouched, a form's field holds the words it came with. */
export const pickedFor = (
  picks: Picks,
  { id, freeTextInput }: Pick<Question, 'id' | 'freeTextInput'>
): Picked => picks[id] ?? { optionIds: [], other: freeTextInput?.initialValue ?? '' }

/** A question that takes one answer keeps the last thing done: a press, or words. */
export function pickOption(picks: Picks, question: AgentJournalQuestion, optionId: string): Picks {
  const { optionIds, other } = pickedFor(picks, question)
  const on = optionIds.includes(optionId)
  const next = question.multiSelect
    ? {
        optionIds: on ? optionIds.filter((id) => id !== optionId) : [...optionIds, optionId],
        other
      }
    : { optionIds: on ? [] : [optionId], other: '' }
  return { ...picks, [question.id]: next }
}

export function typeOther(picks: Picks, question: AgentJournalQuestion, other: string): Picks {
  const { optionIds } = pickedFor(picks, question)
  const kept = question.multiSelect || !other.trim() ? optionIds : []
  return { ...picks, [question.id]: { optionIds: kept, other } }
}

function answerOf(picks: Picks, question: Question): AgentSessionQuestionAnswer {
  const { optionIds, other } = pickedFor(picks, question)
  // Only a field that takes a blank gets his words as they stand, or a date would keep its spaces.
  const blankGoes = question.freeTextInput?.allowEmpty === true && optionIds.length === 0
  const said = blankGoes ? other : other.trim()
  return {
    questionId: question.id,
    optionIds,
    ...(said || (blankGoes && question.freeTextQuestionId !== undefined) ? { other: said } : {})
  }
}

/** The answers in the form the bot takes them, or null while the bot can't do without one that is
 *  missing. `skips`: how many of the others would go unanswered. */
export function answersOf(
  questions: readonly Question[],
  picks: Picks
): { answers: AgentSessionQuestionAnswer[]; skips: number } | null {
  const answers = questions.map((question) => answerOf(picks, question))
  return isValidAgentSessionQuestionAnswers(questions, answers)
    ? {
        answers,
        skips: answers.filter((a) => a.optionIds.length === 0 && a.other === undefined).length
      }
    : null
}

/** What a question asks when it takes more than one press: several questions, or his own words. Null
 *  for one with only buttons; empty when one of them has nothing to press or type. */
export function askedQuestions(
  body: Parameters<typeof agentSessionPromptQuestions>[0]
): AgentJournalQuestion[] | null {
  if (!body.questions && body.freeTextQuestionId === undefined) {
    return null
  }
  const questions = agentSessionPromptQuestions(body)
  return questions.every((q) => q.options.length > 0 || q.freeTextQuestionId !== undefined)
    ? questions
    : []
}

// Half-made answers, so opening another chat doesn't lose them. Gone with the window.
const kept = new Map<string, Picks>()
export const keptPicks = (cardId: string): Picks => kept.get(cardId) ?? {}
export function keepPicks(cardId: string, picks: Picks): void {
  kept.set(cardId, picks)
}
export function dropPicks(cardId: string): void {
  kept.delete(cardId)
}
