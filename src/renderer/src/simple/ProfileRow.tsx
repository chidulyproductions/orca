import { useState } from 'react'
import { ImeInput } from './orca'
import { updateSimplePrefs, useSimplePrefsState } from './simple-prefs-store'

/** Design §3: Chi's name and picture at the bottom. The picture is his initial for now (custom icons: TODOS). */
export function ProfileRow(): React.JSX.Element {
  const { profileName } = useSimplePrefsState()
  const name = profileName ?? 'You'
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)
  const save = (): void => {
    const next = draft.trim()
    updateSimplePrefs((p) => ({ ...p, profileName: next || null }))
    setEditing(false)
  }
  return (
    <div className="flex shrink-0 items-center gap-3 border-t px-4 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#8b5cf6] text-[15px] font-semibold text-white">
        {name.charAt(0).toUpperCase()}
      </span>
      {editing ? (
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
        <button
          type="button"
          onClick={() => {
            setDraft(name)
            setEditing(true)
          }}
          className="truncate text-[15px] font-medium hover:underline"
        >
          {name}
        </button>
      )}
    </div>
  )
}
