import './bot-icon.css'
import type { BotLook } from './bot-look'
import type { BotShape } from './simple-prefs'
import { useBeat } from './use-beat'

const DOT_CLASS: Partial<Record<BotLook, string>> = {
  waiting: 'bg-[#f97316]',
  stuck: 'bg-[#ef4444]'
}

type Sized = React.CSSProperties & Record<'--size', string>

const Eyes = (): React.JSX.Element => (
  <span data-simple-eyes>
    <span data-simple-eye>
      <i />
    </span>
    <span data-simple-eye>
      <i />
    </span>
  </span>
)

/** A bot's shape with two eyes, which say what it is doing (bot-icon.css). A picture takes the eyes'
 *  place. */
export function BotIcon({
  color,
  size = 36,
  look = 'idle',
  still = false,
  shape = 'square',
  picture = null
}: {
  color: string
  size?: number
  look?: BotLook
  /** No motion: the bot can't be reached, so it must not look alive. */
  still?: boolean
  shape?: BotShape
  /** A data URL. */
  picture?: string | null
}): React.JSX.Element {
  const dot = DOT_CLASS[look]
  const beat = useBeat(!still && (look === 'idle' || dot !== undefined))
  const style: Sized = { '--size': `${size}px` }
  const mini: Sized = { '--size': `${Math.max(16, size * 0.5)}px`, background: color }
  return (
    <span aria-hidden data-simple-icon data-simple-look={look} data-beat={beat} style={style}>
      <span data-simple-body={shape} style={{ background: color }}>
        {picture && <img src={picture} alt="" draggable={false} />}
      </span>
      {!picture && <Eyes />}
      {/* A picture has no eyes to say it with, so a small face beside it does; the dot says the rest. */}
      {picture && look !== 'idle' && !dot && (
        <span data-simple-mini className="ring-2 ring-sidebar" style={mini}>
          <Eyes />
        </span>
      )}
      {dot && <span data-simple-dot className={`ring-2 ring-sidebar ${dot}`} />}
    </span>
  )
}
