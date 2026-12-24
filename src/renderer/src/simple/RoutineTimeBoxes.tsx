import { atMinute, EVERY, type RoutineTime } from './chat/routine-time'

const BOX = 'rounded-lg border bg-background px-2 py-1 text-sm'
const WORDS = {
  hourly: 'Every hour',
  daily: 'Every day',
  weekdays: 'Monday to Friday',
  weekly: 'Every week'
} as const
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** When a routine runs, to change: how often, which day, what time; for a reminder just its moment. */
export function RoutineTimeBoxes({
  name,
  time,
  onTime
}: {
  name: string
  time: RoutineTime
  onTime: (time: RoutineTime) => void
}): React.JSX.Element {
  if (time.every === 'once') {
    return (
      <input
        type="datetime-local"
        aria-label={`When ${name} comes`}
        value={time.moment}
        onChange={(e) => onTime({ ...time, moment: e.target.value })}
        className={BOX}
      />
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label={`How often ${name} runs`}
        value={time.every}
        onChange={(e) =>
          onTime({
            ...time,
            every: EVERY.find((every) => every === e.target.value) ?? time.every,
            // An emptied time shows as minute 0 below, so that is what it is from here on.
            time: time.time || '00:00'
          })
        }
        className={BOX}
      >
        {EVERY.map((every) => (
          <option key={every} value={every}>
            {WORDS[every]}
          </option>
        ))}
      </select>
      {time.every === 'weekly' && (
        <select
          aria-label={`Which day ${name} runs`}
          value={time.day}
          onChange={(e) => onTime({ ...time, day: Number(e.target.value) })}
          className={BOX}
        >
          {DAYS.map((day, at) => (
            <option key={day} value={at}>
              {day}
            </option>
          ))}
        </select>
      )}
      {time.every === 'hourly' ? (
        <label className="flex items-center gap-1 text-sm text-muted-foreground">
          at minute
          <input
            type="number"
            min={0}
            max={59}
            value={Number(time.time.slice(3))}
            onChange={(e) => {
              const minute = Math.min(59, Math.max(0, Math.floor(Number(e.target.value))))
              onTime({
                ...time,
                time: atMinute(time.time, minute)
              })
            }}
            className={`w-16 ${BOX}`}
          />
        </label>
      ) : (
        <input
          type="time"
          aria-label={`What time ${name} runs`}
          value={time.time}
          onChange={(e) => onTime({ ...time, time: e.target.value })}
          className={BOX}
        />
      )}
    </div>
  )
}
