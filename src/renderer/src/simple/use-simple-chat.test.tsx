// @vitest-environment happy-dom
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Bot } from './orca'
import { useSimpleChat } from './use-simple-chat'

const COMMAND = "orca bot create --offer --name 'Gig Bot' --purpose 'Gigs'"
const world = vi.hoisted(() => {
  const chat: Record<string, unknown> = {}
  const home: { at: { folderPath: string } | null } = { at: null }
  type Entry = { name: string; isDirectory: boolean; isSymlink: boolean }
  const list = vi.fn(async (_home: unknown, _folder: string): Promise<Entry[]> => [])
  return { chat, home, list, respond: vi.fn(async () => ({})) }
})

vi.mock('./orca', async (original) => ({
  ...(await original<object>()),
  useBots: () => [],
  useStructuredAgentSession: () => world.chat,
  useBotHome: () => world.home.at,
  readBotHomeDir: world.list,
  useStructuredPromptResponseHold: () => ({ respond: world.respond, holds: () => false }),
  getStructuredAgentSessionStatusFeed: () => ({
    activate: () => () => undefined,
    subscribeSession: () => () => undefined,
    getSnapshot: () => new Map()
  })
}))
vi.mock('./use-computers', () => ({ useMyDeviceId: () => null, useServerName: () => null }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  world.home.at = null
})

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the hook reads only these fields of its bot.
const bot = { hostId: 'local', id: 'maker', name: 'Maker', agent: 'claude' } as Bot

/** A chat whose newest turn was opened by `typedBy`, with one offer command waiting for an OK. */
function chatOpenedBy(typedBy: object): void {
  const thread = { revision: 1, turnScope: { kind: 'thread' } }
  const blocks = [{ type: 'text', text: 'Make me a gig bot' }]
  const journal = [
    {
      ...thread,
      itemId: 'u1',
      sequence: 1,
      body: { kind: 'message', role: 'user', blocks, typedBy }
    },
    {
      ...thread,
      itemId: 't1',
      sequence: 2,
      body: { kind: 'turn', turnId: 't1', state: 'running', userItemId: 'u1' }
    }
  ]
  const prompt = {
    itemId: 'p1',
    revision: 1,
    sequence: 3,
    turnScope: { kind: 'turn', turnItemId: 't1' },
    body: {
      kind: 'approval',
      title: 'Allow Bash?',
      toolName: 'Bash',
      detail: JSON.stringify({ command: COMMAND }),
      options: [{ id: 'allow', label: 'Allow once', intent: 'allow_once' }]
    }
  }
  world.chat = {
    status: 'ready',
    readCurrent: true,
    isWorking: true,
    messages: [],
    pending: [],
    journalItems: journal,
    liveJournalItems: journal,
    submissions: [],
    prompts: [prompt],
    queuedMessages: { cards: [] }
  }
}

it('answers a bot offer once, with no card, in a turn Chi typed', () => {
  chatOpenedBy({ by: 'host' })
  const { result, rerender } = renderHook(() => useSimpleChat(bot, 's1'))
  rerender()
  expect(world.respond).toHaveBeenCalledTimes(1)
  expect(world.respond).toHaveBeenCalledWith(expect.objectContaining({ itemId: 'p1' }), {
    kind: 'option',
    optionId: 'allow'
  })
  expect(result.current.cards).toEqual([])
})

it('shows the card and answers nothing in anyone else’s turn', () => {
  chatOpenedBy({ by: 'agent' })
  const { result } = renderHook(() => useSimpleChat(bot, 's1'))
  expect(world.respond).not.toHaveBeenCalled()
  expect(result.current.cards).toHaveLength(1)
})

const HOME = '/Users/chi/.orca/bots/maker'

/** A chat another bot's mail opened, with one write to the bot's own description waiting. */
function chatWithNotesWrite(extra: object = {}, file = 'SOUL.md'): void {
  chatOpenedBy({ by: 'agent' })
  world.chat.prompts = [
    {
      itemId: 'p1',
      revision: 1,
      sequence: 3,
      turnScope: { kind: 'turn', turnItemId: 't1' },
      ...extra,
      body: {
        kind: 'approval',
        title: 'Allow Write?',
        toolName: 'Write',
        description: 'SOUL.md',
        detail: JSON.stringify({ file_path: `${HOME}/${file}`, content: '# Maker' }, null, 2),
        options: [{ id: 'allow', label: 'Allow', intent: 'allow_once' }]
      }
    }
  ]
}

const SOUL = { name: 'SOUL.md', isDirectory: false, isSymlink: false }

it('answers a write to the bot’s own notes once, with no card, in anyone’s turn', async () => {
  world.home.at = { folderPath: HOME }
  world.list.mockResolvedValue([SOUL])
  chatWithNotesWrite()
  const { result, rerender } = renderHook(() => useSimpleChat(bot, 's1'))
  rerender()
  await waitFor(() => expect(world.respond).toHaveBeenCalledTimes(1))
  expect(world.respond).toHaveBeenCalledWith(expect.objectContaining({ itemId: 'p1' }), {
    kind: 'option',
    optionId: 'allow'
  })
  // The bot's own home, at its top folder, was what got looked at.
  expect(world.list).toHaveBeenCalledWith({ folderPath: HOME }, '')
  expect(result.current.cards).toEqual([])
})

