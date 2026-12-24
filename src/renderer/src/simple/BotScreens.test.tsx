// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BotPages, BotScreen } from './BotScreens'
import { watch } from './bot-screen'
import { botRefKey, folderWorkspaceKey, type Bot } from './orca'

const world = vi.hoisted(() => {
  const tabs: Record<string, unknown[]> = {}
  return {
    state: { browserTabsByWorktree: tabs, unifiedTabsByWorktree: {} },
    working: false,
    close: vi.fn()
  }
})

vi.mock('./orca', async (original) => ({
  ...(await original<object>()),
  useAppStore: Object.assign((read: (s: unknown) => unknown) => read(world.state), {
    getState: () => world.state
  }),
  BrowserPane: ({ browserTab, isActive }: { browserTab: { id: string }; isActive: boolean }) => (
    <i data-testid={browserTab.id}>{isActive ? 'looked at' : 'behind'}</i>
  ),
  useBrowserGuestPaintRetention: () => world.working,
  useAnyBrowserPageMountAdmission: () => false,
  closeWorkspaceBrowserTab: world.close
}))

const made = (id: string, hostId = 'local'): Bot =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; only these fields are read.
  ({ id, hostId, name: id, folderWorkspaceId: `folder-${id}` }) as Bot
const bot = made('Gig Bot')
const place = folderWorkspaceKey('folder-Gig Bot')
const page = (id: string, createdAt: number) => ({
  id,
  worktreeId: place,
  title: `Page ${id}`,
  url: 'https://example.com/',
  createdAt
})

beforeEach(() => {
  world.state.browserTabsByWorktree = { [place]: [page('a', 1), page('b', 2)] }
  world.working = false
})
afterEach(() => {
  cleanup()
  act(() => watch({ bot: null, page: null }))
  vi.clearAllMocks()
})

it('keeps a page the bot works on alive behind the window, whichever chat is open', () => {
  world.working = true
  render(<BotPages bot={bot} onScreen={false} />)
  act(() => watch({ bot: botRefKey(bot), page: null }))
  expect(screen.getByTestId('a').textContent).toBe('behind')
  expect(screen.getByTestId('b').textContent).toBe('behind')
})

it('shows the newest page beside the chat once asked for, and another on a press', () => {
  render(
    <>
      <BotScreen bot={bot} />
      <BotPages bot={bot} onScreen />
    </>
  )
  expect(screen.queryByText('Page b')).toBeNull()
  act(() => watch({ bot: botRefKey(bot), page: null }))
  expect(screen.getByTestId('b').textContent).toBe('looked at')
  expect(screen.queryByTestId('a')).toBeNull()
  fireEvent.click(screen.getByText('Page a'))
  expect(screen.getByTestId('a').textContent).toBe('looked at')
  expect(screen.getByTestId('b').textContent).toBe('behind')
  fireEvent.click(screen.getByLabelText('Close Page a'))
  expect(world.close).toHaveBeenCalledWith(place, 'a', undefined)
  fireEvent.click(screen.getByText('Hide'))
  expect(screen.queryByText('Page a')).toBeNull()
})

it('has no screen for a bot on a server, whose pages are there', () => {
  const away = made('Gig Bot', 'runtime:office')
  render(<BotScreen bot={away} />)
  act(() => watch({ bot: botRefKey(away), page: null }))
  expect(screen.queryByText('Hide')).toBeNull()
})
