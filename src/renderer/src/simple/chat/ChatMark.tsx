import { timeLabel } from './time-marks'

/** What stands above a chat row: when it was said, and where the unread part starts. */
export function ChatMark({
  at,
  now,
  isNew
}: {
  at: number | undefined
  now: number
  isNew: boolean
}): React.JSX.Element {
  return (
    <>
      {at !== undefined && (
        <div className="pt-2 text-center text-xs text-muted-foreground" data-simple-time>
          {timeLabel(at, now)}
        </div>
      )}
      {isNew && (
        <div
          className="flex items-center gap-3 text-xs font-medium text-destructive"
          data-simple-new
        >
          <span className="h-px flex-1 bg-destructive/40" />
          New
          <span className="h-px flex-1 bg-destructive/40" />
        </div>
      )}
    </>
  )
}
