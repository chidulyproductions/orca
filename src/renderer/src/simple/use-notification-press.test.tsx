// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { chatPaneKey, type Bot, type BotGroup } from './orca'
import { useNotificationPress } from './use-notification-press'

let press: (event: object) => void = () => undefined
const stop = vi.fn()
vi.stubGlobal(
  'window',
  Object.assign(window, {
    api: { ui: { onFocusEditorTab: (heard: typeof press) => ((press = heard), stop) } }
  })
)
afterEach(() => vi.clearAllMocks())

const bot = (id: string, hostId = 'local'): Bot =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the hook reads only these fields.
  ({ id, hostId, folderWorkspaceId: `f-${id}`, name: id }) as Bot

it('opens the bot a pressed notification is about, and nothing for anything else', () => {
  const open = vi.fn()
  const { unmount } = renderHook(() => useNotificationPress([bot('a'), bot('b')], open))
  press({ worktreeId: 'folder:f-b', tabId: 't', paneKey: 't:l', userInitiated: true })
  expect(open).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('b'))
  press({ worktreeId: 'folder:other', tabId: 't', paneKey: 't:l', userInitiated: true })
  // Orca also moves its own tabs about; that is not Chi pressing something.
  press({ worktreeId: 'folder:f-a', tabId: 't', paneKey: 't:l' })
  // A bot's own command to show a chat.
  press({ worktreeId: 'folder:f-a', tabId: 't', userInitiated: true })
  expect(open).toHaveBeenCalledTimes(1)
  unmount()
  expect(stop).toHaveBeenCalledTimes(1)
})

it('opens neither of two bots it can’t tell apart', () => {
  const open = vi.fn()
  renderHook(() => useNotificationPress([bot('a'), bot('a', 'ssh:x')], open))
  press({ worktreeId: 'folder:f-a', tabId: 't', paneKey: 't:l', userInitiated: true })
  expect(open).not.toHaveBeenCalled()
})

it('opens the group when a bot asks from there, not the bot’s own chat', () => {
  const open = vi.fn()
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the hook reads only the id and members.
  const group = { id: 'g1', members: [{ botId: 'a', sessionId: 's1' }] } as BotGroup
  renderHook(() => useNotificationPress([bot('a')], open, [group]))
  const paneKey = chatPaneKey('s1')
  press({ worktreeId: 'folder:f-a', tabId: 't', paneKey, userInitiated: true })
  expect(open).toHaveBeenCalledExactlyOnceWith('group:g1')
})
