/** How far a search in the open chat has got, when it hasn't got to the start. */
export function OlderNote({
  looking,
  partly
}: {
  looking: boolean
  /** The search has stopped with older messages left out. */
  partly: boolean
}): React.JSX.Element | null {
  return looking || partly ? (
    <div
      role="status"
      className="absolute left-4 top-2 z-20 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground"
    >
      {looking ? 'Looking through older messages…' : 'The oldest messages were not searched.'}
    </div>
  ) : null
}
