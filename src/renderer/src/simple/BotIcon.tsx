export function BotIcon({ color, size = 36 }: { color: string; size?: number }): React.JSX.Element {
  const eye = { width: size * 0.13, height: size * 0.26, top: size * 0.34 }
  return (
    <span
      aria-hidden
      className="relative inline-block shrink-0"
      style={{ width: size, height: size, borderRadius: size * 0.32, background: color }}
    >
      <span
        className="absolute rounded-full bg-white rotate-[14deg]"
        style={{ ...eye, left: size * 0.34 }}
      />
      <span
        className="absolute rounded-full bg-white rotate-[14deg]"
        style={{ ...eye, left: size * 0.56 }}
      />
    </span>
  )
}
