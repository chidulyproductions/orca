import { MyMessage } from './MyMessage'
import type { WaitingMessage } from './waiting-messages'

const BUTTON = 'text-xs font-medium hover:underline disabled:opacity-50'

/** What Chi typed while the bot was busy. "Send now" gives it to the bot in the
 *  middle of its work, or, for a brain that can't take one then, stops the work first. */
export function WaitingMessages({
  waiting,
  botName,
  color,
  sendNow,
  sendingStops,
  remove
}: {
  waiting: readonly WaitingMessage[]
  botName: string
  color: string
  /** Null while nothing may be sent. */
  sendNow: ((id: string) => void) | null
  sendingStops: boolean
  remove: (id: string) => void
}): React.JSX.Element {
  return (
    <>
      {waiting.map((w) => (
        <div key={w.id} data-simple-waiting>
          <MyMessage
            color={color}
            quote={w.quote ?? undefined}
            text={[w.text, w.files > 0 && `📎 ${w.files === 1 ? '1 file' : `${w.files} files`}`]
              .filter(Boolean)
              .join('\n')}
            note={w.held ? `Not given to ${botName} yet` : `Waiting for ${botName} to finish`}
          />
          <div className="mt-1 flex justify-end gap-3">
            <button
              type="button"
              disabled={w.busy || sendNow === null}
              onClick={() => sendNow?.(w.id)}
              className={BUTTON}
            >
              {sendingStops && !w.held ? 'Stop and send' : 'Send now'}
            </button>
            <button type="button" disabled={w.busy} onClick={() => remove(w.id)} className={BUTTON}>
              Remove
            </button>
          </div>
        </div>
      ))}
    </>
  )
}
