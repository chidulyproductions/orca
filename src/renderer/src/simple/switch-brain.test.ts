import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OPENCODE_ASK_CONTENT_BEFORE } from '../../../shared/simple/opencode-ask'
import type { Bot, BotHome } from './orca'
import { BRAINS, type Brain } from './brains'
import { OpenCodeAskBlocked, ensureOpenCodeAsks } from './ensure-opencode-asks'
import { switchBrain } from './switch-brain'

const orca = vi.hoisted(() => {
  const calls: string[] = []
  return {
    calls,
    files: new Map<string, string>(),
    links: new Set<string>(),
    writeOk: true,
    readFails: false
  }
})

vi.mock('./orca', () => ({
  LOCAL_EXECUTION_HOST_ID: 'local',
  readBotHomeDir: vi.fn(async (_home: unknown, folder: string) => {
    orca.calls.push(`list ${folder}`)
    if (orca.readFails && folder === '') {
      throw new Error('host down')
    }
    const inside = [...orca.files.keys(), ...orca.links]
      .filter((path) => folder === '' || path.startsWith(`${folder}/`))
      .map((path) => path.slice(folder ? folder.length + 1 : 0))
    return [...new Set(inside.map((path) => path.split('/')[0]))].map((name) => ({
      name,
      isDirectory: inside.some((path) => path.startsWith(`${name}/`)),
      isSymlink: orca.links.has(name)
    }))
  }),
  readBotHomeFile: vi.fn(async (_home: unknown, path: string) => {
    orca.calls.push(`read ${path}`)
    if (orca.readFails) {
      throw new Error('host down')
    }
    const content = orca.files.get(path)
    if (content === undefined) {
      throw Object.assign(new Error('missing'), { missing: true })
    }
    return content
  }),
  isConfirmedFileNotFoundError: (error: unknown) =>
    typeof error === 'object' && error !== null && 'missing' in error,
  getDiskBaselineSignature: () => 'sig',
  writeBotHomeFile: vi.fn(async (_home: unknown, path: string) => {
    orca.calls.push(`write ${path}`)
    return orca.writeOk ? { ok: true } : { ok: false, diskConflict: 'changed' }
  }),
  createRuntimePath: vi.fn(async (_at: unknown, path: string) => {
    orca.calls.push(`mkdir ${path}`)
  }),
  botHomeKey: () => 'b1',
  botHomePath: (_home: unknown, path: string) => path,
  botTarget: () => ({ kind: 'local' }),
  folderWorkspaceKey: (id: string) => id,
  updateBot: vi.fn(async (bot: Bot, updates: Record<string, unknown>) => {
    orca.calls.push(`update ${JSON.stringify(updates)}`)
    return bot
  })
}))

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; switchBrain passes the bot through to updateBot only.
const bot = { hostId: 'local', id: 'b1', name: 'Gig Bot', agent: 'claude' } as Bot
// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the home is only handed to the mocked file calls.
const home = { bot: { hostId: 'local', folderWorkspaceId: 'w' }, folderPath: '/b1' } as BotHome
const brain = (id: Brain['id']): Brain => {
  const found = BRAINS.find((b) => b.id === id)
  if (!found) {
    throw new Error(id)
  }
  return found
}
const updates = () => orca.calls.filter((c) => c.startsWith('update'))

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 500 }))

afterEach(() => {
  vi.useRealTimers()
  orca.calls = []
  orca.links.clear()
  orca.files = new Map()
  orca.writeOk = true
  orca.readFails = false
  vi.clearAllMocks()
})

describe('switchBrain', () => {
  it('writes the ask rules before ever moving the bot onto an OpenCode brain', async () => {
    await switchBrain(bot, brain('deepseek-free'), home)
    const writeAt = orca.calls.indexOf('write .opencode/opencode.json')
    const updateAt = orca.calls.findIndex((c) => c.startsWith('update'))
    expect(writeAt).toBeGreaterThan(orca.calls.indexOf('mkdir .opencode'))
    expect(orca.calls).toContain('mkdir .opencode')
    expect(updateAt).toBeGreaterThan(writeAt)
    expect(updates()).toEqual([
      `update ${JSON.stringify({
        agent: 'opencode',
        launch: { model: 'opencode/deepseek-v4.1-flash-free' },
        permissionMode: 'ask'
      })}`
    ])
  })

  it('never switches when the bot’s folder has OpenCode settings of its own (blocked plan)', async () => {
    orca.files.set('.opencode/agents/build.md', 'allow all')
    await expect(switchBrain(bot, brain('deepseek-free'), home)).rejects.toBeInstanceOf(
      OpenCodeAskBlocked
    )
    expect(updates()).toEqual([])
  })

  it('refuses a hand-written opencode.json in the bot’s folder, and takes the one it used to write', async () => {
    orca.files.set('opencode.json', '{"agents":{"helper":{"permissions":[]}}}')
    await expect(switchBrain(bot, brain('deepseek-free'), home)).rejects.toBeInstanceOf(
      OpenCodeAskBlocked
    )
    orca.files.set('opencode.json', OPENCODE_ASK_CONTENT_BEFORE)
    await switchBrain(bot, brain('deepseek-free'), home)
    expect(updates()).toHaveLength(1)
  })

  it('makes one check of two asked for at once, so neither trips over the other', async () => {
    await Promise.all([ensureOpenCodeAsks(home), ensureOpenCodeAsks(home)])
    expect(orca.calls.filter((c) => /^(mkdir|write)/.test(c))).toEqual([
      'mkdir .opencode',
      'write .opencode/opencode.json'
    ])
  })

  it('never switches when the settings folder is a link to somewhere else', async () => {
    orca.links.add('.opencode')
    await expect(switchBrain(bot, brain('deepseek-free'), home)).rejects.toBeInstanceOf(
      OpenCodeAskBlocked
    )
    expect(orca.calls.filter((c) => c.startsWith('write'))).toEqual([])
  })

  it('never switches when writing the rules fails', async () => {
    orca.writeOk = false
    await expect(switchBrain(bot, brain('deepseek-free'), home)).rejects.toThrow()
    expect(updates()).toEqual([])
  })

  it('never switches when the rules can’t be read', async () => {
    orca.readFails = true
    await expect(switchBrain(bot, brain('deepseek-free'), home)).rejects.toThrow('host down')
    expect(updates()).toEqual([])
  })

  it('never switches onto OpenCode before the bot’s folder is known', async () => {
    await expect(switchBrain(bot, brain('deepseek-free'), null)).rejects.toThrow()
    expect(orca.calls).toEqual([])
  })

  it('never switches a bot on a server to a brain whose key is only on this Mac', async () => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; only the host id is read before the refusal.
    const away = { ...bot, hostId: 'runtime:home' } as unknown as Bot
    await expect(switchBrain(away, brain('gemini-free'), home)).rejects.toThrow()
    expect(orca.calls).toEqual([])
  })

  it('moves to Claude straight away, asking first, with no rules file', async () => {
    await switchBrain(bot, brain('claude'), null)
    expect(orca.calls).toEqual([
      `update ${JSON.stringify({ agent: 'claude', launch: null, permissionMode: 'ask' })}`
    ])
  })
})