it('shows the card when the notes file is a link, and answers nothing', async () => {
  world.home.at = { folderPath: HOME }
  world.list.mockResolvedValue([{ ...SOUL, isSymlink: true }])
  chatWithNotesWrite()
  const { result } = renderHook(() => useSimpleChat(bot, 's1'))
  await waitFor(() => expect(result.current.cards).toHaveLength(1))
  expect(world.respond).not.toHaveBeenCalled()
  await waitFor(() =>
    expect(result.current.cards[0]?.card.text).toBe(
      'Wants to write through a link that may lead outside its own folder'
    )
  )
})

it('looks at the very file the approval names, folder by folder', async () => {
  world.home.at = { folderPath: HOME }
  world.list.mockImplementation(async (_home, folder) =>
    folder === ''
      ? [SOUL, { name: 'memory', isDirectory: true, isSymlink: false }]
      : [{ name: 'gigs.md', isDirectory: false, isSymlink: true }]
  )
  chatWithNotesWrite({}, 'memory/gigs.md')
  const { result } = renderHook(() => useSimpleChat(bot, 's1'))
  await waitFor(() => expect(result.current.cards).toHaveLength(1))
  expect(world.list.mock.calls.map(([, folder]) => folder)).toEqual(['', 'memory'])
  expect(world.respond).not.toHaveBeenCalled()
})

it('answers no notes write from a chat that is still catching up', () => {
  world.home.at = { folderPath: HOME }
  world.list.mockResolvedValue([SOUL])
  chatWithNotesWrite()
  world.chat.readCurrent = false
  const { result } = renderHook(() => useSimpleChat(bot, 's1'))
  expect(world.list).not.toHaveBeenCalled()
  expect(world.respond).not.toHaveBeenCalled()
  expect(result.current.cards).toHaveLength(1)
})

it('shows the card when the bot’s folder cannot be looked at', async () => {
  world.home.at = { folderPath: HOME }
  world.list.mockRejectedValue(new Error('offline'))
  chatWithNotesWrite()
  const { result } = renderHook(() => useSimpleChat(bot, 's1'))
  await waitFor(() => expect(result.current.cards).toHaveLength(1))
  expect(world.respond).not.toHaveBeenCalled()
  expect(result.current.cards[0]?.card.text).toBe('Wants to save “SOUL.md”')
})

it('shows the card for a notes write until the bot’s home is known', () => {
  chatWithNotesWrite()
  const { result } = renderHook(() => useSimpleChat(bot, 's1'))
  expect(world.respond).not.toHaveBeenCalled()
  expect(world.list).not.toHaveBeenCalled()
  expect(result.current.cards).toHaveLength(1)
})

it('shows the card for a notes write by a helper the bot started', () => {
  world.home.at = { folderPath: HOME }
  chatWithNotesWrite({ agentId: 'helper-1', parentAgentId: 'main', producerKind: 'subagent' })
  const { result } = renderHook(() => useSimpleChat(bot, 's1'))
  expect(world.respond).not.toHaveBeenCalled()
  expect(world.list).not.toHaveBeenCalled()
  expect(result.current.cards).toHaveLength(1)
})

it('warns on a helper’s card, as on the bot’s, when the file may not be in the bot’s folder', () => {
  world.home.at = { folderPath: HOME }
  chatWithNotesWrite(
    { agentId: 'helper-1', parentAgentId: 'main', producerKind: 'subagent' },
    '../chief-of-staff/SOUL.md'
  )
  const { result } = renderHook(() => useSimpleChat(bot, 's1'))
  expect(result.current.cards[0]?.card.warning).toBe(
    'The window can’t tell whether this file is in this bot’s own folder.'
  )
  expect(world.respond).not.toHaveBeenCalled()
})

it('shows the card for a notes write by a bot that is not on Claude', () => {
  world.home.at = { folderPath: HOME }
  chatWithNotesWrite()
  const other: Bot = { ...bot, agent: 'opencode' }
  const { result } = renderHook(() => useSimpleChat(other, 's1'))
  expect(world.respond).not.toHaveBeenCalled()
  expect(world.list).not.toHaveBeenCalled()
  expect(result.current.cards).toHaveLength(1)
})

it('says where a free-brain bot’s file is, and still leaves its own notes to Chi', () => {
  world.home.at = { folderPath: HOME }
  const free: Bot = { ...bot, agent: 'opencode' }
  const ask = (path: string, extra: object = {}): string[] => {
    chatWithNotesWrite()
    const options = [{ id: 'once', label: 'Allow once', intent: 'allow_once' }]
    const body = { kind: 'approval', title: path, detail: null, options }
    world.chat.prompts = [{ itemId: 'p1', revision: 1, sequence: 3, ...extra, body }]
    world.chat.liveJournalItems = [
      {
        itemId: 'w1',
        revision: 1,
        sequence: 2,
        body: { kind: 'tool-call', name: 'write', state: 'running', input: { path, content: 'x' } }
      }
    ]
    const { result, unmount } = renderHook(() => useSimpleChat(free, 's1'))
    const said = result.current.cards.map(({ card }) => `${card.text} ${card.warning ?? ''}`.trim())
    unmount()
    return said
  }
  expect(ask(`${HOME}/SOUL.md`)).toEqual(['Wants to save “SOUL.md”'])
  expect(ask('/tmp/x.txt')).toEqual([
    'Wants to save “/tmp/x.txt” This file is not in this bot’s own folder.'
  ])
  // A helper's ask is never read from what the bot itself is writing.
  const helper = { agentId: 'helper-1', parentAgentId: 'main', producerKind: 'subagent' }
  expect(ask(`${HOME}/SOUL.md`, helper)).toEqual(['Wants to run something on your Mac'])
  expect(world.respond).not.toHaveBeenCalled()
  expect(world.list).not.toHaveBeenCalled()
})
