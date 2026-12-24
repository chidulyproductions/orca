import { afterEach, expect, it, vi } from 'vitest'
import { makeBot } from './create-bot'

const create = vi.hoisted(() => vi.fn(async (_host: string, _input: object) => ({})))
vi.mock('./orca', async (original) => ({ ...(await original<object>()), createBot: create }))
afterEach(() => vi.clearAllMocks())

it('makes a bot that asks before acting, an imported one too, with what the old bot said', async () => {
  await makeBot('local', 'Gig Bot', [])
  expect(create.mock.calls[0]?.[1]).toMatchObject({ agent: 'claude', permissionMode: 'ask' })
  expect(create.mock.calls[0]?.[1]).not.toHaveProperty('importFrom')
  await makeBot('local', 'Set Lists', [], 'Who I am: …')
  expect(create.mock.calls[1]?.[1]).toMatchObject({
    permissionMode: 'ask',
    importFrom: {
      app: 'export',
      name: 'Set Lists',
      path: 'import/old-bot-reply.md',
      reply: 'Who I am: …'
    }
  })
})
