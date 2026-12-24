import { useRef, useState, type RefObject } from 'react'
import { computerName, offlineText } from '../computers'
import { cn, connectRuntimeHostAndReloadProjects, useSendAfterDictation, type Bot } from '../orca'
import { reportSimpleError } from '../report-error'
import type { Offline } from '../use-computers'
import { AttachedFiles } from './AttachedFiles'
import { DictateButton } from './DictateButton'
import { setDraft, UNSENT, useDraft } from './drafts'
import { quoteOf, setAnswering, useAnswering } from './reply'
import { useMentions } from './use-mentions'
import type { AttachControl } from './use-attach'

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
  stop,
  attach,
  canSpeak,
  among
}: {
  boxRef: RefObject<HTMLTextAreaElement | null>
  draftKey: string
  botName: string
  serverName: string | null
  offline: Offline | null
  /** False when Orca wouldn't take it. */
  send: (text: string) => boolean
  stop: StopControl | null
  /** Null when this bot can't be given files. */
  attach: AttachControl | null
  /** Orca listens for the main window's boxes only. */
  canSpeak: boolean
  /** The bots of a group, for @. */
  among?: readonly Bot[]
}): React.JSX.Element {
  const draft = useDraft(draftKey)
  const mentions = useMentions(draftKey, draft.text, boxRef, among)
  const answered = useAnswering(draftKey)
  const [refused, setRefused] = useState(false)
  const pressStop = (): void => {
    if (stop && !stop.stopping) {
      stop.press()
    }
  }
  const sendNow = (): void => {
    const withFiles = attach !== null && attach.files.length > 0
    // While a picture is still being saved it would be left behind.
    if ((!draft.text.trim() && !withFiles) || attach?.busy) {
      return
    }
    if (stop && !withFiles && STOP_WORDS.test(draft.text.trim())) {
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
  const roomRef = useRef<HTMLDivElement>(null)
  // Enter while he is still speaking waits for his last words.
  const submit = useSendAfterDictation(roomRef, sendNow)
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
      {answered !== null && (
        <div
          className="mx-auto mb-2 flex max-w-[720px] items-center gap-2 border-l-2 pl-3 text-xs text-muted-foreground"
          data-simple-answering
        >
          <span className="min-w-0 flex-1 truncate">Answering: {quoteOf(answered)}</span>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setAnswering(draftKey, null)}
            aria-label="Don’t answer this message"
            className="shrink-0 rounded-full px-1 hover:text-foreground"
          >
            ✕
          </button>
        </div>
      )}
      {attach && (
        <div className="mx-auto max-w-[720px]">
          <AttachedFiles files={attach.files} onRemove={attach.remove} />
        </div>
      )}
      <div ref={roomRef} className="relative mx-auto max-w-[720px]">
        {mentions.list}
        {attach && (
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={attach.pick}
            aria-label="Attach files"
            title="Attach files (or paste, or drop them here)"
            className="absolute bottom-3 left-3 flex size-8 items-center justify-center rounded-full border text-lg leading-none hover:bg-accent"
            data-simple-attach
          >
            +
          </button>
        )}
        <textarea
          ref={boxRef}
          value={draft.text}
          onChange={(e) => {
            setDraft(draftKey, e.target.value)
            mentions.onTyped(e.target.value, e.target.selectionStart)
          }}
          onSelect={(e) => mentions.onMoved(e.currentTarget.selectionStart)}
          onPaste={attach?.onPaste}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || mentions.onKey(e)) {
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
            stop ? 'pr-24' : 'pr-14',
            attach && 'pl-14'
          )}
        />
        {canSpeak && (
          <DictateButton
            rootRef={roomRef}
            boxRef={boxRef}
            draftKey={draftKey}
            besideStop={stop !== null}
          />
        )}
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
      {(attach?.busy || attach?.problem) && (
        <div role="status" className="mx-auto mt-1 max-w-[720px] text-xs text-muted-foreground">
          {attach.busy ? 'Getting your file ready…' : attach.problem}
        </div>
      )}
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
