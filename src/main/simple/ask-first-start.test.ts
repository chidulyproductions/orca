import { chmod, mkdir, mkdtemp, readFile, rm, symlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  OPENCODE_ASK_CONTENT,
  OPENCODE_ASK_CONTENT_BEFORE,
  OPENCODE_ASK_FILE
} from '../../shared/simple/opencode-ask'
import { askFirstBeforeStart } from './ask-first-start'

const waits = vi.hoisted((): number[] => [])
vi.mock('node:timers/promises', () => ({
  setTimeout: async (ms: number) => {
    waits.push(ms)
  }
}))

let home = ''
beforeEach(async () => {
  waits.length = 0
  home = await mkdtemp(join(tmpdir(), 'ask-first-'))
})
afterEach(async () => {
  await chmod(home, 0o700)
  await rm(home, { recursive: true, force: true })
})

const start = (
  chat: { provider?: string; permissionMode?: string } = {},
  launchDirectory = home
): Promise<void> =>
  askFirstBeforeStart(
    { provider: 'opencode', permissionMode: 'ask', ...chat },
    launchDirectory,
    home
  )

async function rulesInPlace(): Promise<void> {
  await mkdir(join(home, '.opencode'))
  await writeFile(join(home, OPENCODE_ASK_FILE), OPENCODE_ASK_CONTENT)
  await utimes(join(home, OPENCODE_ASK_FILE), 0, 0)
}

const rules = (): Promise<string | null> =>
  readFile(join(home, OPENCODE_ASK_FILE), 'utf8').catch(() => null)

describe('askFirstBeforeStart', () => {
  it('starts a free bot whose rules are in place, without waiting', async () => {
    await rulesInPlace()
    await start()
    await start({ provider: 'opencode2' })
    expect(waits).toEqual([])
  })

  it('puts missing rules in place, and starts only once OpenCode has had time to see them', async () => {
    await writeFile(join(home, 'opencode.json'), OPENCODE_ASK_CONTENT_BEFORE)
    await Promise.all([start(), start()])
    expect(await rules()).toBe(OPENCODE_ASK_CONTENT)
    expect(waits).toHaveLength(2)
  })

  it('waits for rules the window wrote a moment ago', async () => {
    await mkdir(join(home, '.opencode'))
    await writeFile(join(home, OPENCODE_ASK_FILE), OPENCODE_ASK_CONTENT)
    await start()
    expect(waits).toHaveLength(1)
  })

  it('refuses beside settings that could get round the rules, and changes nothing', async () => {
    await writeFile(join(home, 'opencode.json'), '{"plugin":["x"]}')
    await expect(start()).rejects.toMatchObject({ reason: 'launchPreparationFailed' })
    expect(await rules()).toBeNull()
  })

  it('refuses a rules folder that is a link', async () => {
    await mkdir(join(home, 'elsewhere'))
    await symlink(join(home, 'elsewhere'), join(home, '.opencode'))
    await expect(start()).rejects.toThrow(/own OpenCode settings/)
  })

  it('refuses settings files that are links, even to nothing, and never writes through one', async () => {
    const outside = join(home, 'outside.json')
    await symlink(outside, join(home, 'opencode.json'))
    await expect(start()).rejects.toThrow(/own OpenCode settings/)
    await rm(join(home, 'opencode.json'))
    await mkdir(join(home, '.opencode'))
    await symlink(outside, join(home, OPENCODE_ASK_FILE))
    await expect(start()).rejects.toThrow(/own OpenCode settings/)
    await expect(readFile(outside)).rejects.toThrow()
  })

  it('refuses when it can’t tell', async () => {
    await rulesInPlace()
    await chmod(join(home, OPENCODE_ASK_FILE), 0o000)
    await expect(start()).rejects.toThrow(/couldn’t check/)
  })

  it('refuses any mode in which Orca answers for Chi', async () => {
    await rulesInPlace()
    for (const permissionMode of ['full-access', 'own']) {
      await expect(start({ permissionMode })).rejects.toThrow(/ask first/)
    }
  })

  it('refuses a chat that runs outside the bot’s own folder, where the rules aren’t', async () => {
    await rulesInPlace()
    await mkdir(join(home, 'sub'))
    await expect(start({}, join(home, 'sub'))).rejects.toThrow(/own folder/)
  })

  it('leaves every other brain alone', async () => {
    await start({ provider: 'claude', permissionMode: 'full-access' })
    expect(await rules()).toBeNull()
  })
})
