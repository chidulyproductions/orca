import type { BotDot } from './status-dot'

const DOT_CLASS: Record<Exclude<BotDot, 'none'>, string> = {
  blue: 'bg-[#3b82f6]',
  orange: 'bg-[#f97316]',
  red: 'bg-[#ef4444]'
}

export function BotIcon({
  color,
  size = 36,
  dot = 'none'
}: {
  color: string
  size?: number
  dot?: BotDot
}): React.JSX.Element {
  const eye = { width: size * 0.13, height: size * 0.26, top: size * 0.34 }
  const d = Math.max(9, size * 0.28)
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
      {dot !== 'none' && (
        <span
          data-simple-dot={dot}
          className={`absolute rounded-full ring-2 ring-sidebar ${DOT_CLASS[dot]}`}
          style={{ width: d, height: d, right: -d * 0.2, bottom: -d * 0.2 }}
        />
      )}
    </span>
  )
}
