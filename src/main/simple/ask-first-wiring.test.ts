import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import { makeTestBot } from '../../shared/bots/bot.test-fixture'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { botStructuredSessionWiring } from '../bots/bot-structured-session-wiring'

const at = vi.hoisted(() => ({ home: '' }))
vi.mock('../bots/bot-home', async (actual) => ({
  ...(await actual<object>()),
  botHomeFolder: () => at.home
}))

const kept = vi.hoisted(() => ({ chat: '', stop: vi.fn(async () => true) }))
vi.mock('../provider-relay/provider-relay-chat-drop', async (actual) => ({
  ...(await actual<object>()),
  stopListedDedicatedProviderRelay: kept.stop
}))
vi.mock('../provider-relay/provider-relay-launch-inventory', async (actual) => ({
  ...(await actual<object>()),
  keptProviderRelay: (chat: string) => (chat === kept.chat ? {} : null)
}))

type Wiring = Parameters<typeof botStructuredSessionWiring>[0]

beforeEach(async () => {
  at.home = await mkdtemp(join(tmpdir(), 'ask-first-wiring-'))
})
afterEach(async () => {
  await rm(at.home, { recursive: true, force: true })
})

/** The hook every start of a chat waits for, routines and bot messages included. */
function start(workspaceId: string, provider: string): Promise<void> {
  const bot = makeTestBot({ agent: 'opencode' })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a start reads only the store's bots.
  const deps = {
    store: () => ({ getBots: () => [bot], getRepos: () => [] }),
    bots: {},
    work: {}
  } as unknown as Wiring
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a start reads only these of the record.
  const record = {
    sessionId: 's1',
    provider,
    permissionMode: 'ask',
    location: { workspaceId }
  } as unknown as AgentSessionRecord
  return botStructuredSessionWiring(deps).prepareSessionLaunch(record, at.home)
}

describe('the engine’s start hook', () => {
  it('stops a free bot whose own settings could get round the ask-first rules', async () => {
    await writeFile(join(at.home, 'opencode.json'), '{"plugin":["x"]}')
    const home = folderWorkspaceKey(makeTestBot().folderWorkspaceId)
    await expect(start(home, 'opencode')).rejects.toMatchObject({
      reason: 'launchPreparationFailed'
    })
    expect(kept.stop).not.toHaveBeenCalled()
    await start(home, 'claude')
    await start('folder:someone-elses', 'opencode')
  })

  it('also stops a refused bot that kept running while the app was closed, and still refuses', async () => {
    kept.chat = 's1'
    const home = folderWorkspaceKey(makeTestBot().folderWorkspaceId)
    await start(home, 'opencode')
    expect(kept.stop).not.toHaveBeenCalled()
    await writeFile(join(at.home, 'opencode.json'), '{"plugin":["x"]}')
    kept.stop.mockRejectedValueOnce(new Error('no answer'))
    for (let n = 1; n <= 2; n += 1) {
      await expect(start(home, 'opencode')).rejects.toMatchObject({
        reason: 'launchPreparationFailed'
      })
      expect(kept.stop).toHaveBeenCalledTimes(n)
      expect(kept.stop).toHaveBeenCalledWith('s1')
    }
  })
})
