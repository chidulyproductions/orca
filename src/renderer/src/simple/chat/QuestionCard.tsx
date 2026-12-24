import { useState } from 'react'
import {
  ImeInput,
  ImeTextarea,
  cn,
  nativeChatQuestionOptionLabel,
  type AgentJournalQuestion,
  type AgentSessionQuestionAnswer
} from '../orca'
import {
  answersOf,
  dropPicks,
  keepPicks,
  keptPicks,
  pickOption,
  pickedFor,
  typeOther,
  type Picks
} from './question-picks'

/** Something the bot asks Chi, with answers to press, or room for his own words. */
export function QuestionCard({
  cardId,
  questions,
  held,
  onAnswer
}: {
  cardId: string
  questions: readonly AgentJournalQuestion[]
  /** The answer is on its way. */
  held: boolean
  onAnswer: (answers: AgentSessionQuestionAnswer[]) => void
}): React.JSX.Element {
  const [picks, setPicks] = useState<Picks>(() => keptPicks(cardId))
  const change = (next: Picks): void => {
    keepPicks(cardId, next)
    setPicks(next)
  }
  const ready = answersOf(questions, picks)
  const send = (): void => {
    if (ready && !held) {
      dropPicks(cardId)
      onAnswer(ready.answers)
    }
  }
  // Enter never leaves a question out: that takes a press on the button, which says so.
  const sendWhole = (): void => {
    if (ready?.skips === 0) {
      send()
    }
  }
  return (
    <div
      className="flex flex-col gap-4 rounded-2xl border bg-card p-4"
      data-simple-ok-card
      data-simple-question
    >
      {questions.map((question) => (
        <fieldset key={question.id} disabled={held} className="flex flex-col gap-2">
          <legend className="mb-2 whitespace-pre-wrap break-words text-[15px] font-medium">
            {question.question}
          </legend>
          {question.multiSelect && (
            <div className="text-xs text-muted-foreground">Pick as many as you like.</div>
          )}
          {question.options.map((option) => {
            const { shown, recommended } = nativeChatQuestionOptionLabel(option.label)
            const on = pickedFor(picks, question).optionIds.includes(option.id)
            return (
              <button
                key={option.id}
                type="button"
                role={question.multiSelect ? 'checkbox' : 'radio'}
                aria-checked={on}
                onClick={() => change(pickOption(picks, question, option.id))}
                className={cn(
                  'rounded-xl border px-3 py-2 text-left text-sm disabled:opacity-50',
                  on ? 'border-primary bg-accent' : 'hover:bg-accent'
                )}
              >
                <span className="font-medium">{shown}</span>
                {recommended && (
                  <span className="ml-2 text-xs text-muted-foreground">Recommended</span>
                )}
                {option.description && (
                  <span className="mt-0.5 block text-muted-foreground">{option.description}</span>
                )}
                {option.preview && (
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-muted p-2 text-xs">
                    {option.preview}
                  </pre>
                )}
              </button>
            )
          })}
          {question.freeTextQuestionId !== undefined && (
            <OwnWords
              multiline={question.freeTextInput?.multiline === true}
              value={pickedFor(picks, question).other}
              onChange={(words) => change(typeOther(picks, question, words))}
              onEnter={sendWhole}
              placeholder={
                question.freeTextInput?.placeholder ??
                (question.options.length > 0 ? 'Or in your own words' : 'Your answer')
              }
              label={`Your own answer to: ${question.question}`}
            />
          )}
        </fieldset>
      ))}
      <button
        type="button"
        disabled={held || ready === null}
        onClick={send}
        className="self-start rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
      >
        {ready && ready.skips > 0 ? 'Answer, skip the rest' : 'Answer'}
      </button>
    </div>
  )
}

function OwnWords({
  multiline,
  value,
  onChange,
  onEnter,
  placeholder,
  label
}: {
  multiline: boolean
  value: string
  onChange: (words: string) => void
  onEnter: () => void
  placeholder: string
  label: string
}): React.JSX.Element {
  const look =
    'rounded-xl border bg-background px-3 py-2 text-sm outline-none focus-visible:border-primary'
  return multiline ? (
    <ImeTextarea
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      aria-label={label}
      rows={4}
      className={look}
    />
  ) : (
    <ImeInput
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          onEnter()
        }
      }}
      placeholder={placeholder}
      aria-label={label}
      className={look}
    />
  )
}
