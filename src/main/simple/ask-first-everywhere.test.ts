import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OPENCODE_ASK_CONTENT, OPENCODE_ASK_FILE } from '../../shared/simple/opencode-ask'
import { acpLaunchSpecFor } from '../acp/launch/acp-launch-registry'
import {
  acpPermissionModeRequiresAcquisition,
  applyAcpPermissionModeWithDeferral
} from '../acp/options/acp-deferred-permission-mode'
import { withAcpToolFreeFolder } from '../acp/session/acp-tool-free-run'

vi.mock('node:timers/promises', () => ({ setTimeout: async () => {} }))

let data = ''
beforeEach(async () => {
  data = await mkdtemp(join(tmpdir(), 'ask-first-'))
})
afterEach(() => rm(data, { recursive: true, force: true }))

type Part = Parameters<typeof withAcpToolFreeFolder>[1]

it('a nightly tidy-up of a free bot runs in a folder that has the ask-first rules', async () => {
  const found: Record<string, string | null> = {}
  const part = vi.fn(async (basis: { launchDirectory: () => Promise<string> }) => {
    const file = join(await basis.launchDirectory(), OPENCODE_ASK_FILE)
    return { launch: { rules: await readFile(file, 'utf8').catch(() => null) } }
  })
  for (const provider of ['opencode', 'grok']) {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the folder step reads only `toolFree`, the record's provider and the part's `launch`.
    const run = withAcpToolFreeFolder({ dataDirectory: data }, part as unknown as Part)
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: as above.
    const basis = { toolFree: true, record: { provider } } as unknown as Parameters<Part>[0]
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the stub part ignores the identity.
    const { launch } = await run(basis, {} as Parameters<Part>[1])
    found[provider] = 'rules' in launch && typeof launch.rules === 'string' ? launch.rules : null
    await launch.release?.()
  }
  expect(found).toEqual({ opencode: OPENCODE_ASK_CONTENT, grok: null })
})

it('a running free chat takes full access only by starting again, which is where it is refused', async () => {
  for (const mode of ['full-access', 'own'] as const) {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: an agent without a mode selector only has its spec, permission and applied options read.
    const session = {
      spec: acpLaunchSpecFor('opencode'),
      permission: 'ask',
      launchArgsGrantFullAccess: false,
      options: { applied: new Map() },
      turns: { running: false },
      connection: { kept: null }
    } as unknown as Parameters<typeof acpPermissionModeRequiresAcquisition>[0]
    await expect(
      applyAcpPermissionModeWithDeferral(session, mode, { timeoutMs: 1 })
    ).rejects.toThrow(/restart/)
    expect(session.permission).toBe('ask')
    expect(acpPermissionModeRequiresAcquisition(session, mode)).toBe(true)
  }
})
