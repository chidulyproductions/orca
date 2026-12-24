import { useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  ImeInput,
  useAppStore
} from './orca'
import { PlanUsageDetails } from './PlanUsage'
import { setNarrow, toggleAdvanced } from './simple-prefs'
import { updateSimplePrefs, useSimplePrefsState } from './simple-prefs-store'

const LOOKS = [
  { theme: 'system', label: 'Like the Mac' },
  { theme: 'light', label: 'Light' },
  { theme: 'dark', label: 'Dark' }
] as const

const KEYS = [
  ['⌘K', 'Search'],
  ['⌘N', 'New bot'],
  ['⌘1 to ⌘9', 'Open a bot, from the top'],
  ['⌘F', 'Find in the open chat'],
  ['@', 'Name another bot in a message'],
  ['⌘E', 'Speak instead of typing, once it is set up'],
  ['Esc', 'Stop the bot, from the message box']
] as const

/** What Chi can set for the whole window. A bot's own settings are on its card. */
export function SettingsDialog({
  open,
  onOpenChange,
  onImport
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Bringing a bot over from another app. */
  onImport: () => void
}): React.JSX.Element {
  const { narrow } = useSimplePrefsState()
  const settings = useAppStore((s) => s.settings)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const told = settings?.notifications
  const finishes = told?.enabled === true && told.agentTaskComplete
  const needsYou = told?.enabled === true && told.agentNeedsInput
  // What he ticked last, until it is saved: a second tick right after must not undo the first.
  const pending = useRef<{ finishes: boolean; needsYou: boolean } | null>(null)
  const tell = (change: { finishes?: boolean; needsYou?: boolean }): void => {
    if (!told) {
      return
    }
    const when = { finishes, needsYou, ...pending.current, ...change }
    pending.current = when
    void updateSettings({
      notifications: {
        ...told,
        // Orca's main switch is not shown here, so ticking either one turns it on too.
        enabled: told.enabled || when.finishes || when.needsYou,
        agentTaskComplete: when.finishes,
        agentNeedsInput: when.needsYou
      }
    }).finally(() => {
      if (pending.current === when) {
        pending.current = null
      }
    })
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent scrollable className="max-w-[420px]">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription className="sr-only">
            Your name, the look, notifications and shortcuts.
          </DialogDescription>
        </DialogHeader>

        <Part title="Your name">
          <NameBox />
        </Part>

        <Part title="Look">
          <div className="flex gap-4">
            {LOOKS.map(({ theme, label }) => (
              <label key={theme} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="look"
                  checked={settings?.theme === theme}
                  onChange={() => void updateSettings({ theme })}
                />
                {label}
              </label>
            ))}
          </div>
          <Tick
            label="Show only faces in the list"
            on={narrow}
            onChange={(on) => updateSimplePrefs((p) => setNarrow(p, on))}
          />
        </Part>

        <Part title="Mac notifications">
          <Tick
            label="When a bot finishes"
            on={finishes}
            onChange={(on) => tell({ finishes: on })}
          />
          <Tick
            label="When a bot needs you"
            on={needsYou}
            onChange={(on) => tell({ needsYou: on })}
          />
        </Part>

        <PlanUsageDetails />

        <Part title="Shortcuts">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {KEYS.map(([key, does]) => (
              <div key={key} className="contents">
                <dt className="text-muted-foreground">{key}</dt>
                <dd>{does}</dd>
              </div>
            ))}
          </dl>
        </Part>

        <Part title="From another app">
          <button
            type="button"
            onClick={onImport}
            className="self-start rounded-full border px-3 py-1 text-sm hover:bg-accent"
          >
            Bring a bot over…
          </button>
        </Part>

        <Part title="Everything else">
          <button
            type="button"
            onClick={() => updateSimplePrefs(toggleAdvanced)}
            className="self-start rounded-full border px-3 py-1 text-sm hover:bg-accent"
          >
            Open Advanced
          </button>
        </Part>
      </DialogContent>
    </Dialog>
  )
}

function NameBox(): React.JSX.Element {
  const [name, setName] = useState(useSimplePrefsState().profileName ?? '')
  return (
    <ImeInput
      value={name}
      placeholder="You"
      // Saved as he types: Esc closes the page before the box is left.
      onChange={(e) => {
        const typed = e.target.value
        setName(typed)
        updateSimplePrefs((p) => ({ ...p, profileName: typed.trim() || null }))
      }}
      aria-label="Your name"
      className="h-9 w-full rounded-xl border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
    />
  )
}

function Part({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="mt-1 flex flex-col gap-2">
      <h3 className="text-xs text-muted-foreground">{title}</h3>
      {children}
    </section>
  )
}

function Tick({
  label,
  on,
  onChange
}: {
  label: string
  on: boolean
  onChange: (on: boolean) => void
}): React.JSX.Element {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}
