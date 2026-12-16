// @vitest-environment happy-dom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Bot } from './orca'
import { useSimpleChat } from './use-simple-chat'

const COMMAND = "orca bot create --offer --name 'Gig Bot' --purpose 'Gigs'"
const world = vi.hoisted(() => {
  const chat: Record<string, unknown> = {}
  return { chat, respond: vi.fn(async () => ({})) }
})

vi.mock('./orca', async (original) => ({
  ...(await original<object>()),
  useBots: () => [],
  useStructuredAgentSession: () => world.chat,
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
