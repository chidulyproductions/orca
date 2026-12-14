import type { RoutineCardData } from './routine-cards'

type Props = {
  card: RoutineCardData
  onGotIt: () => void
  onChange: () => void
  onTurnOff: () => void
}

export function RoutineCard({ card, onGotIt, onChange, onTurnOff }: Props): React.JSX.Element {
  return (
    <div className="rounded-2xl border bg-card p-4" data-simple-routine-card>
      <div className="text-[15px] font-medium">{card.text}</div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={onGotIt}
          className="rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground"
        >
          Got it
        </button>
        <button
          type="button"
          onClick={onChange}
          className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent"
        >
          Change
        </button>
        <button
          type="button"
          onClick={onTurnOff}
          className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent"
        >
          Turn off
        </button>
      </div>
    </div>
  )
}
