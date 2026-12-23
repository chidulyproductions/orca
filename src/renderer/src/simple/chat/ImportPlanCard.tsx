import { useState } from 'react'
import { botImportAnswer, useNativeChatOffer, type BotImportPlan } from '../orca'

type Item = BotImportPlan['items'][number] & { index: number }
type Group = Item['group']

const GROUPS: readonly { group: Group; title: (app: string) => string }[] = [
  { group: 'comes', title: () => 'Comes over' },
  { group: 'changed', title: () => 'Comes over with changes' },
  { group: 'already', title: () => 'Already here' },
  { group: 'stays', title: (app) => `Stays in ${app}` }
]
const canCome = (group: Group): boolean => group === 'comes' || group === 'changed'

/** What a bot plans to bring over from another app: a tick for each thing Chi can leave out. The
 *  answer goes through Orca, once for every window, and Advanced shows the same one. */
export function ImportPlanCard({
  plan,
  cardId,
  caughtUp
}: {
  plan: BotImportPlan
  /** Orca's id for this card's answer: the message it came in. */
  cardId: string
  caughtUp: boolean
}): React.JSX.Element {
  const answering = useNativeChatOffer(plan.botId, cardId)
  const [unticked, setUnticked] = useState<ReadonlySet<number>>(() => new Set())
  const items: Item[] = plan.items.map((item, index) => ({ ...item, index }))
  const bringable = items.filter((item) => canCome(item.group))
  const { sent } = answering
  const leftOut = sent
    ? new Set(bringable.map((i) => i.index).filter((index) => !sent.includes(String(index))))
    : unticked
  const chosen = bringable.filter((item) => !leftOut.has(item.index))
  const toggle = (index: number): void => {
    const next = new Set(unticked)
    if (!next.delete(index)) {
      next.add(index)
    }
    setUnticked(next)
  }
  return (
    <div className="rounded-2xl border bg-card p-4" data-simple-import-plan>
      <div className="break-words text-[15px] font-medium">
        {plan.again
          ? `Bring what’s new with ${plan.name} over from ${plan.app}?`
          : `Bring ${plan.name} over from ${plan.app}?`}
      </div>
      {GROUPS.map(({ group, title }) => {
        const entries = items.filter((item) => item.group === group)
        return entries.length === 0 ? null : (
          <div key={group} className="mt-3">
            <div className="text-xs font-medium text-muted-foreground">{title(plan.app)}</div>
            {entries.map((item) => (
              <label key={item.index} className="mt-2 flex items-start gap-2.5">
                {canCome(group) && (
                  <input
                    type="checkbox"
                    className="mt-1 size-4 shrink-0"
                    checked={!leftOut.has(item.index)}
                    disabled={sent !== null}
                    onChange={() => toggle(item.index)}
                  />
                )}
                <span className="min-w-0 break-words">
                  <span className="block text-[15px]">{item.what}</span>
                  <span className="block text-xs text-muted-foreground">{item.why}</span>
                </span>
              </label>
            ))}
          </div>
        )
      })}
      <div className="mt-3 text-xs text-muted-foreground">
        {sent ? `You asked to bring ${chosen.length} over.` : 'Keys and logins are never copied.'}
      </div>
      {sent === null && (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            disabled={chosen.length === 0 || !caughtUp}
            onClick={() =>
              answering.send(
                botImportAnswer(plan, leftOut),
                chosen.map((item) => String(item.index))
              )
            }
            className="rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {`Bring ${chosen.length} over`}
          </button>
          {!answering.dismissed && (
            <button
              type="button"
              disabled={!caughtUp}
              onClick={answering.dismiss}
              className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent disabled:opacity-50"
            >
              Not now
            </button>
          )}
        </div>
      )}
    </div>
  )
}
