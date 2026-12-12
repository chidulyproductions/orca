import { RecoverableRenderErrorBoundary } from './orca'

type Props = { children: React.ReactNode; onOpenAdvanced: () => void }

/** A crash in the simple window stays in the simple window: Chi can retry or get to Orca's own screens.
 *  Without this, Orca's whole-app error screen takes over and View → Advanced has nothing to swap to. */
export function SimpleCrashGuard({ children, onOpenAdvanced }: Props): React.JSX.Element {
  return (
    <RecoverableRenderErrorBoundary
      boundaryId="simple-shell"
      surface="page"
      // WHY: Orca's "Send report" dialog would open over this screen and block its buttons; the crash is still logged to the console.
      reportAsCrash={false}
      fallback={({ reset }) => (
        <main className="flex flex-1 flex-col items-center justify-center gap-4" data-simple-crash>
          <div className="text-[17px] font-medium">Something went wrong in the bot window.</div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={reset}
              className="rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={onOpenAdvanced}
              className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent"
            >
              Open Advanced
            </button>
          </div>
        </main>
      )}
    >
      {children}
    </RecoverableRenderErrorBoundary>
  )
}
