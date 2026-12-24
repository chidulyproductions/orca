import { useSyncExternalStore } from 'react'
import {
  LOCAL_EXECUTION_HOST_ID,
  closeWorkspaceBrowserTab,
  folderWorkspaceKey,
  useAppStore,
  type Bot,
  type BrowserPage,
  type BrowserWorkspace
} from './orca'

const NONE: readonly BrowserWorkspace[] = []

/** The folder a bot's own web pages belong to. */
export const botPlace = (bot: Pick<Bot, 'folderWorkspaceId'>): string =>
  folderWorkspaceKey(bot.folderWorkspaceId)

/** The web pages a bot has open in Orca's browser. A server's bot has its pages on the server. */
export function useBotPages(
  bot: Pick<Bot, 'hostId' | 'folderWorkspaceId'>
): readonly BrowserWorkspace[] {
  return useAppStore((s) =>
    bot.hostId === LOCAL_EXECUTION_HOST_ID ? (s.browserTabsByWorktree[botPlace(bot)] ?? NONE) : NONE
  )
}

// Sites out in the world. Anything else is, or can be, served from files on this Mac.
function isOutside(url: string): boolean {
  if (url === '' || url === 'about:blank') {
    return true
  }
  try {
    const { protocol, hostname, port } = new URL(url)
    return (
      /^https?:$/.test(protocol) &&
      // A name out in the world can lead back to this Mac (localtest.me:8000). What serves files here
      // nearly always has a port of its own; a site hardly ever does.
      port === '' &&
      /\.[a-z][a-z0-9-]*$/i.test(hostname) &&
      !/\.(?:local|localhost|internal|home|lan)$/i.test(hostname)
    )
  } catch {
    return false
  }
}

/** Whether a page made of files on this Mac is open, whoever opened it. Such a page can take in what
 *  a bot saves and send it out, so while one is open no file is saved without Chi's press. */
export const showsOwnFiles = (
  pages: readonly Pick<BrowserPage, 'url' | 'docLocation'>[]
): boolean => pages.some((page) => Boolean(page.docLocation) || !isOutside(page.url))

export const useOwnFilesPageOpen = (): boolean =>
  useAppStore((s) => Object.values(s.browserPagesByWorkspace).some(showsOwnFiles))

/** What a page is called on its button: its title, else its site. */
export function pageName(page: Pick<BrowserWorkspace, 'title' | 'url'>): string {
  const title = page.title.trim()
  if (title && title !== page.url) {
    return title
  }
  try {
    return new URL(page.url).host || 'New page'
  } catch {
    return 'New page'
  }
}

/** The page to show: the one Chi picked while it is there, else the newest. */
export function pageToShow<P extends { id: string; createdAt: number }>(
  pages: readonly P[],
  picked: string | null
): P | null {
  return (
    pages.find((page) => page.id === picked) ??
    pages.reduce<P | null>((a, b) => (a === null || b.createdAt >= a.createdAt ? b : a), null)
  )
}

export function closePage(page: Pick<BrowserWorkspace, 'id' | 'worktreeId'>): void {
  const tab = useAppStore
    .getState()
    .unifiedTabsByWorktree[page.worktreeId]?.find(
      (each) => each.contentType === 'browser' && each.entityId === page.id
    )
  closeWorkspaceBrowserTab(page.worktreeId, page.id, tab?.id)
}

type Watching = {
  /** Whose screen is open beside the chat, by the bot's key. */
  bot: string | null
  /** The page he picked there. */
  page: string | null
}

let watching: Watching = { bot: null, page: null }
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Orca points out its drawing tool the first time a page is looked at. That button isn't shown here.
const DRAW_HINT_SEEN = 'orca.browser.markup-draw-hint-seen'

export function watch(next: Watching): void {
  localStorage.setItem(DRAW_HINT_SEEN, 'true')
  watching = next
  for (const listener of listeners) {
    listener()
  }
}

export const useWatching = (): Watching => useSyncExternalStore(subscribe, () => watching)
