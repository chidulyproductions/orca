import { useMemo, useState } from 'react'
import { SimpleRoster } from './SimpleRoster'
import { arrangeRoster } from './roster'
import { toggleHidden, togglePinned } from './simple-prefs'
import { useSimpleBots } from './use-simple-bots'
import type { SimplePrefs } from './simple-prefs'

type Props = { prefs: SimplePrefs; updatePrefs: (fn: (p: SimplePrefs) => SimplePrefs) => void }

export function SimpleShell({ prefs, updatePrefs }: Props): React.JSX.Element {
  const bots = useSimpleBots()
  const roster = useMemo(() => arrangeRoster(bots, prefs), [bots, prefs])
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const selected = [...roster.pinned, ...roster.main, ...roster.hidden].find(
    (b) => b.key === selectedKey
  )
  return (
    <div className="flex h-full w-full" data-simple-shell>
      <aside className="flex w-[300px] shrink-0 flex-col border-r bg-sidebar">
        {/* macOS traffic lights sit in this strip (--window-controls-height is 0 there); it also drags the window. */}
        <div className="h-[var(--app-header-height,36px)] shrink-0 [-webkit-app-region:drag]" />
        <SimpleRoster
          {...roster}
          selectedKey={selectedKey}
          onSelect={setSelectedKey}
          isPinned={(k) => prefs.pinned.includes(k)}
          isHidden={(k) => prefs.hidden.includes(k)}
          onTogglePin={(k) => updatePrefs((p) => togglePinned(p, k))}
          onToggleHide={(k) => updatePrefs((p) => toggleHidden(p, k))}
        />
      </aside>
      <main className="flex flex-1 items-center justify-center text-muted-foreground">
        {selected
          ? `Chat with ${selected.name} arrives in Plan 2.`
          : 'Pick a bot to start chatting.'}
      </main>
    </div>
  )
}
