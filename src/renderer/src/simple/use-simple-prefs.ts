import { updateSimplePrefs, useSimplePrefsState } from './simple-prefs-store'
import type { SimplePrefs } from './simple-prefs'

export { TOGGLE_ADVANCED_EVENT } from './simple-prefs-store'

export function useSimplePrefs(): [SimplePrefs, (update: (p: SimplePrefs) => SimplePrefs) => void] {
  return [useSimplePrefsState(), updateSimplePrefs]
}
