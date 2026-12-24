/** Chi's own bubble, in a light wash of the bot's colour, so the words stay readable on every one.
 *  `note`: why the bot doesn't have it, when it doesn't. */
export function MyMessage({
  text,
  color,
  quote,
  note
}: {
  text: string
  color: string
  /** The message this one answers, in short. */
  quote?: string
  note?: string
}): React.JSX.Element {
  return (
    <div className="ml-auto max-w-[80%]">
      <div
        className="whitespace-pre-wrap rounded-2xl px-4 py-2 text-[15px]"
        style={{ background: `color-mix(in srgb, ${color} 28%, var(--background))` }}
      >
        {quote && (
          <div
            className="mb-1 line-clamp-2 border-l-2 border-current/30 pl-2 text-xs text-muted-foreground"
            data-simple-quote
          >
            {quote}
          </div>
        )}
        {text}
      </div>
      {note && <div className="mt-1 text-right text-xs text-muted-foreground">{note}</div>}
    </div>
  )
}
