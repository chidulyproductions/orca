import { TOGGLE_ADVANCED_EVENT } from '../use-simple-prefs'

export function OpenAdvancedButton(): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(TOGGLE_ADVANCED_EVENT))}
      className="mt-3 rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent"
    >
      Open Advanced
    </button>
  )
}
