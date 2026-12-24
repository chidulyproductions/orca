import { useState } from 'react'
import { cn } from '../orca'
import type { AlwaysAllow } from './bot-rules'
import type { OkCard } from './ok-cards'
import { OpenAdvancedButton } from './OpenAdvancedButton'
import { QuestionCard } from './QuestionCard'
import type { Chosen } from './question-picks'

/** One thing a bot may not do before Chi says so. */
export function OkCardView({
  card,
  always,
  botName,
  held,
  onAnswer,
  onAlways
}: {
  card: OkCard
  /** Set when its exact command may be allowed for good. */
  always: AlwaysAllow | null
  botName: string
  /** The answer is on its way. */
  held: boolean
  onAnswer: (chosen: Chosen) => void
  onAlways: () => void
}): React.JSX.Element {
  const [shown, setShown] = useState(false)
  if (card.questions) {
    return (
      <QuestionCard cardId={card.id} questions={card.questions} held={held} onAnswer={onAnswer} />
    )
  }
  return (
    <div className="rounded-2xl border bg-card p-4" data-simple-ok-card>
      <div className="break-words text-[15px] font-medium">{card.text}</div>
      {card.warning && (
        <div className="mt-1 break-words text-sm text-destructive" data-simple-ok-warning>
          {card.warning}
        </div>
      )}
      {card.summary && (
        <div className="mt-2 whitespace-pre-wrap border-l-2 pl-3 text-[15px]">{card.summary}</div>
      )}
      {card.note && <div className="mt-2 text-xs text-muted-foreground">{card.note}</div>}
      {card.detail && (
        <button
          type="button"
          className="mt-1 text-xs text-muted-foreground hover:underline"
          onClick={() => setShown(!shown)}
        >
          {shown ? 'Hide details' : 'Show details'}
        </button>
      )}
      {card.detail && shown && (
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
            disabled={held}
            onClick={() => onAnswer(b.optionId)}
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
            disabled={held}
            onClick={onAlways}
            className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent disabled:opacity-50"
          >
            Always allow
          </button>
        )}
      </div>
      {always !== null && (
        <div className="mt-2 break-all text-xs text-muted-foreground">
          Always allow is for {botName} only, and only for exactly: <code>{always.command}</code>
        </div>
      )}
    </div>
  )
}
