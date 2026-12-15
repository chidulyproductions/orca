/** Chi's own bubble. `note`: why the bot doesn't have it, when it doesn't. */
export function MyMessage({ text, note }: { text: string; note?: string }): React.JSX.Element {
  return (
    <div className="ml-auto max-w-[80%]">
      <div className="whitespace-pre-wrap rounded-2xl bg-accent px-4 py-2 text-[15px]">{text}</div>
      {note && <div className="mt-1 text-right text-xs text-muted-foreground">{note}</div>}
    </div>
  )
}
