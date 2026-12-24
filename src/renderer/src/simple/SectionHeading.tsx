import { useState } from 'react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  ImeInput
} from './orca'
import { removeSection, renameSection, type Section } from './sections'
import { updateSimplePrefs } from './simple-prefs-store'

/** A heading in the list; right-click to rename or remove it. */
export function SectionHeading({
  section,
  editing,
  onEdit
}: {
  section: Section
  editing: boolean
  onEdit: (id: string | null) => void
}): React.JSX.Element {
  const [renames, setRenames] = useState(false)
  if (editing) {
    return (
      <ImeInput
        autoFocus
        defaultValue={section.name}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={(e) => {
          const name = e.currentTarget.value
          updateSimplePrefs((p) => renameSection(p, section.id, name))
          onEdit(null)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.currentTarget.value = section.name
          }
          if (e.key === 'Enter' || e.key === 'Escape') {
            e.currentTarget.blur()
          }
        }}
        aria-label="Section name"
        className="mt-4 rounded-lg bg-accent px-2 py-1 text-xs outline-none"
      />
    )
  }
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="mt-4 truncate px-2 text-xs text-muted-foreground" data-simple-section>
          {section.name}
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent
        // The box can only take the keyboard once the menu has let go of it.
        onCloseAutoFocus={(e) => {
          if (renames) {
            e.preventDefault()
            setRenames(false)
            onEdit(section.id)
          }
        }}
      >
        <ContextMenuItem onSelect={() => setRenames(true)}>Rename</ContextMenuItem>
        <ContextMenuItem onSelect={() => updateSimplePrefs((p) => removeSection(p, section.id))}>
          Remove heading
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
