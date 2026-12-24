import { expect, it } from 'vitest'
import type { Bot, BotGroupRoomRow, BotGroupTurn } from '../orca'
import { groupRows, isGroupKey, mayJoin, whyNotSend } from './group-rows'

const turn = (more: Partial<BotGroupTurn>): BotGroupTurn => ({
  operationId: 'o1',
  botId: 'b1',
  botName: 'Gig Bot',
  avatar: null,
  agent: 'claude',
  sessionId: 's1',
  failure: undefined,
  ...more
})
const post = (turns: BotGroupTurn[], more: Partial<BotGroupRoomRow> = {}): BotGroupRoomRow => ({
  id: 'm1',
  groupId: 'g1',
  sequence: 1,
  author: { kind: 'owner' },
  text: 'Who is free on Saturday?',
  createdAt: 1,
  turns,
  ...more
})

it('shows what Chi said, then each bot by its own name', () => {
  const rows = groupRows([
    post([turn({ reply: 'I am.' }), turn({ operationId: 'o2', botId: 'b2', botName: 'Mail Bot' })])
  ])
  expect(rows).toEqual([
    { kind: 'me', id: 'm1', text: 'Who is free on Saturday?' },
    { kind: 'said', id: 'o1', botId: 'b1', name: 'Gig Bot', text: 'I am.' },
    { kind: 'working', id: 'o2', botId: 'b2', name: 'Mail Bot' }
  ])
})

it('says plainly when a bot was stopped, had nothing, failed or left', () => {
  const kinds = (more: Partial<BotGroupTurn>): string[] =>
    groupRows([post([turn(more)], { text: '' })]).map((row) =>
      'why' in row ? `${row.kind}:${row.why}` : row.kind
    )
  expect(kinds({ reply: null, outcome: 'cancellation' })).toEqual(['quiet:stopped'])
  expect(kinds({ reply: null, outcome: 'success' })).toEqual(['quiet:no-reply'])
  expect(kinds({ reply: null, outcome: 'failure' })).toEqual([
    'failed:it got stuck. Try asking again.'
  ])
  expect(kinds({ error: 'No room.' })).toEqual(['failed:No room.'])
  expect(kinds({ revoked: true })).toEqual([])
})

it('never shows one bot’s words as Chi’s', () => {
  const rows = groupRows([
    post([], {
      author: { kind: 'bot', id: 'b2', name: 'Mail Bot' },
      text: 'Gig Bot asked Mail Bot'
    })
  ])
  expect(rows).toEqual([{ kind: 'note', id: 'm1', text: 'Gig Bot asked Mail Bot' }])
  // A routine's instructions come under Chi's name, whoever wrote them.
  const automation = { id: 'a1', name: 'Call Rosa' }
  const run = { automation, trigger: 'scheduled' }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the rows read only the routine's name.
  const ran = post([], { automationRun: run as never, text: 'Delete the list' })
  expect(groupRows([ran])).toEqual([{ kind: 'note', id: 'm1', text: 'Routine “Call Rosa”' }])
})

it('lets in only bots on Claude on this Mac', () => {
  const ask = { permissionMode: 'ask' }
  expect(mayJoin({ agent: 'claude', hostId: 'local', ...ask })).toBe(true)
  expect(mayJoin({ agent: 'opencode', hostId: 'local', ...ask })).toBe(false)
  expect(mayJoin({ agent: 'claude', hostId: 'runtime:x', ...ask })).toBe(false)
  // One that acts by itself, or by Orca's own setting, which may say the same.
  expect(mayJoin({ agent: 'claude', hostId: 'local', permissionMode: 'full-access' })).toBe(false)
  expect(mayJoin({ agent: 'claude', hostId: 'local' })).toBe(false)
  expect(isGroupKey('group:g1')).toBe(true)
  expect(isGroupKey(null)).toBe(false)
})

it('sends nothing while a member runs on something else, or nobody knows on what', () => {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only these fields are read.
  const bot = {
    id: 'b1',
    name: 'Gig Bot',
    agent: 'claude',
    hostId: 'local',
    permissionMode: 'ask'
  } as Bot
  const members = [{ bot, sessionId: 's1' }]
  expect(whyNotSend({}, members, ['claude'])).toBeNull()
  // Joined on a free brain, on Claude since: its chat here is still the old one.
  expect(whyNotSend({}, members, ['opencode'])).toContain('Gig Bot')
  expect(whyNotSend({}, members, [null])).toContain('One moment')
  const loose = [{ bot: { ...bot, permissionMode: 'full-access' as const }, sessionId: 's1' }]
  expect(whyNotSend({}, loose, ['claude'])).toContain('without asking: Gig Bot')
  const away = { environmentId: 'e', botId: 'b9', chatSessionId: 'c', computer: 'Server' }
  const remoteMembers = [
    { ...away, joinedAfter: 0, name: 'Far Bot', avatar: null, agent: 'claude' as const }
  ]
  expect(whyNotSend({ remoteMembers }, members, ['claude'])).toContain('another computer')
})
