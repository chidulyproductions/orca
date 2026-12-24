import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  cn,
  useAppStore,
  useResetCountdownClock
} from './orca'
import { timeLabel } from './chat/time-marks'
import { OLD_AFTER_MS, limitEnds, planUsage, type PlanUsageShown } from './plan-usage'

const NEARLY_FULL = 90

/** Only what Orca has already read: this never asks for a new reading, since that opens the sign-in
 *  saved on this Mac. */
function usePlanUsage(): { usage: PlanUsageShown | null; now: number } {
  const reading = useAppStore((s) => s.rateLimits.claude)
  const readAt = reading?.updatedAt ?? null
  // Looks again as each limit ends, and when the reading turns old.
  const now = useResetCountdownClock(
    readAt === null
      ? []
      : [
          readAt + OLD_AFTER_MS + 1,
          ...[reading?.session, reading?.weekly, reading?.fableWeekly].map(
            (window) => window && limitEnds(window, readAt)
          )
        ]
  )
  return { usage: planUsage(reading, now), now }
}

/** How much of Chi's Claude plan is used, by his name. */
export function PlanUsage({ narrow }: { narrow: boolean }): React.JSX.Element | null {
  const { usage, now } = usePlanUsage()
  if (!usage) {
    return null
  }
  const fullest = usage.limits.reduce((a, b) => (b.used > a.used ? b : a))
  const numbers = usage.limits.map((l) => `${l.name} ${l.used}%`)
  const label = `Claude plan used: ${numbers.join(', ')}${usage.old ? `, as of ${timeLabel(usage.asOf, now)}` : ''}`
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          className={cn(
            'max-w-full truncate text-left text-xs tabular-nums hover:underline',
            fullest.used >= NEARLY_FULL ? 'text-destructive' : 'text-muted-foreground'
          )}
        >
          {narrow
            ? `${fullest.used}%${usage.old ? '?' : ''}`
            : usage.old
              ? `${fullest.name} ${fullest.used}%, ${timeLabel(usage.asOf, now)}`
              : numbers.slice(0, 2).join(' · ')}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-64">
        <div className="p-3">
          <div className="text-sm font-medium">Claude plan</div>
          <Limits usage={usage} now={now} />
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** The same on the settings page, which also says when nothing is known. */
export function PlanUsageDetails(): React.JSX.Element {
  const { usage, now } = usePlanUsage()
  return (
    <section>
      <h3 className="text-xs text-muted-foreground">Claude plan</h3>
      {usage ? (
        <Limits usage={usage} now={now} />
      ) : (
        <div className="mt-1 text-sm">Not known yet. It is read now and then while you work.</div>
      )}
    </section>
  )
}

function Limits({ usage, now }: { usage: PlanUsageShown; now: number }): React.JSX.Element {
  return (
    <>
      {usage.limits.map((limit) => (
        <div key={limit.name} className="mt-3 text-xs">
          <div className="flex justify-between">
            <span>{limit.name}</span>
            <span className="tabular-nums">{limit.used}% used</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                'h-full rounded-full',
                limit.used >= NEARLY_FULL ? 'bg-destructive' : 'bg-primary'
              )}
              style={{ width: `${limit.used}%` }}
            />
          </div>
          {limit.startsOver !== null && (
            <div className="mt-1 text-muted-foreground">
              Starts over {timeLabel(limit.startsOver, now)}
            </div>
          )}
        </div>
      ))}
      <div className="mt-3 text-xs text-muted-foreground">As of {timeLabel(usage.asOf, now)}</div>
    </>
  )
}
