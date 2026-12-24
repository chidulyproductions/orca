import './bot-screens.css'
import { Suspense, useCallback, useMemo } from 'react'
import { X } from 'lucide-react'
import {
  BrowserPane,
  DeferredBrowserContent,
  registerBrowserOverlaySlotViewport,
  useAnyBrowserPageMountAdmission,
  useBrowserGuestPaintRetention,
  botRefKey,
  cn,
  type Bot,
  type BrowserWorkspace
} from './orca'
import { closePage, pageName, pageToShow, useBotPages, useWatching, watch } from './bot-screen'

// The place on screen a page is laid over. A page can't be moved into the panel: Electron starts a
// web page anew when its element gets another parent.
const PLACE = '--simple-bot-screen'

const OVER_PLACE: React.CSSProperties = {
  positionAnchor: PLACE,
  top: `anchor(${PLACE} top)`,
  left: `anchor(${PLACE} left)`,
  width: `anchor-size(${PLACE} width)`,
  height: `anchor-size(${PLACE} height)`
}
// Out of sight but with a real size, so the bot can read and press things on it.
const OUT_OF_SIGHT: React.CSSProperties = { inset: 0, opacity: 0, pointerEvents: 'none' }

/** One page, drawn only while Chi looks at it or the bot works on it, as Orca's own window does. */
function PageSlot({ page, shown }: { page: BrowserWorkspace; shown: boolean }): React.JSX.Element {
  const pageIds = useMemo(
    () => (page.pageIds?.length ? page.pageIds : [page.activePageId ?? page.id]),
    [page.pageIds, page.activePageId, page.id]
  )
  const working = useBrowserGuestPaintRetention(pageIds)
  const starting = useAnyBrowserPageMountAdmission(pageIds)
  const drawn = shown || working || starting
  const slot = useCallback(
    (node: HTMLDivElement | null) => registerBrowserOverlaySlotViewport(page.id, node),
    [page.id]
  )
  return (
    <div
      className="flex flex-col overflow-clip bg-background"
      style={{
        position: 'absolute',
        ...(shown ? OVER_PLACE : OUT_OF_SIGHT),
        display: drawn ? 'flex' : 'none'
      }}
      inert={!shown}
      data-simple-page={page.id}
    >
      <div ref={slot} className="absolute inset-0 flex min-h-0 flex-col" />
      <DeferredBrowserContent mountEligible={drawn}>
        <Suspense fallback={null}>
          <BrowserPane browserTab={page} isActive={shown} chromeShortcutScope="inactive" />
        </Suspense>
      </DeferredBrowserContent>
    </div>
  )
}

/** Every page a bot has open. They live here, whichever chat is open, or a bot could open none. */
export function BotPages({ bot, onScreen }: { bot: Bot; onScreen: boolean }): React.JSX.Element {
  const pages = useBotPages(bot)
  const watching = useWatching()
  const shown =
    onScreen && watching.bot === botRefKey(bot) ? pageToShow(pages, watching.page) : null
  return (
    <>
      {pages.map((page) => (
        <PageSlot key={page.id} page={page} shown={page.id === shown?.id} />
      ))}
    </>
  )
}

/** Beside the chat: the web page the bot has open, live. */
export function BotScreen({ bot }: { bot: Bot }): React.JSX.Element | null {
  const pages = useBotPages(bot)
  const watching = useWatching()
  const key = botRefKey(bot)
  const shown = pageToShow(pages, watching.page)
  if (watching.bot !== key || shown === null) {
    return null
  }
  return (
    <section
      className="flex h-full min-w-0 flex-1 flex-col border-l"
      aria-label={`${bot.name}’s screen`}
      data-simple-screen
    >
      <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4 [-webkit-app-region:drag]">
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto [-webkit-app-region:no-drag]">
          {pages.map((page) => (
            <span
              key={page.id}
              className={cn(
                'flex min-w-0 max-w-[220px] shrink-0 items-center gap-1 rounded-full py-1 pl-3 pr-1 text-sm',
                page.id === shown.id ? 'bg-accent font-medium' : 'text-muted-foreground'
              )}
            >
              <button
                type="button"
                onClick={() => watch({ bot: key, page: page.id })}
                className="truncate"
              >
                {pageName(page)}
              </button>
              <button
                type="button"
                onClick={() => closePage(page)}
                aria-label={`Close ${pageName(page)}`}
                title="Close this page"
                className="flex size-5 shrink-0 items-center justify-center rounded-full hover:bg-background"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => watch({ bot: null, page: null })}
          className="shrink-0 rounded-full border px-3 py-1 text-sm font-medium hover:bg-accent [-webkit-app-region:no-drag]"
        >
          Hide
        </button>
      </header>
      <div className="min-h-0 flex-1" style={{ anchorName: PLACE }} />
    </section>
  )
}
