// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Bot } from './orca'
import { OpenCodeAskBlocked } from './ensure-opencode-asks'
import { useAskRules } from './use-ask-rules'

const world = vi.hoisted(() => {
  const home: { at: object | null } = { at: { folderPath: '/b1' } }
  return { home, ensure: vi.fn(async (_home: unknown): Promise<void> => undefined) }
})
vi.mock('./orca', () => ({ useBotHome: () => world.home.at }))
vi.mock('./ensure-opencode-asks', () => ({
  OpenCodeAskBlocked: class extends Error {},
  ensureOpenCodeAsks: world.ensure
}))

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the hook reads only these fields of its bot.
const bot = { hostId: 'local', id: 'b1', agent: 'opencode', permissionMode: 'ask' } as Bot

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  world.home.at = { folderPath: '/b1' }
})

it('holds messages until the rules are known to be there, on every open', async () => {
  const first = renderHook(() => useAskRules(bot, 'opencode', true))
  expect(first.result.current.state).toBe('checking')
  await waitFor(() => expect(first.result.current.state).toBe('ready'))
  first.unmount()
  const second = renderHook(() => useAskRules(bot, 'opencode', true))
  expect(second.result.current.state).toBe('checking')
  await waitFor(() => expect(second.result.current.state).toBe('ready'))
  expect(world.ensure).toHaveBeenCalledTimes(2)
})

it('stays held when the rules can’t be trusted, until a new check passes', async () => {
  world.ensure.mockRejectedValueOnce(new OpenCodeAskBlocked())
  const { result } = renderHook(() => useAskRules(bot, 'opencode', true))
  await waitFor(() => expect(result.current.state).toBe('blocked'))
  world.ensure.mockRejectedValueOnce(new Error('host down'))
  act(() => result.current.retry())
  expect(result.current.state).toBe('checking')
  await waitFor(() => expect(result.current.state).toBe('failed'))
  act(() => result.current.retry())
  await waitFor(() => expect(result.current.state).toBe('ready'))
})

it('waits for the bot’s folder and its computer, and checks when both are there', async () => {
  world.home.at = null
  const { result, rerender } = renderHook(({ up }) => useAskRules(bot, 'opencode', up), {
    initialProps: { up: true }
  })
  expect(result.current.state).toBe('checking')
  world.home.at = { folderPath: '/b1' }
  rerender({ up: false })
  expect(world.ensure).not.toHaveBeenCalled()
  rerender({ up: true })
  await waitFor(() => expect(result.current.state).toBe('ready'))
})

it('checks a bot moved onto OpenCode while its chat is open, and never one on Claude', async () => {
  const initialProps: { agent: Bot['agent'] } = { agent: 'claude' }
  const { result, rerender } = renderHook(
    ({ agent }) => useAskRules({ ...bot, agent }, null, true),
    { initialProps }
  )
  expect(result.current.state).toBe('ready')
  expect(world.ensure).not.toHaveBeenCalled()
  rerender({ agent: 'opencode' })
  expect(result.current.state).toBe('checking')
  await waitFor(() => expect(result.current.state).toBe('ready'))
})

it('checks again after its computer was away, without trusting the last answer', async () => {
  const { result, rerender } = renderHook(({ up }) => useAskRules(bot, 'opencode', up), {
    initialProps: { up: true }
  })
  await waitFor(() => expect(result.current.state).toBe('ready'))
  rerender({ up: false })
  rerender({ up: true })
  expect(result.current.state).toBe('checking')
  await waitFor(() => expect(world.ensure).toHaveBeenCalledTimes(2))
})

it('keeps holding the old chat of a bot just moved to Claude', async () => {
  world.ensure.mockRejectedValue(new OpenCodeAskBlocked())
  const moved: Bot = { ...bot, agent: 'claude' }
  const { result, rerender } = renderHook(({ chat }) => useAskRules(moved, chat, true), {
    initialProps: { chat: 'opencode' }
  })
  await waitFor(() => expect(result.current.state).toBe('blocked'))
  rerender({ chat: 'claude' })
  expect(result.current.state).toBe('ready')
  world.ensure.mockReset()
})

it('holds a bot set to anything but ask, whatever its rules file says', async () => {
  const modes: Bot['permissionMode'][] = ['full-access', 'auto', undefined]
  for (const permissionMode of modes) {
    const { result, unmount } = renderHook(() =>
      useAskRules({ ...bot, agent: 'opencode2', permissionMode }, 'opencode2', true)
    )
    expect(result.current.state).toBe('blocked')
    unmount()
  }
})
