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

// What Chi unticked, by card: kept outside the card, which goes away with its chat when Chi looks at
// another bot, or a choice would quietly turn back into "all of it".
const untickedIn = new Map<string, ReadonlySet<number>>()
const NONE: ReadonlySet<number> = new Set()

/** The plan with every name used once, since the answer tells the bot what to leave out by name. */
function namedApart(plan: BotImportPlan): Pick<BotImportPlan, 'items'> {
  const names = plan.items.map((item) => item.what)
  const twice = (what: string): boolean => names.indexOf(what) !== names.lastIndexOf(what)
  return {
    items: plan.items.map((item, index) =>
      twice(item.what) ? { ...item, what: `${item.what} (number ${index + 1}: ${item.why})` } : item
    )
  }
}

/** What a bot plans to bring over from another app: a tick for each thing Chi can leave out. The
 *  answer goes through Orca, once for every window, and Advanced shows the same one. */
export function ImportPlanCard({
  plan,
  cardId,
  caughtUp,
  replaced
}: {
  plan: BotImportPlan
  /** Orca's id for this card's answer: the message it came in. */
  cardId: string
  caughtUp: boolean
  /** The bot has shown a newer plan since: this one can't be answered any more. */
  replaced: boolean
}): React.JSX.Element {
  const answering = useNativeChatOffer(plan.botId, cardId)
  const key = `${plan.botId}:${cardId}`
  const [unticked, setUnticked] = useState(() => untickedIn.get(key) ?? NONE)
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
    untickedIn.set(key, next)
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
                    disabled={sent !== null || replaced}
                    onChange={() => toggle(item.index)}
                  />
                )}
                <span className="min-w-0 break-words">
                  <span className="block text-[15px]">
                    {item.what}
                    {item.to && <span className="text-muted-foreground"> → {item.to}</span>}
                  </span>
                  <span className="block text-xs text-muted-foreground">{item.why}</span>
                </span>
              </label>
            ))}
          </div>
        )
      })}
      <div className="mt-3 text-xs text-muted-foreground">
        {sent
          ? `You asked to bring ${chosen.length} over.`
          : replaced
            ? 'There is a newer plan below.'
            : 'Keys and logins are never copied.'}
      </div>
      {sent === null && !replaced && (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            disabled={chosen.length === 0 || !caughtUp}
            onClick={() =>
              answering.send(
                botImportAnswer(namedApart(plan), leftOut),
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
