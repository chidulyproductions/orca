import { beforeEach, expect, it, vi } from 'vitest'
import { newSkill, readSkill } from './bot-skills'
import type * as Orca from './orca'
import type { BotHome } from './orca'

type Entry = { name: string; isDirectory: boolean; isSymlink: boolean }
const dirs = new Map<string, Entry[]>()
const write = vi.fn()
const remove = vi.fn()
vi.mock('./orca', async () => ({
  botHomePath: (_: unknown, path: string) => `/bots/gig/${path}`,
  botTarget: () => ({ kind: 'local' }),
  folderWorkspaceKey: (id: string) => id,
  getDiskBaselineSignature: (text: string) => `sig:${text}`,
  readBotHomeDir: async (_: unknown, path: string) => dirs.get(path) ?? [],
  writeBotHomeFile: (...args: unknown[]) => write(...args),
  deleteRuntimePath: (...args: unknown[]) => remove(...args)
}))
const { ChangedMeanwhile, changeSkill, removeSkill } = await import('./skill-files')

const entry = (name: string, isDirectory: boolean, isSymlink = false): Entry => ({
  name,
  isDirectory,
  isSymlink
})
// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; only the folder is read, by the mocks above.
const home = {
  bot: { folderWorkspaceId: 'w' },
  folderPath: '/bots/gig'
} as unknown as Orca.BotHome satisfies BotHome
const text = newSkill({ name: 'Set list', when: 'a gig', how: 'Open warm.' })?.text ?? ''
const skill = readSkill('set-list', text)

beforeEach(() => {
  vi.resetAllMocks()
  write.mockResolvedValue({ ok: true })
  dirs.clear()
  dirs.set('.', [entry('skills', true)])
  dirs.set('skills', [entry('set-list', true)])
  dirs.set('skills/set-list', [entry('SKILL.md', false)])
})

it('changes a skill only while it still says what Chi was shown', async () => {
  await changeSkill(home, skill, 'new')
  expect(write).toHaveBeenCalledWith(home, 'skills/set-list/SKILL.md', 'new', {
    expectedSignature: `sig:${text}`,
    requireLosslessUtf8: true
  })
  write.mockResolvedValue({ ok: false })
  await expect(changeSkill(home, skill, 'new')).rejects.toBeInstanceOf(ChangedMeanwhile)
})

it('moves the skill’s own folder away, and nothing else', async () => {
  await removeSkill(home, 'set-list')
  expect(remove.mock.calls.map(([, path, whole]) => [path, whole])).toEqual([
    ['/bots/gig/skills/set-list', true]
  ])
  remove.mockClear()
  dirs.set('skills', [])
  await removeSkill(home, 'set-list')
  expect(remove).not.toHaveBeenCalled()
})

it('touches nothing through a link', async () => {
  for (const [path, linked] of [
    ['.', entry('skills', true, true)],
    ['skills', entry('set-list', true, true)]
  ] as const) {
    const before = dirs.get(path) ?? []
    dirs.set(path, [linked])
    await expect(changeSkill(home, skill, 'new')).rejects.toBeInstanceOf(ChangedMeanwhile)
    await expect(removeSkill(home, 'set-list')).rejects.toBeInstanceOf(ChangedMeanwhile)
    dirs.set(path, before)
  }
  dirs.set('skills/set-list', [entry('SKILL.md', false, true)])
  await expect(changeSkill(home, skill, 'new')).rejects.toBeInstanceOf(ChangedMeanwhile)
  expect(write).not.toHaveBeenCalled()
  expect(remove).not.toHaveBeenCalled()
})
