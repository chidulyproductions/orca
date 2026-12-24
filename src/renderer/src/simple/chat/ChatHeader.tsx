import { Monitor, SquareArrowDownLeft, SquareArrowUpRight } from 'lucide-react'
import { LiveFace } from '../LiveFace'
import { useBotPages, useWatching, watch } from '../bot-screen'
import { botRefKey, type Bot } from '../orca'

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
  const key = botRefKey(bot)
  const hasPage = useBotPages(bot).length > 0
  const watched = useWatching().bot === key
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
      <span className="ml-auto" />
      {/* Web pages are drawn in the main window only. */}
      {hasPage && !ownWindow && (
        <button
          type="button"
          onClick={() => watch({ bot: watched ? null : key, page: null })}
          aria-pressed={watched}
          title="The web page this bot has open"
          className="flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium hover:bg-accent aria-pressed:bg-accent [-webkit-app-region:no-drag]"
          data-simple-watch
        >
          <Monitor className="size-4" />
          Screen
        </button>
      )}
      <button
        type="button"
        onClick={moveWindow}
        aria-label={ownWindow ? 'Put back in the main window' : 'Open in its own window'}
        title={ownWindow ? 'Put back in the main window' : 'Open in its own window'}
        className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground [-webkit-app-region:no-drag]"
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
