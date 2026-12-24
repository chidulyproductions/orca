/** A free brain is out of today's messages: carry on with Claude, or wait. */
export function LimitCard({
  botName,
  brainLabel,
  switching,
  onFinish,
  onWait
}: {
  botName: string
  brainLabel: string
  switching: boolean
  onFinish: () => void
  onWait: () => void
}): React.JSX.Element {
  return (
    <div className="rounded-2xl border bg-card p-4" data-simple-limit-card>
      <div className="text-[15px] font-medium">
        {botName} used up today’s free {brainLabel.replace(' · free', '')} messages. Finish on
        Claude?
      </div>
      <div className="mt-1 text-xs text-muted-foreground">
        Claude starts a fresh chat with a short recap and your last message.
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={switching}
          onClick={onFinish}
          className="rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          Finish on Claude
        </button>
        <button
          type="button"
          onClick={onWait}
          className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent"
        >
          Wait till tomorrow
        </button>
      </div>
    </div>
  )
}
