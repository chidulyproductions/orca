import { useState } from 'react'
import { toast } from 'sonner'
import {
  deleteAutomationForTarget,
  getAutomationTargetFromHostId,
  runAutomationNowForTarget,
  updateAutomationForTarget,
  useConfirmationDialog,
  type Automation,
  type Bot
} from './orca'
import { routineCardId } from './chat/routine-cards'
import { routineTime, timeUpdates, type RoutineTime } from './chat/routine-time'
import { inListOrder, routineWhen } from './chat/routine-words'
import { RoutineTimeBoxes } from './RoutineTimeBoxes'
import { reportSimpleError } from './report-error'
import { updateSimplePrefs } from './simple-prefs-store'
import { useBotRoutines } from './use-bot-routines'

const BUTTON = 'rounded-full border px-3 py-1 text-xs hover:bg-accent disabled:opacity-50'

/** A bot's routines and reminders: on or off, when each runs next, what it is told, run it now,
 *  change its instructions or its time, delete it. */
export function RoutinesSection({ bot }: { bot: Bot }): React.JSX.Element {
  const listed = useBotRoutines(bot)
  // What was just done here, until Orca's own list says the same: null is deleted.
  const [done, setDone] = useState<ReadonlyMap<string, Automation | null>>(() => new Map())
  const [doneOver, setDoneOver] = useState(listed)
  if (doneOver !== listed) {
    setDoneOver(listed)
    setDone(new Map())
  }
  const settle = (id: string, now: Automation | null): void => {
    setDone((map) => new Map([...map, [id, now]]))
    if (now) {
      // His own change is no news: without this the chat would show a "New routine" card for it.
      const seen = routineCardId(now)
      updateSimplePrefs((p) => ({ ...p, seenRoutines: [...new Set([...p.seenRoutines, seen])] }))
    }
  }
  const routines = inListOrder(
    (listed ?? []).flatMap((r) => {
      const now = done.get(r.id)
      return now === undefined ? [r] : (now ?? [])
    })
  )
  return (
    <details className="mt-2" data-simple-routines>
      <summary className="cursor-pointer text-xs text-muted-foreground">
        Routines and reminders{listed === null ? '' : ` (${routines.length})`}
      </summary>
      {routines.length === 0 && (
        <div className="mt-1 text-sm text-muted-foreground">
          {listed === null ? 'Looking…' : `None yet. Ask ${bot.name} for one.`}
        </div>
      )}
      {routines.map((r) => (
        <RoutineRow key={r.id} bot={bot} routine={r} onSettled={settle} />
      ))}
    </details>
  )
}

function RoutineRow({
  bot,
  routine,
  onSettled
}: {
  bot: Bot
  routine: Automation
  onSettled: (id: string, now: Automation | null) => void
}): React.JSX.Element {
  const confirm = useConfirmationDialog()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [started, setStarted] = useState(false)
  // Null until he types: the box then shows whatever Orca has.
  const [words, setWords] = useState<string | null>(null)
  // As with the words: null until he changes it.
  const [time, setTime] = useState<RoutineTime | null>(null)
  const saved = routineTime(routine, bot.hostId)
  const target = getAutomationTargetFromHostId(bot.hostId)
  const act = (doing: string, work: () => Promise<unknown>): void => {
    setBusy(true)
    work()
      .catch(reportSimpleError(doing))
      .finally(() => setBusy(false))
  }
  const change = (doing: string, updates: { enabled?: boolean; prompt?: string }): void =>
    act(doing, async () => {
      onSettled(routine.id, await updateAutomationForTarget(routine, updates, target))
      // Only what was saved is done with: words typed meanwhile, or not saved yet, stay.
      setWords((typed) => (typed === updates.prompt ? null : typed))
    })
  const saveTime = (): void =>
    act('change when it runs', async () => {
      if (!time) {
        return
      }
      const updates = timeUpdates(time, routine, Date.now())
      if (typeof updates === 'string') {
        toast.error(updates)
        return
      }
      onSettled(routine.id, await updateAutomationForTarget(routine, updates, target))
      setTime((typed) => (typed === time ? null : typed))
    })
  const remove = (): void =>
    act('delete the routine', async () => {
      const sure = await confirm({
        title: `Delete “${routine.name}”?`,
        description: 'It won’t run again. This can’t be undone.',
        confirmLabel: 'Delete routine',
        confirmVariant: 'destructive'
      })
      if (sure) {
        await deleteAutomationForTarget(routine, target)
        onSettled(routine.id, null)
      }
    })
  const changed = words !== null && words.trim() !== '' && words !== routine.prompt
  return (
    <div className="mt-2 rounded-xl border px-3 py-2" data-simple-routine={routine.id}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="min-w-0 flex-1 text-left"
        >
          <span className="block truncate text-sm font-medium">{routine.name}</span>
          <span className="block text-xs text-muted-foreground">{routineWhen(routine)}</span>
        </button>
        <input
          type="checkbox"
          role="switch"
          aria-label={`${routine.name} on`}
          className="size-4 shrink-0"
          checked={routine.enabled}
          disabled={busy}
          onChange={(event) =>
            change(event.target.checked ? 'turn on the routine' : 'turn off the routine', {
              enabled: event.target.checked
            })
          }
        />
      </div>
      {open && (
        <div className="mt-2">
          <textarea
            aria-label={`Instructions for ${routine.name}`}
            value={words ?? routine.prompt}
            onChange={(event) => setWords(event.target.value)}
            rows={4}
            className="w-full resize-y rounded-lg border bg-background p-2 text-sm"
          />
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {changed && (
              <button
                type="button"
                disabled={busy}
                onClick={() => change('save the instructions', { prompt: words })}
                className={BUTTON}
              >
                Save
              </button>
            )}
            <button
              type="button"
              disabled={busy || started}
              onClick={() =>
                act('run the routine', async () => {
                  await runAutomationNowForTarget(routine, target)
                  setStarted(true)
                })
              }
              className={BUTTON}
            >
              {started ? 'Started' : 'Run now'}
            </button>
            <button type="button" disabled={busy} onClick={remove} className={BUTTON}>
              Delete…
            </button>
          </div>
          {saved ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <RoutineTimeBoxes name={routine.name} time={time ?? saved} onTime={setTime} />
              {time !== null && JSON.stringify(time) !== JSON.stringify(saved) && (
                <button type="button" disabled={busy} onClick={saveTime} className={BUTTON}>
                  Save time
                </button>
              )}
            </div>
          ) : (
            <div className="mt-1 text-xs text-muted-foreground">
              To change when it runs, ask {bot.name}.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
