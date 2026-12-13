import { useMemo, useState } from 'react'
import { botRefKey, useBots } from './orca'
import { SimpleChat } from './chat/SimpleChat'
import { SimpleRoster } from './SimpleRoster'
import { arrangeRoster } from './roster'
import { toggleHidden, togglePinned } from './simple-prefs'
import { useSimpleBots } from './use-simple-bots'
import type { SimplePrefs } from './simple-prefs'

type Props = { prefs: SimplePrefs; updatePrefs: (fn: (p: SimplePrefs) => SimplePrefs) => void }

export function SimpleShell({ prefs, updatePrefs }: Props): React.JSX.Element {
  const bots = useBots()
  const inputs = useSimpleBots()
  const roster = useMemo(() => arrangeRoster(inputs, prefs), [inputs, prefs])
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  // The full Orca bot; when it's deleted this finds nothing and the pane falls back to the prompt.
  const selected = bots.find((b) => botRefKey(b) === selectedKey) ?? null
  const color =
    [...roster.pinned, ...roster.main, ...roster.hidden].find((b) => b.key === selectedKey)
      ?.color ?? '#3b82f6'
  return (
    <div className="flex h-full w-full" data-simple-shell>
      <aside className="flex w-[300px] shrink-0 flex-col border-r bg-sidebar">
        {/* macOS traffic lights sit in this strip (--window-controls-height is 0 there); it also drags the window. */}
        <div className="h-[var(--app-header-height,36px)] shrink-0 [-webkit-app-region:drag]" />
        <SimpleRoster
          {...roster}
          bots={bots}
          selectedKey={selected ? selectedKey : null}
          onSelect={setSelectedKey}
          isPinned={(k) => prefs.pinned.includes(k)}
          isHidden={(k) => prefs.hidden.includes(k)}
          onTogglePin={(k) => updatePrefs((p) => togglePinned(p, k))}
          onToggleHide={(k) => updatePrefs((p) => toggleHidden(p, k))}
        />
      </aside>
      {selected ? (
        <SimpleChat key={selectedKey} bot={selected} color={color} onOpenCard={() => {}} />
      ) : (
        <main className="flex flex-1 items-center justify-center text-muted-foreground">
          Pick a bot to start chatting.
        </main>
      )}
    </div>
  )
}
