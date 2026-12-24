// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BRAINS } from './brains'
import { botRefKey, type Bot } from './orca'
import { setAskFirst } from './simple-prefs'
import { updateSimplePrefs } from './simple-prefs-store'
import { useSimpleChat } from './use-simple-chat'

const COMMAND = "orca bot create --offer --name 'Gig Bot' --purpose 'Gigs'"
const world = vi.hoisted(() => {
  const chat: Record<string, unknown> = {}
  const home: { at: { folderPath: string } | null } = { at: null }
  type Entry = { name: string; isDirectory: boolean; isSymlink: boolean }
  const list = vi.fn(async (_home: unknown, _folder: string): Promise<Entry[]> => [])
  const rpc = vi.fn(
    async (_bot: unknown, _method: string, _params: unknown): Promise<unknown> => ({})
  )
  const bots: { all: unknown[] } = { all: [] }
  return { chat, home, list, rpc, bots, filesShown: false, respond: vi.fn(async () => ({})) }
})

vi.mock('./orca', async (original) => ({
  ...(await original<object>()),
  useBots: () => world.bots.all,
  callBotRpc: world.rpc,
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
vi.mock('./bot-screen', () => ({ useOwnFilesPageOpen: () => world.filesShown }))
vi.mock('./use-computers', () => ({ useMyDeviceId: () => null, useServerName: () => null }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  world.home.at = null
  world.bots.all = []
})

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the hook reads only these fields of its bot.
const bot = { hostId: 'local', id: 'maker', name: 'Maker', agent: 'claude' } as Bot

/** A chat whose newest turn was opened by `typedBy`, with one offer command waiting for an OK. */
function chatOpenedBy(typedBy: object, said = 'Make me a gig bot'): void {
  const thread = { revision: 1, turnScope: { kind: 'thread' } }
  const blocks = [{ type: 'text', text: said }]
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

it('offers Claude when a free brain’s model is gone and it refuses the message itself', () => {
  chatOpenedBy({ by: 'host' })
  const model = BRAINS.find((b) => b.id === 'deepseek-free')?.model
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the hook reads only these fields of its bot.
  const free = { ...bot, agent: 'opencode', launch: { model } } as Bot
  const rejection = { kind: 'providerRejected', detail: { text: `model not found: ${model}` } }
  const submissions = [{ dispatchState: 'rejected', submittedAt: 1, rejection }]
  world.chat = { ...world.chat, isWorking: false, prompts: [], submissions }
  const { result, rerender } = renderHook(() => useSimpleChat(free, 's1'))
  expect(result.current.limit).toEqual({ brainLabel: 'DeepSeek · free', why: 'gone' })
  // The next message got through.
  world.chat = {
    ...world.chat,
    submissions: [...submissions, { dispatchState: 'accepted', submittedAt: 2 }]
  }
  rerender()
  expect(result.current.limit).toBeNull()
})

it('keeps the daily-limit card when a later message was only taken back', () => {
  chatOpenedBy({ by: 'host' })
  const model = BRAINS.find((b) => b.id === 'deepseek-free')?.model
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the hook reads only these fields of its bot.
  const free = { ...bot, agent: 'opencode', launch: { model } } as Bot
  const failure = { kind: 'providerRejected', detail: { text: 'HTTP 429', audience: 'person' } }
  const body = { kind: 'status', text: 'HTTP 429', failure }
  const journalItems = [
    { itemId: 'f1', revision: 1, sequence: 1, turnScope: { kind: 'thread' }, body }
  ]
  const submissions = [
    { dispatchState: 'rejected', submittedAt: 5, rejection: { kind: 'cancelled' } }
  ]
  world.chat = { ...world.chat, isWorking: false, prompts: [], journalItems, submissions }
  const { result } = renderHook(() => useSimpleChat(free, 's1'))
  expect(result.current.limit).toEqual({ brainLabel: 'DeepSeek · free', why: 'limit' })
})

it('leaves every card to Chi in a group, his own rules and words or not', async () => {
  chatOpenedBy({ by: 'host' })
  // The same card goes without a press in the bot's own chat.
  const own = renderHook(() => useSimpleChat(bot, 'own-chat'))
  await waitFor(() => expect(world.respond).toHaveBeenCalledTimes(1))
  own.unmount()
  world.respond.mockClear()
  const room = renderHook(() => useSimpleChat(bot, 'in-group', null, true))
  await act(async () => undefined)
  expect(room.result.current.cards).toHaveLength(1)
  expect(world.respond).not.toHaveBeenCalled()
})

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

it('leaves a file to Chi while a page made of files on this Mac is open, until it is closed', async () => {
  world.home.at = { folderPath: HOME }
  world.list.mockResolvedValue([SOUL])
  chatWithNotesWrite()
  world.filesShown = true
  const { result, rerender } = renderHook(() => useSimpleChat(bot, 'page-open'))
  await act(async () => undefined)
  expect(world.respond).not.toHaveBeenCalled()
  expect(result.current.cards).toHaveLength(1)
  world.filesShown = false
  rerender()
  await waitFor(() => expect(world.respond).toHaveBeenCalledTimes(1))
})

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

/** A turn opened by `by`, with these commands waiting for an OK, one approval each. */
function chatWithCommands(
  by: string,
  commands: string[],
  extra: object = {},
  said = 'Remind me every day'
): void {
  chatOpenedBy({ by }, said)
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; chatOpenedBy has just put these there.
  const [first] = world.chat.prompts as { body: object }[]
  world.chat.prompts = commands.map((command, i) => ({
    ...first,
    itemId: `p${i + 1}`,
    turnScope: { kind: 'turn', turnItemId: 't1' },
    ...extra,
    body: { ...first?.body, detail: JSON.stringify({ command }) }
  }))
}
const HELPER = { agentId: 'helper-1', parentAgentId: 'main', producerKind: 'subagent' }

it('answers a change to the bot’s own to-do, after looking up whose it is', async () => {
  world.rpc.mockResolvedValue({ item: { owner: { botId: 'maker' } } })
  chatWithCommands('agent', ['orca bot item done 4'])
  const { result } = renderHook(() => useSimpleChat(bot, 's1'))
  await waitFor(() => expect(world.respond).toHaveBeenCalledTimes(1))
  expect(world.rpc.mock.calls[0]?.slice(1)).toEqual([
    'bots.items.owner.show',
    { item: '4', newest: true }
  ])
  expect(result.current.cards).toEqual([])
})

it('shows the card for another bot’s to-do, one it can’t look up, and a helper’s', async () => {
  world.rpc.mockResolvedValue({ item: { owner: { botId: 'chief' } } })
  chatWithCommands('host', ["orca bot item comment 4 --text 'hi'"])
  const other = renderHook(() => useSimpleChat(bot, 's1'))
  await waitFor(() => expect(other.result.current.cards).toHaveLength(1))
  other.unmount()
  world.rpc.mockRejectedValue(new Error('offline'))
  chatWithCommands('host', ['orca bot item done 5'])
  const offline = renderHook(() => useSimpleChat(bot, 's2'))
  await waitFor(() => expect(offline.result.current.cards).toHaveLength(1))
  offline.unmount()
  chatWithCommands('host', ["orca bot item add --title 'A'"], HELPER)
  expect(renderHook(() => useSimpleChat(bot, 's3')).result.current.cards).toHaveLength(1)
  expect(world.respond).not.toHaveBeenCalled()
})

const ROUTINE = "orca automations create --bot Maker --name 'A' --prompt 'B' --trigger daily"

it('answers one routine for the bot itself in a turn Chi typed, and asks about a second', () => {
  world.bots.all = [bot]
  chatWithCommands('host', [ROUTINE, ROUTINE.replace("'A'", "'C'")])
  const { result } = renderHook(() => useSimpleChat(bot, 'r1'))
  expect(world.respond).toHaveBeenCalledTimes(1)
  expect(result.current.cards.map(({ card }) => card.summary)).toEqual(['C\n\nB'])
})

it('counts a routine or reminder Chi pressed himself: the next one in that go asks', () => {
  world.bots.all = [bot, { ...bot, id: 'chief', name: 'Chief' }]
  const reminder = `orca automations create --bot Maker --name 'A' --prompt 'B' --once --by 2026-12-24T09:00:00Z`
  chatWithCommands('host', [ROUTINE.replace('Maker', 'Chief')], {}, 'Remind me at 9 to call')
  const { result, rerender } = renderHook(() => useSimpleChat(bot, 'r8'))
  const pressed = result.current.cards[0]
  expect(pressed).toBeDefined()
  if (pressed) {
    act(() => result.current.answer(pressed.prompt, 'allow'))
  }
  expect(world.respond).toHaveBeenCalledTimes(1)
  chatWithCommands('host', ['ls', reminder], {}, 'Remind me at 9 to call')
  rerender()
  expect(world.respond).toHaveBeenCalledTimes(1)
  expect(result.current.cards).toHaveLength(2)
})

it('answers a one-time reminder only when Chi’s words ask for one', () => {
  world.bots.all = [bot]
  const reminder = `orca automations create --bot Maker --name 'A' --prompt 'B' --once --by 2026-12-24T09:00:00Z`
  chatWithCommands('host', [reminder], {}, 'Read this page and tell me in a few words what it says')
  expect(renderHook(() => useSimpleChat(bot, 'r9')).result.current.cards).toHaveLength(1)
  expect(world.respond).not.toHaveBeenCalled()
  chatWithCommands('host', [reminder], {}, 'Remind me at 9 to call')
  expect(renderHook(() => useSimpleChat(bot, 'r10')).result.current.cards).toEqual([])
  expect(world.respond).toHaveBeenCalledTimes(1)
})

/** One `mkdir` waiting for an OK, with the path Claude says it asks about. */
function chatWithFolder(name: string): void {
  chatWithCommands('agent', [`mkdir -p ${name}`])
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; chatWithCommands has just put it there.
  const [prompt] = world.chat.prompts as { body: object }[]
  world.chat.prompts = [{ ...prompt, body: { ...prompt?.body, blockedPath: `${HOME}/${name}` } }]
}

it('answers a new folder in the bot’s own folder, and asks when a link is there', async () => {
  world.home.at = { folderPath: HOME }
  world.list.mockResolvedValue([SOUL])
  chatWithFolder('sets')
  renderHook(() => useSimpleChat(bot, 'f1'))
  await waitFor(() => expect(world.respond).toHaveBeenCalledTimes(1))
  world.list.mockResolvedValue([{ name: 'away', isDirectory: true, isSymlink: true }])
  chatWithFolder('away/inner')
  const { result } = renderHook(() => useSimpleChat(bot, 'f2'))
  await waitFor(() =>
    expect(result.current.cards[0]?.card.text).toBe(
      'Wants to make a folder where something may lead outside its own folder'
    )
  )
  expect(world.respond).toHaveBeenCalledTimes(1)
})

it('shows the card for a routine nobody typed for, for another bot, or by a helper', () => {
  const chief = { ...bot, id: 'chief', name: 'Chief' }
  world.bots.all = [bot, chief]
  chatWithCommands('agent', [ROUTINE])
  expect(renderHook(() => useSimpleChat(bot, 'r2')).result.current.cards).toHaveLength(1)
  chatWithCommands('host', [ROUTINE.replace('Maker', 'Chief')])
  expect(renderHook(() => useSimpleChat(bot, 'r3')).result.current.cards).toHaveLength(1)
  // Chi typed, but nothing about a routine: a page the bot read could have asked for it.
  chatWithCommands('host', [ROUTINE], {}, 'Summarise this page')
  expect(renderHook(() => useSimpleChat(bot, 'r6')).result.current.cards).toHaveLength(1)
  // The same bot, listed on another computer.
  world.bots.all = [{ ...bot, hostId: 'elsewhere' }]
  chatWithCommands('host', [ROUTINE])
  expect(renderHook(() => useSimpleChat(bot, 'r7')).result.current.cards).toHaveLength(1)
  world.bots.all = [bot, chief]
  chatWithCommands('host', [ROUTINE], HELPER)
  expect(renderHook(() => useSimpleChat(bot, 'r4')).result.current.cards).toHaveLength(1)
  // A second bot by the same name: nobody can say which is meant.
  world.bots.all = [bot, { ...chief, name: 'maker' }]
  chatWithCommands('host', [ROUTINE])
  expect(renderHook(() => useSimpleChat(bot, 'r5')).result.current.cards).toHaveLength(1)
  expect(world.respond).not.toHaveBeenCalled()
})

const SEARCH = "find memory -maxdepth 2 -name '*.md' -exec grep -iHE 'fox' {} +"

/** The notes search waiting for an OK, for the reason Claude gives, after `earlier` commands. */
function chatWithSearch(earlier: string[] = []): void {
  chatWithCommands('agent', [SEARCH])
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; chatWithCommands has just put it there.
  const [prompt] = world.chat.prompts as { body: object }[]
  const decisionReason = "find with '-exec' executes commands or modifies files"
  world.chat.prompts = [{ ...prompt, body: { ...prompt?.body, decisionReason } }]
  world.chat.liveJournalItems = earlier.map((command, i) => ({
    itemId: `c${i}`,
    revision: 1,
    sequence: 1,
    body: { kind: 'tool-call', name: 'Bash', state: 'completed', input: { command } }
  }))
}
const NOTES = { name: 'memory', isDirectory: true, isSymlink: false }

it('answers a search of the bot’s own notes, once it has seen no link in them', async () => {
  world.home.at = { folderPath: HOME }
  world.list.mockImplementation(async (_home, folder) => (folder === '' ? [NOTES] : []))
  chatWithSearch(['ls -1'])
  renderHook(() => useSimpleChat(bot, 'n1'))
  await waitFor(() => expect(world.respond).toHaveBeenCalledTimes(1))
})

it('shows the card for a search through a link, or once the shell may be elsewhere', async () => {
  world.home.at = { folderPath: HOME }
  world.list.mockResolvedValue([{ ...NOTES, isSymlink: true }])
  chatWithSearch()
  const { result } = renderHook(() => useSimpleChat(bot, 'n2'))
  await waitFor(() =>
    expect(result.current.cards[0]?.card.text).toBe(
      'Wants to search its notes through a link that may lead outside its folder'
    )
  )
  world.list.mockResolvedValue([])
  chatWithSearch(['cd work && ls'])
  expect(renderHook(() => useSimpleChat(bot, 'n3')).result.current.cards).toHaveLength(1)
  expect(world.respond).not.toHaveBeenCalled()
})

it('never answers a card already shown to Chi because the look took too long', async () => {
  vi.useFakeTimers()
  try {
    let found: (entries: (typeof SOUL)[]) => void = () => undefined
    world.home.at = { folderPath: HOME }
    world.list.mockImplementation(() => new Promise((resolve) => (found = resolve)))
    chatWithNotesWrite()
    const { result } = renderHook(() => useSimpleChat(bot, 'n4'))
    await act(() => vi.advanceTimersByTimeAsync(20_001))
    expect(result.current.cards).toHaveLength(1)
    found([SOUL])
    await act(() => vi.advanceTimersByTimeAsync(10))
    expect(world.respond).not.toHaveBeenCalled()
  } finally {
    vi.useRealTimers()
  }
})

/** Commands waiting for an OK for Claude's ordinary reason. */
function plainly(commands: string[], extra: object = {}): void {
  chatWithCommands('agent', commands, extra)
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; chatWithCommands has just put these there.
  const prompts = world.chat.prompts as { body: object }[]
  const decisionReason = 'This command requires approval'
  world.chat.prompts = prompts.map((p) => ({ ...p, body: { ...p.body, decisionReason } }))
}

it('answers an exact command Chi allowed for good, and only for that bot', () => {
  world.home.at = { folderPath: HOME }
  localStorage.clear()
  const command = 'orca skills get orca-cli'
  plainly([command])
  const first = renderHook(() => useSimpleChat(bot, 'a1'))
  const shown = first.result.current.cards[0]
  expect(shown?.always?.command).toBe(command)
  if (shown) {
    act(() => first.result.current.allowAlways(shown.prompt))
  }
  // Once: the new rule doesn't answer the same card again.
  expect(world.respond).toHaveBeenCalledTimes(1)
  first.unmount()
  plainly([command, 'orca skills get orca-cli --full'])
  const again = renderHook(() => useSimpleChat(bot, 'a2'))
  expect(world.respond).toHaveBeenCalledTimes(2)
  expect(again.result.current.cards).toHaveLength(1)
  again.unmount()
  plainly([command])
  const other: Bot = { ...bot, id: 'other' }
  expect(renderHook(() => useSimpleChat(other, 'a3')).result.current.cards).toHaveLength(1)
  plainly([command], HELPER)
  const helper = renderHook(() => useSimpleChat(bot, 'a4')).result.current.cards
  expect(helper.map((c) => c.always)).toEqual([null])
  expect(world.respond).toHaveBeenCalledTimes(2)
})

it('shows a card again for ordinary work Chi put under “Ask first”', () => {
  localStorage.clear()
  act(() => updateSimplePrefs((p) => setAskFirst(p, botRefKey(bot), 'lists', true)))
  chatWithCommands('host', ['orca bot list'])
  expect(renderHook(() => useSimpleChat(bot, 'a5')).result.current.cards).toHaveLength(1)
  expect(world.respond).not.toHaveBeenCalled()
})

it('leaves a file save to Chi when he ticks “Ask first” while the window is still looking', async () => {
  localStorage.clear()
  act(() => updateSimplePrefs((p) => setAskFirst(p, botRefKey(bot), 'lists', false)))
  let found: (entries: (typeof SOUL)[]) => void = () => undefined
  world.home.at = { folderPath: HOME }
  world.list.mockImplementation(() => new Promise((resolve) => (found = resolve)))
  chatWithNotesWrite()
  const { result } = renderHook(() => useSimpleChat(bot, 'a6'))
  act(() => updateSimplePrefs((p) => setAskFirst(p, botRefKey(bot), 'files', true)))
  await act(async () => found([SOUL]))
  expect(world.respond).not.toHaveBeenCalled()
  expect(result.current.cards).toHaveLength(1)
  act(() => updateSimplePrefs((p) => setAskFirst(p, botRefKey(bot), 'files', false)))
})
