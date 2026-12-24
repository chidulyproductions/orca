import { keep } from './keep'

const KEY = 'simple-shell:open:v1'

/** The chat that was open last, so a restart or a trip to Advanced comes back to it. Kept apart from
 *  the settings: it changes with every press in the list. */
export const lastOpen = (): string | null => localStorage.getItem(KEY)

export function rememberOpen(key: string | null): void {
  if (key !== null) {
    keep(KEY, key)
  }
}
