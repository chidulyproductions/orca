import { SimpleShell } from './SimpleShell'
import { useSimplePrefs } from './use-simple-prefs'

/** Simple window by default; Orca's own shell when View → Advanced (Orca) is on. */
export function SimpleShellGate({ advanced }: { advanced: React.ReactNode }): React.JSX.Element {
  const [prefs, updatePrefs] = useSimplePrefs()
  return prefs.advanced ? <>{advanced}</> : <SimpleShell prefs={prefs} updatePrefs={updatePrefs} />
}
