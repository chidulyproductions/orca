import type { FreeStop } from './free-limit'
import { shortBrainName } from './finish-on-claude'

/** A free brain is out of today's messages, or its model was taken away: carry on with Claude, or
 *  leave it. */
export function LimitCard({
  botName,
  limit: { brainLabel, why },
  carriesOn,
  switching,
  onFinish,
  onWait
}: {
  botName: string
  limit: { brainLabel: string; why: FreeStop }
  /** Claude goes on with Chi's last message; else it asks him first. */
  carriesOn: boolean
  switching: boolean
  onFinish: () => void
  onWait: () => void
}): React.JSX.Element {
  const brain = shortBrainName(brainLabel)
  return (
    <div className="rounded-2xl border bg-card p-4" data-simple-limit-card>
      <div className="text-[15px] font-medium">
        {why === 'gone'
          ? `${botName} can’t answer: the free ${brain} model it uses is no longer offered. Carry on with Claude?`
          : `${botName} used up today’s free ${brain} messages. Finish on Claude?`}
      </div>
      <div className="mt-1 text-xs text-muted-foreground">
        {carriesOn
          ? 'Claude starts a fresh chat with a short recap and your last message.'
          : 'Claude starts a fresh chat with a short recap, and asks you what’s still needed.'}
        {why === 'gone' && ' Or pick another brain on the bot’s card.'}
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={switching}
          onClick={onFinish}
          className="rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {why === 'gone' ? 'Carry on with Claude' : 'Finish on Claude'}
        </button>
        <button
          type="button"
          onClick={onWait}
          className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent"
        >
          {why === 'gone' ? 'Not now' : 'Wait till tomorrow'}
        </button>
      </div>
    </div>
  )
}
