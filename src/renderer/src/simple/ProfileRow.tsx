import { useState } from 'react'
import { ImeInput, cn } from './orca'
import { SettingsDialog } from './SettingsDialog'
import { PlanUsage } from './PlanUsage'
import { setNarrow } from './simple-prefs'
import { updateSimplePrefs, useSimplePrefsState } from './simple-prefs-store'

/** Design §3: Chi's name and picture at the bottom. The picture is his initial for now (custom icons: TODOS). */
export function ProfileRow({ onImport }: { onImport: () => void }): React.JSX.Element {
  const { profileName, narrow } = useSimplePrefsState()
  const name = profileName ?? 'You'
  const [settings, setSettings] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)
  const save = (): void => {
    const next = draft.trim()
    updateSimplePrefs((p) => ({ ...p, profileName: next || null }))
    setEditing(false)
  }
  const face = (
    <button
      type="button"
      onClick={() => setSettings(true)}
      aria-label="Settings"
      title="Settings"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#8b5cf6] text-[15px] font-semibold text-white hover:opacity-80"
    >
      {name.charAt(0).toUpperCase()}
    </button>
  )
  const label = narrow ? 'Show names' : 'Show only faces'
  const width = (
    <button
      type="button"
      onClick={() => updateSimplePrefs((p) => setNarrow(p, !p.narrow))}
      aria-label={label}
      title={label}
      className="flex size-7 shrink-0 items-center justify-center rounded-lg text-lg leading-none text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      {narrow ? '›' : '‹'}
    </button>
  )
  return (
    // One layout for both widths, so the button pressed to change it keeps the keyboard.
    <div
      className={cn(
        'flex shrink-0 items-center border-t py-3',
        narrow ? 'flex-col-reverse gap-2' : 'gap-3 px-4'
      )}
    >
      {face}
      {narrow ? null : editing ? (
        <ImeInput
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur()
            }
          }}
          aria-label="Your name"
          className="min-w-0 flex-1 rounded-lg bg-accent px-2 py-1 text-[15px] outline-none"
        />
      ) : (
        <div className="flex min-w-0 flex-col items-start">
          <button
            type="button"
            onClick={() => {
              setDraft(name)
              setEditing(true)
            }}
            className="max-w-full truncate text-[15px] font-medium hover:underline"
          >
            {name}
          </button>
          <PlanUsage narrow={false} />
        </div>
      )}
      {narrow && <PlanUsage narrow />}
      <span className={cn('flex', !narrow && 'ml-auto')}>
        {!narrow && (
          <button
            type="button"
            onClick={() => setSettings(true)}
            aria-label="Open settings"
            title="Settings"
            className="flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            ⚙
          </button>
        )}
        {width}
      </span>
      <SettingsDialog
        open={settings}
        onOpenChange={setSettings}
        onImport={() => {
          setSettings(false)
          onImport()
        }}
      />
    </div>
  )
}
