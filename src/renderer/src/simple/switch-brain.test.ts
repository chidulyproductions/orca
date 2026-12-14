import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Bot, BotHome } from './orca'
import { BRAINS, type Brain } from './brains'
import { OpenCodeAskBlocked } from './ensure-opencode-asks'
import { switchBrain } from './switch-brain'

const orca = vi.hoisted(() => {
  const calls: string[] = []
  return { calls, files: new Map<string, string>(), writeOk: true, readFails: false }
})

vi.mock('./orca', () => ({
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
  updateBot: vi.fn(async (bot: Bot, updates: Record<string, unknown>) => {
    orca.calls.push(`update ${JSON.stringify(updates)}`)
    return bot
  })
}))

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; switchBrain passes the bot through to updateBot only.
const bot = { hostId: 'local', id: 'b1', name: 'Gig Bot', agent: 'claude' } as Bot
// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the home is only handed to the mocked file calls.
const home = { hostId: 'local', botId: 'b1' } as unknown as BotHome
const brain = (id: Brain['id']): Brain => {
  const found = BRAINS.find((b) => b.id === id)
  if (!found) {
    throw new Error(id)
  }
  return found
}
const updates = () => orca.calls.filter((c) => c.startsWith('update'))

afterEach(() => {
  orca.calls = []
  orca.files = new Map()
  orca.writeOk = true
  orca.readFails = false
  vi.clearAllMocks()
})

describe('switchBrain', () => {
  it('writes the ask rules before ever moving the bot onto an OpenCode brain', async () => {
    await switchBrain(bot, brain('deepseek-free'), home)
    const writeAt = orca.calls.indexOf('write opencode.json')
    const updateAt = orca.calls.findIndex((c) => c.startsWith('update'))
    expect(writeAt).toBeGreaterThanOrEqual(0)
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
    orca.files.set('opencode.jsonc', '{}')
    await expect(switchBrain(bot, brain('deepseek-free'), home)).rejects.toBeInstanceOf(
      OpenCodeAskBlocked
    )
    expect(updates()).toEqual([])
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

  it('never switches onto a brain that can’t run here yet', async () => {
    await expect(switchBrain(bot, brain('gemini-free'), home)).rejects.toThrow()
    expect(orca.calls).toEqual([])
  })

  it('moves to Claude straight away, asking first, with no rules file', async () => {
    await switchBrain(bot, brain('claude'), null)
    expect(orca.calls).toEqual([
      `update ${JSON.stringify({ agent: 'claude', launch: null, permissionMode: 'ask' })}`
    ])
  })
})
