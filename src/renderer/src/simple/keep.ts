/** Saves a small thing for after a restart. A full store is no reason to stop what Chi is doing: the
 *  window goes on with what it has in memory. */
export function keep(name: string, value: string): void {
  try {
    localStorage.setItem(name, value)
  } catch (error) {
    console.warn('[simple] not saved for after a restart', error)
  }
}
