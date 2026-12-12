import { SimpleCrashGuard } from './SimpleCrashGuard'
import { SimpleShell } from './SimpleShell'
import { toggleAdvanced } from './simple-prefs'
import { useSimplePrefs } from './use-simple-prefs'

/** Simple window by default; Orca's own shell when View → Advanced (Orca) is on. */
export function SimpleShellGate({ advanced }: { advanced: React.ReactNode }): React.JSX.Element {
  const [prefs, updatePrefs] = useSimplePrefs()
  return prefs.advanced ? (
    <>{advanced}</>
  ) : (
    <SimpleCrashGuard onOpenAdvanced={() => updatePrefs(toggleAdvanced)}>
      <SimpleShell prefs={prefs} updatePrefs={updatePrefs} />
    </SimpleCrashGuard>
  )
}
