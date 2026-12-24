// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BotLookSection } from './BotLookSection'
import { BotAvatarIntakeFailure, botRefKey, type Bot } from './orca'
import { DEFAULT_PREFS, PREFS_KEY, parseSimplePrefs, shapeFor } from './simple-prefs'
import type { Offline } from './use-computers'
import { updateSimplePrefs } from './simple-prefs-store'

const orca = vi.hoisted(() => ({
  uploadBotAvatar: vi.fn(async () => ({})),
  updateBot: vi.fn(async () => ({})),
  avatarPngFromBlob: vi.fn(async () => 'PNG'),
  useBotAvatarLook: () => ({ src: 'data:image/png;base64,PNG', outfit: null })
}))
const offline = vi.hoisted((): { now: Offline | null } => ({ now: null }))
vi.mock('./use-computers', async (original) => ({
  ...(await original<object>()),
  useOffline: () => offline.now
}))
vi.mock('./orca', async (original) => ({ ...(await original<object>()), ...orca }))

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the section reads only these fields.
const bot = { hostId: 'local', id: 'b', name: 'Maker', avatar: null } as Bot
const pick = () =>
  fireEvent.change(screen.getByLabelText('Picture file'), {
    target: { files: [new File(['x'], 'me.png', { type: 'image/png' })] }
  })

beforeEach(() => {
  vi.clearAllMocks()
  offline.now = null
  updateSimplePrefs(() => DEFAULT_PREFS)
})
afterEach(cleanup)

it('saves the shape for this bot', () => {
  render(<BotLookSection bot={bot} color="#ef4444" />)
  fireEvent.click(screen.getByRole('button', { name: 'Shape leaf' }))
  const saved = parseSimplePrefs(localStorage.getItem(PREFS_KEY))
  expect(shapeFor(saved, botRefKey(bot))).toBe('leaf')
})

it('gives the bot the picked picture, and says why one can’t be used', async () => {
  render(<BotLookSection bot={bot} color="#ef4444" />)
  // Nothing to remove yet.
  expect(screen.queryByRole('button', { name: 'Remove picture' })).toBeNull()
  pick()
  await waitFor(() => expect(orca.uploadBotAvatar).toHaveBeenCalledWith(bot, 'PNG'))
  await screen.findByRole('button', { name: 'Choose a picture…' })
  orca.avatarPngFromBlob.mockRejectedValueOnce(new BotAvatarIntakeFailure('too_small'))
  pick()
  expect((await screen.findByRole('alert')).textContent).toMatch(/too small/)
  expect(orca.uploadBotAvatar).toHaveBeenCalledTimes(1)
})

it('takes one change at a time, also when the card was closed in between', async () => {
  let saved: (bot: object) => void = () => undefined
  orca.uploadBotAvatar.mockImplementationOnce(() => new Promise((resolve) => (saved = resolve)))
  render(<BotLookSection bot={bot} color="#ef4444" />)
  pick()
  cleanup()
  render(<BotLookSection bot={bot} color="#ef4444" />)
  const button = () => screen.getByRole<HTMLButtonElement>('button', { name: /Saving|Choose/ })
  expect(button().disabled).toBe(true)
  pick()
  await waitFor(() => expect(orca.uploadBotAvatar).toHaveBeenCalledTimes(1))
  saved({})
  await waitFor(() => expect(button().disabled).toBe(false))
})

it('can’t change the picture while the bot’s computer is out of reach', () => {
  offline.now = { kind: 'offline', environmentId: 'e', canReconnect: true }
  render(<BotLookSection bot={{ ...bot, avatar: 'upload:1' }} color="#ef4444" />)
  const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Remove picture' })
  expect(button.disabled).toBe(true)
})

it('takes the picture off again, and leaves one of Orca’s own drawings alone', () => {
  const { rerender } = render(<BotLookSection bot={{ ...bot, avatar: 'upload:1' }} color="#fff" />)
  fireEvent.click(screen.getByRole('button', { name: 'Remove picture' }))
  expect(orca.updateBot).toHaveBeenCalledWith({ ...bot, avatar: 'upload:1' }, { avatar: null })
  rerender(<BotLookSection bot={{ ...bot, avatar: 'mascot:A1' }} color="#fff" />)
  expect(screen.queryByRole('button', { name: 'Remove picture' })).toBeNull()
})
