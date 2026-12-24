// A constant, not inline JSX text: the apostrophe trips react/no-unescaped-entities.
const COULDNT_OPEN = "Couldn't open this chat."

export function CouldntOpen({ retry }: { retry: () => void }): React.JSX.Element {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
      {COULDNT_OPEN}
      <button
        type="button"
        onClick={retry}
        className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent"
      >
        Try again
      </button>
    </div>
  )
}
