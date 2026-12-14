import { describe, expect, it } from 'vitest'
import type { NativeChatMessage } from '../orca'
import type { BotMailCommand } from './bot-mail-command'
import { mailFlowsWithoutOk, mailRecipient, receivedBotMail, type MailFacts } from './bot-mail-ok'

const SESSION = 'c06deaca-bcf9-4d73-af92-8e757d1990a6'
const facts = (over: Partial<MailFacts> = {}): MailFacts => ({
  lastTurnByChi: true,
  sessionId: SESSION,
  self: { id: 'me', hostId: 'local' },
  bots: [
    { id: 'me', name: 'Chief of Staff', hostId: 'local' },
    { id: 'wm', name: 'Wedding Music', hostId: 'local' },
    { id: 'far', name: 'Bills', hostId: 'server' }
  ],
  received: new Map([['msg_1', 'Chief of Staff']]),
  ...over
})
const send = (to: string, from: string | null = null): BotMailCommand => ({
  kind: 'send',
  purpose: 'handoff',
  to,
  subject: 'Build the set list',
  body: null,
  from
})
const reply = (messageId: string, from: string | null = null): BotMailCommand => ({
  kind: 'reply',
  messageId,
  from,
  body: 'Done'
})

describe('mailFlowsWithoutOk', () => {
  it('lets a hand-off through when Chi’s own message started the turn', () => {
    expect(mailFlowsWithoutOk(send('Wedding Music'), facts())).toBe(true)
    expect(mailFlowsWithoutOk(send('wm'), facts())).toBe(true)
    expect(mailFlowsWithoutOk(send('wm', `orca_session_id:${SESSION}`), facts())).toBe(true)
  })

  it('asks when the hand-off claims to come from another chat', () => {
    expect(mailFlowsWithoutOk(send('wm', 'orca_session_id:someone-else'), facts())).toBe(false)
  })

  it('asks when the bot hands work over on its own (a routine, or a turn another bot started)', () => {
    expect(mailFlowsWithoutOk(send('Wedding Music'), facts({ lastTurnByChi: false }))).toBe(false)
  })

  it('asks when the recipient is not exactly one other bot on this computer', () => {
    expect(mailFlowsWithoutOk(send('Nobody'), facts())).toBe(false)
    expect(mailFlowsWithoutOk(send('wedding music'), facts())).toBe(false)
    expect(mailFlowsWithoutOk(send('Bills'), facts())).toBe(false)
    expect(mailFlowsWithoutOk(send('Chief of Staff'), facts())).toBe(false)
    const twins = facts({
      bots: [
        { id: 'me', name: 'Chief of Staff', hostId: 'local' },
        { id: 'a', name: 'Twin', hostId: 'local' },
        { id: 'b', name: 'Twin', hostId: 'local' }
      ]
    })
    expect(mailFlowsWithoutOk(send('Twin'), twins)).toBe(false)
  })

  it('lets an answer through only to mail another bot really sent into this chat', () => {
    const quiet = facts({ lastTurnByChi: false })
    expect(mailFlowsWithoutOk(reply('msg_1'), quiet)).toBe(true)
    expect(mailFlowsWithoutOk(reply('msg_1', `orca_session_id:${SESSION}`), quiet)).toBe(true)
    expect(mailFlowsWithoutOk(reply('msg_2'), quiet)).toBe(false)
    expect(mailFlowsWithoutOk(reply('msg_1', 'orca_session_id:someone-else'), quiet)).toBe(false)
  })
})

describe('mailRecipient', () => {
  it('finds the bot by exact name or id, on this computer, never the sender itself', () => {
    expect(mailRecipient('Wedding Music', facts())?.id).toBe('wm')
    expect(mailRecipient('wm', facts())?.id).toBe('wm')
    expect(mailRecipient('me', facts())).toBeNull()
    expect(mailRecipient('far', facts())).toBeNull()
  })
})

describe('receivedBotMail', () => {
  const msg = (extra: object): NativeChatMessage =>
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; receivedBotMail reads only role, from and the producer linkage.
    ({ id: 'm', role: 'user', blocks: [], ...extra }) as unknown as NativeChatMessage
  const mailFrom = (address: string, name: string | null, bot: boolean, ids: string[]): object => ({
    from: {
      kind: 'agent',
      senders: [{ party: { address }, name, ...(bot ? { bot: true } : {}) }],
      orchestration: {
        message: 'mail-notice',
        messages: ids.map((messageId) => ({ messageId, runId: 'r', from: address }))
      }
    }
  })

  it('lists mail by id with the bot that sent it', () => {
    const got = receivedBotMail([
      msg(mailFrom('orca_session_id:a', 'Chief of Staff', true, ['msg_1', 'msg_2'])),
      msg(mailFrom('orca_session_id:b', null, true, ['msg_3']))
    ])
    expect([...got]).toEqual([
      ['msg_1', 'Chief of Staff'],
      ['msg_2', 'Chief of Staff'],
      ['msg_3', null]
    ])
  })

  it('leaves out mail from anything that is not a bot, sub-agent rows and Chi’s own messages', () => {
    const got = receivedBotMail([
      msg(mailFrom('term_1', 'Worker', false, ['msg_w'])),
      msg({ ...mailFrom('orca_session_id:a', 'Bot', true, ['msg_s']), agentId: 'x' }),
      msg({}),
      msg({ from: { kind: 'agent', senders: [], orchestration: null } })
    ])
    expect(got.size).toBe(0)
  })
})
