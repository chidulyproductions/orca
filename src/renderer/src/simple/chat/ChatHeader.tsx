import { SquareArrowDownLeft, SquareArrowUpRight } from 'lucide-react'
import { LiveFace } from '../LiveFace'
import type { Bot } from '../orca'

/** Whose chat this is, and the button that moves it into a window of its own or back. */
export function ChatHeader({
  bot,
  color,
  onOpenCard,
  ownWindow,
  moveWindow
}: {
  bot: Bot
  color: string
  onOpenCard: () => void
  ownWindow: boolean
  moveWindow: () => void
}): React.JSX.Element {
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b px-5 [-webkit-app-region:drag]">
      {/* The header drags the window, which would swallow the hover. */}
      <LiveFace bot={bot} color={color} size={32} className="[-webkit-app-region:no-drag]" />
      <button
        type="button"
        onClick={onOpenCard}
        className="truncate text-[16px] font-semibold hover:underline [-webkit-app-region:no-drag]"
      >
        {bot.name}
      </button>
      <button
        type="button"
        onClick={moveWindow}
        aria-label={ownWindow ? 'Put back in the main window' : 'Open in its own window'}
        title={ownWindow ? 'Put back in the main window' : 'Open in its own window'}
        className="ml-auto flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground [-webkit-app-region:no-drag]"
        data-simple-move-window
      >
        {ownWindow ? (
          <SquareArrowDownLeft className="size-4" />
        ) : (
          <SquareArrowUpRight className="size-4" />
        )}
      </button>
    </header>
  )
}
