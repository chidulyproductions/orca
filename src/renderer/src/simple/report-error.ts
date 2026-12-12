import { toast } from 'sonner'

/** Plain words for Chi, the details for the console. Use as `.catch(reportSimpleError('change the colour'))`.
 *  Orca's Toaster is mounted at the app root, outside the simple/Advanced gate, so it shows in both. */
export function reportSimpleError(what: string): (error: unknown) => void {
  return (error) => {
    console.error(`[simple] ${what} failed`, error)
    toast.error(`Couldn't ${what}. Try again.`)
  }
}
