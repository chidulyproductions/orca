import { useState } from 'react'
import {
  BOT_IMPORT_REPLY_MAX,
  BOT_NAME_MAX_LENGTH,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  ImeInput,
  ImeTextarea
} from './orca'
import { reportSimpleError } from './report-error'

/** What the old bot is asked. For a bot that can only answer in its chat, as Grok Bot's do: they work on a
 *  computer in the cloud, so Orca's own message, which asks for files in Downloads, doesn't reach. */
export const ASK_OLD_BOT = `I’m moving you to another assistant and need a complete written copy of your setup. Don’t change, pause or delete anything. Write it all out in full in your reply, under these headings:

Who I am: your description, and how you talk and work.
What I remember: every fact about me and the work.
Skills: each one’s full instructions.
Routines: each one’s full instruction, its exact schedule and time zone, or what sets it off.
Connected apps: which ones, and what for.

Never include passwords, API keys, tokens or cookies.`

// Gathering this can take a while: closing the page doesn't throw it away. Gone with the window.
let kept = { name: '', said: '' }
export const forgetImport = (): void => {
  kept = { name: '', said: '' }
}

const step = 'text-sm font-medium'
const box =
  'w-full rounded-xl border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring'

/** Makes a bot out of one from another app: the old bot writes itself out, and the new one reads that. */
export function ImportBotDialog({
  taken,
  onClose,
  onMake
}: {
  /** The names your bots have. */
  taken: readonly string[]
  onClose: () => void
  onMake: (name: string, oldBotSaid: string) => void
}): React.JSX.Element {
  const [{ name, said }, setTyped] = useState(kept)
  const type = (typed: Partial<typeof kept>): void => {
    kept = { ...kept, ...typed }
    setTyped(kept)
  }
  const [copied, setCopied] = useState(false)
  const tooLong = said.length > BOT_IMPORT_REPLY_MAX
  const same = (a: string): boolean => a.trim().toLowerCase() === name.trim().toLowerCase()
  const nameTaken = taken.some(same)
  const ready = name.trim() !== '' && said.trim() !== '' && !tooLong && !nameTaken
  const copy = (): void => {
    window.api.ui
      .writeClipboardText(ASK_OLD_BOT)
      .then(() => setCopied(true))
      .catch(reportSimpleError('copy the message'))
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        scrollable
        className="max-w-[520px]"
        onInteractOutside={(event) => event.preventDefault()}
        data-simple-import
      >
        <DialogHeader>
          <DialogTitle>Bring a bot over</DialogTitle>
          <DialogDescription>
            From Grok Bot or another app. The old bot stays as it is.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between gap-3">
          <span className={step}>1. Send your old bot this message</span>
          <button
            type="button"
            onClick={copy}
            className="shrink-0 rounded-full border px-3 py-1 text-sm hover:bg-accent"
          >
            {copied ? 'Copied' : 'Copy message'}
          </button>
        </div>
        <details className="text-xs text-muted-foreground">
          <summary>See the message</summary>
          <p className="mt-1 whitespace-pre-wrap rounded-lg border p-2">{ASK_OLD_BOT}</p>
        </details>
        <label className="flex flex-col gap-2">
          <span className={step}>2. Paste what it answers</span>
          <ImeTextarea
            value={said}
            onChange={(event) => type({ said: event.target.value })}
            rows={7}
            aria-label="What your old bot answers"
            className={`${box} py-2`}
          />
        </label>
        {tooLong && (
          <p className="text-sm text-destructive">That is too long to bring over in one go.</p>
        )}
        <label className="flex flex-col gap-2">
          <span className={step}>3. Name the new bot</span>
          <ImeInput
            value={name}
            onChange={(event) => type({ name: event.target.value })}
            maxLength={BOT_NAME_MAX_LENGTH}
            aria-label="Name of the new bot"
            className={`${box} h-9`}
          />
        </label>
        {nameTaken && (
          <p className="text-sm text-destructive">You already have a bot with that name.</p>
        )}
        <p className="text-xs text-muted-foreground">
          It shows you a plan first, with a tick for each thing. Its routines arrive switched off:
          turn the old bot’s off before you switch these on.
        </p>
        <button
          type="button"
          disabled={!ready}
          onClick={() => onMake(name.trim(), said)}
          className="self-start rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          Bring it over
        </button>
      </DialogContent>
    </Dialog>
  )
}
