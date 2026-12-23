// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useContext } from 'react'
import { folderWorkspaceKey, type Bot } from '../orca'
import type * as Orca from '../orca'
import { ConnectGoogleCard } from './ConnectGoogleCard'
import type { GoogleCard } from './simplify-chat'

const world = vi.hoisted(() => {
  const run: { now: object | null } = { now: null }
  const tabs: { now: Record<string, { id: string; entityId: string }[]> } = { now: {} }
  return { run, tabs }
})
vi.mock('../orca', async (original) => {
  const orca = await original<typeof Orca>()
  return {
    ...orca,
    NativeChatBotBlockCardSurface: ({ context }: { context: { messageId: string } }) => {
      const tab = useContext(orca.NativeChatViewTabContext)
      return (
        <button type="button">
          Orca’s card {context.messageId} {tab?.tabId}
        </button>
      )
    },
    useAppStore: (read: (state: object) => unknown) =>
      read({ unifiedTabsByWorktree: world.tabs.now }),
    useGoogleSetupRun: () => world.run.now
  }
})

afterEach(() => {
  cleanup()
  world.run.now = null
  world.tabs.now = {}
})

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the card only hands it on.
const bot = { id: 'b', hostId: 'local', name: 'Maker', folderWorkspaceId: 'f1' } as Bot
const OFFER: GoogleCard = { kind: 'connectorOffer', value: { botId: 'b', source: 'google' } }
const setup = (card: 'path' | 'progress' | 'step'): GoogleCard => ({
  kind: 'googleSetup',
  value: { botId: 'b', runId: 'r1', card }
})
const show = (card: GoogleCard, mayAct = true): HTMLElement =>
  render(
    <ConnectGoogleCard card={card} cardId="m1" line="x" bot={bot} sessionId="s1" mayAct={mayAct} />
  ).container

it('draws Orca’s card, answered under the message it came in', () => {
  const box = show(OFFER)
  expect(screen.getByText(/Orca’s card m1/)).toBeTruthy()
  expect(box.querySelector('[inert]')).toBeNull()
})

it('keeps the card’s state with the chat’s own tab, so a sign-in outlives a look at another bot', () => {
  world.tabs.now = {
    [folderWorkspaceKey('f1')]: [
      { id: 't0', entityId: 'other' },
      { id: 't1', entityId: 's1' }
    ]
  }
  show(OFFER)
  expect(screen.getByText('Orca’s card m1 t1')).toBeTruthy()
})

it('holds its buttons until the bot may be told to go on', () => {
  expect(show(OFFER, false).querySelector('[inert] button')).toBeTruthy()
})

it('says which way works in this window, while that is still open', () => {
  world.run.now = { id: 'r1', state: 'running', mode: 'unchosen' }
  show(setup('path'))
  expect(screen.getByText(/pick “Guide me in my browser”/)).toBeTruthy()
  cleanup()
  world.run.now = { id: 'r1', state: 'running', mode: 'guide-browser' }
  show(setup('path'))
  expect(screen.queryByText(/pick “Guide me in my browser”/)).toBeNull()
})

it('sends a setup that needs Orca’s own browser to Advanced, once, while it runs', () => {
  const advanced = (card: 'path' | 'progress' | 'step', run: object): boolean => {
    world.run.now = { id: 'r1', state: 'running', ...run }
    show(setup(card))
    const there = screen.queryByRole('button', { name: 'Open Advanced' }) !== null
    cleanup()
    return there
  }
  expect(advanced('progress', { mode: 'do-it-for-me' })).toBe(true)
  expect(advanced('progress', { mode: 'guide-here' })).toBe(true)
  expect(advanced('progress', { mode: 'guide-browser' })).toBe(false)
  expect(advanced('progress', { mode: 'do-it-for-me', state: 'done' })).toBe(false)
  expect(advanced('progress', { mode: 'do-it-for-me', id: 'r2' })).toBe(false)
  // A newer copy further down says it.
  expect(advanced('progress', { mode: 'do-it-for-me', cardCopies: { progress: 2 } })).toBe(false)
  expect(advanced('step', { mode: 'do-it-for-me' })).toBe(false)
})
