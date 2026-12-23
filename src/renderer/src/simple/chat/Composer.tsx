import { useState, type RefObject } from 'react'
import { computerName, offlineText } from '../computers'
import { cn, connectRuntimeHostAndReloadProjects } from '../orca'
import { reportSimpleError } from '../report-error'
import type { Offline } from '../use-computers'
import { setDraft, useDraft } from './drafts'

const UNSENT = {
  returned: 'Not sent. Press Enter to try again.',
  unconfirmed:
    'This may not have arrived. If it doesn’t show in the chat above, press Enter to send it again.'
}

// These words alone mean the button, not a message: the bot would only read it once it had finished.
const STOP_WORDS = /^(?:please )?stop(?: now| it| that| please)?[.!]*$/i

/** Null when there is nothing to stop. */
export type StopControl = { press: () => void; stopping: boolean }

/** The message box. Words that didn't go are always back in it, with the reason under it. */
export function Composer({
  boxRef,
  draftKey,
  botName,
  serverName,
  offline,
  send,
  stop
}: {
  boxRef: RefObject<HTMLTextAreaElement | null>
  draftKey: string
  botName: string
  serverName: string | null
  offline: Offline | null
  /** False when Orca wouldn't take it. */
  send: (text: string) => boolean
  stop: StopControl | null
}): React.JSX.Element {
  const draft = useDraft(draftKey)
  const [refused, setRefused] = useState(false)
  const pressStop = (): void => {
    if (stop && !stop.stopping) {
      stop.press()
    }
  }
  const submit = (): void => {
    if (!draft.text.trim()) {
      return
    }
    if (stop && STOP_WORDS.test(draft.text.trim())) {
      setDraft(draftKey, '')
      pressStop()
      return
    }
    // Nothing is sent while the server can't be reached: the words stay here.
    const text = draft.text
    if (offline === null && send(text)) {
      setDraft(draftKey, '')
      setRefused(false)
    } else {
      setRefused(true)
    }
  }
  const why = draft.unsent ?? (refused && draft.text ? 'returned' : null)
  return (
    <div className="shrink-0 px-6 pb-5">
      {offline && (
        <OfflineLine
          offline={offline}
          name={serverName ?? computerName('')}
          waiting={!!draft.text}
        />
      )}
      <div className="relative mx-auto max-w-[720px]">
        <textarea
          ref={boxRef}
          value={draft.text}
          onChange={(e) => setDraft(draftKey, e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) {
              return
            }
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            } else if (e.key === 'Escape') {
              pressStop()
            }
          }}
          rows={2}
          placeholder={`Message ${botName}…`}
          className={cn(
            'block w-full resize-none rounded-2xl border bg-background px-4 py-3 text-[15px] outline-none focus:ring-2 focus:ring-ring',
            stop && 'pr-14'
          )}
        />
        {stop && (
          <button
            type="button"
            disabled={stop.stopping}
            // Keeps the typing place in the message box.
            onMouseDown={(event) => event.preventDefault()}
            onClick={pressStop}
            aria-label={`${stop.stopping ? 'Stopping' : 'Stop'} ${botName}`}
            title={stop.stopping ? 'Stopping…' : 'Stop (Esc)'}
            className="absolute bottom-3 right-3 flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
            data-simple-stop
          >
            <span className="size-3 rounded-[2px] bg-current" />
          </button>
        )}
      </div>
      {why && !offline && (
        <div role="alert" className="mx-auto mt-1 max-w-[720px] text-xs text-destructive">
          {UNSENT[why]}
        </div>
      )}
    </div>
  )
}

function OfflineLine({
  offline,
  name,
  waiting
}: {
  offline: Offline
  name: string
  waiting: boolean
}): React.JSX.Element {
  const [connecting, setConnecting] = useState(false)
  const reconnect = (): void => {
    setConnecting(true)
    connectRuntimeHostAndReloadProjects(offline.environmentId, `Still can’t reach ${name}.`)
      .catch(reportSimpleError('reconnect'))
      .finally(() => setConnecting(false))
  }
  return (
    <div
      className="mx-auto mb-2 flex max-w-[720px] items-center gap-3 rounded-2xl border bg-card px-4 py-2 text-sm"
      role="status"
      data-simple-offline={offline.kind}
    >
      <span className="flex-1">
        {offlineText(offline.kind, name)}{' '}
        <span className="text-muted-foreground">
          {waiting
            ? 'Your message stays here until you send it.'
            : 'This chat may be out of date. Routines there can still be running.'}
        </span>
      </span>
      {offline.canReconnect && (
        <button
          type="button"
          disabled={connecting}
          onClick={reconnect}
          className="rounded-full border px-3 py-1 text-sm font-medium hover:bg-accent disabled:opacity-50"
        >
          {connecting ? 'Connecting…' : 'Reconnect'}
        </button>
      )}
    </div>
  )
}
