import './bot-icon.css'
import type { BotLook } from './bot-look'
import { useBeat } from './use-beat'

const DOT_CLASS: Partial<Record<BotLook, string>> = {
  waiting: 'bg-[#f97316]',
  stuck: 'bg-[#ef4444]'
}

/** A bot's rounded square with two eyes. The eyes say what it is doing (bot-icon.css). */
export function BotIcon({
  color,
  size = 36,
  look = 'idle',
  still = false
}: {
  color: string
  size?: number
  look?: BotLook
  /** No motion: the bot can't be reached, so it must not look alive. */
  still?: boolean
}): React.JSX.Element {
  const dot = DOT_CLASS[look]
  const beat = useBeat(!still && (look === 'idle' || dot !== undefined))
  const style: React.CSSProperties & Record<'--size', string> = {
    '--size': `${size}px`,
    background: color
  }
  return (
    <span aria-hidden data-simple-icon data-simple-look={look} data-beat={beat} style={style}>
      <span data-simple-eyes>
        <span data-simple-eye>
          <i />
        </span>
        <span data-simple-eye>
          <i />
        </span>
      </span>
      {dot && <span data-simple-dot className={`ring-2 ring-sidebar ${dot}`} />}
    </span>
  )
}
