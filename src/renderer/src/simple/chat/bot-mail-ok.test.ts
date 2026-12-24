import { describe, expect, it } from 'vitest'
import type { NativeChatMessage } from '../orca'
import type { BotMailCommand } from './bot-mail-command'
import { mailFlowsWithoutOk, mailRecipient, receivedBotMail, type MailFacts } from './bot-mail-ok'

const SESSION = 'c06deaca-bcf9-4d73-af92-8e757d1990a6'
const facts = (over: Partial<MailFacts> = {}): MailFacts => ({
  turnByChi: true,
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
    expect(mailFlowsWithoutOk(send('Wedding Music'), facts({ turnByChi: false }))).toBe(false)
  })

  it('asks when the recipient is not exactly one other bot on this computer', () => {
    expect(mailFlowsWithoutOk(send('Nobody'), facts())).toBe(false)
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
    const quiet = facts({ turnByChi: false })
    expect(mailFlowsWithoutOk(reply('msg_1'), quiet)).toBe(true)
    expect(mailFlowsWithoutOk(reply('msg_1', `orca_session_id:${SESSION}`), quiet)).toBe(true)
    expect(mailFlowsWithoutOk(reply('msg_2'), quiet)).toBe(false)
    expect(mailFlowsWithoutOk(reply('msg_1', 'orca_session_id:someone-else'), quiet)).toBe(false)
  })
})

describe('mailRecipient', () => {
  it('finds the bot by id or by name in any case, as Orca does, never the sender itself', () => {
    expect(mailRecipient('Wedding Music', facts())?.id).toBe('wm')
    expect(mailRecipient(' wedding music ', facts())?.id).toBe('wm')
    expect(mailRecipient('wm', facts())?.id).toBe('wm')
    expect(mailRecipient('me', facts())).toBeNull()
    expect(mailRecipient('far', facts())).toBeNull()
  })

  it('refuses a name a second bot could also be meant by, here or on another computer', () => {
    const bots = [
      { id: 'me', name: 'Chief of Staff', hostId: 'local' },
      { id: 'a', name: 'Finance', hostId: 'local' },
      { id: 'b', name: 'FINANCE', hostId: 'local' },
      { id: 'c', name: 'Music', hostId: 'local' },
      { id: 'd', name: 'music', hostId: 'server' },
      { id: 'e', name: 'c', hostId: 'local' }
    ]
    expect(mailRecipient('FINANCE', facts({ bots }))).toBeNull()
    expect(mailRecipient('Music', facts({ bots }))).toBeNull()
    // A bot named like another bot's id: Orca would pick the id, so the window picks nobody.
    expect(mailRecipient('c', facts({ bots }))).toBeNull()
  })
})

describe('receivedBotMail', () => {
  type Sender = { address: string; name: string | null; bot?: true; host?: string }
  /** One mail-notice message as Orca writes it: each mail's payload at its recorded range. */
  const notice = (
    sender: Sender,
    mails: { id: string; payload?: string }[],
    extra: object = {}
  ): NativeChatMessage => {
    let text = ''
    const messages = mails.map(({ id, payload }) => {
      text += `──── From: ${sender.address} (question) ────\nSubject: `
      const subject = [text.length, text.length + 2]
      text += 'hi\n'
      const content: Record<string, number[]> = { subject }
      if (payload !== undefined) {
        text += '[Payload: '
        content.payload = [text.length, text.length + payload.length]
        text += `${payload}]\n`
      }
      return { messageId: id, runId: 'r', from: sender.address, content }
    })
    const { address, ...rest } = sender
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; receivedBotMail reads only role, blocks, from and the producer linkage.
    return {
      id: 'm',
      role: 'user',
      blocks: [{ type: 'text', text }],
      from: {
        kind: 'agent',
        senders: [{ party: { address }, ...rest }],
        orchestration: { message: 'mail-notice', messages }
      },
      ...extra
    } as unknown as NativeChatMessage
  }
  const REQUEST = '{"botRequest":{"purpose":"question"}}'
  const ANSWER = '{"botAnswer":{"requestId":"msg_0"}}'
  const bot = (address: string, name: string | null): Sender => ({ address, name, bot: true })

  it('leaves out requests from far back, which older messages loaded into the chat bring along', () => {
    const asked = notice({ address: 'orca_session_id:a', name: 'Bot', bot: true }, [
      { id: 'msg_1', payload: REQUEST }
    ])
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; as `notice`.
    const talk = { id: 't', role: 'user', blocks: [] } as unknown as NativeChatMessage
    const after = (count: number): number =>
      receivedBotMail([asked, ...Array.from({ length: count }, () => talk)]).size
    expect(after(74)).toBe(1)
    expect(after(75)).toBe(0)
  })

  it('lists the requests bots on this computer sent, by id, with the sender’s name', () => {
    const got = receivedBotMail([
      notice(bot('orca_session_id:a', 'Chief of Staff'), [
        { id: 'msg_1', payload: REQUEST },
        { id: 'msg_2', payload: REQUEST }
      ]),
      notice(bot('orca_session_id:b', null), [{ id: 'msg_3', payload: REQUEST }])
    ])
    expect([...got]).toEqual([
      ['msg_1', 'Chief of Staff'],
      ['msg_2', 'Chief of Staff'],
      ['msg_3', null]
    ])
  })

  it('leaves out answers and Orca’s own notes, so bots can’t keep answering each other', () => {
    const got = receivedBotMail([
      notice(bot('orca_session_id:a', 'Bot'), [{ id: 'msg_a', payload: ANSWER }, { id: 'msg_n' }])
    ])
    expect(got.size).toBe(0)
  })

  it('leaves out mail from another computer, whatever that computer says about the sender', () => {
    const far: Sender = { ...bot('dispatch:9', 'Chief of Staff'), host: 'Office server' }
    expect(receivedBotMail([notice(far, [{ id: 'msg_f', payload: REQUEST }])]).size).toBe(0)
  })

  it('leaves out mail from anything that is not a bot, sub-agent rows and Chi’s own messages', () => {
    const worker: Sender = { address: 'term_1', name: 'Worker' }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture, as above.
    const plain = { id: 'p', role: 'user', blocks: [] } as unknown as NativeChatMessage
    const got = receivedBotMail([
      notice(worker, [{ id: 'msg_w', payload: REQUEST }]),
      notice(bot('orca_session_id:a', 'Bot'), [{ id: 'msg_s', payload: REQUEST }], {
        agentId: 'x'
      }),
      plain
    ])
    expect(got.size).toBe(0)
  })
})
