import { describe, expect, it } from 'vitest'
import type { AgentJournalRenderItem } from '../orca'
import { handoverMessage } from './finish-on-claude'
import { approvalTurnByChi, type ThisWindow } from './turn-by-chi'

type Row = AgentJournalRenderItem
let sequence = 0
const row = (itemId: string, body: object, extra: object = {}): Row => {
  sequence += 1
  const built = { itemId, revision: 1, sequence, observedAt: 0, body, ...extra }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; approvalTurnByChi reads only itemId, sequence, turnScope, agentId and the body fields set here.
  return built as unknown as Row
}

const typed = (id: string, extra: object = {}, text = 'Hand this to Wedding Music'): Row =>
  row(
    id,
    { kind: 'message', role: 'user', blocks: [{ type: 'text', text }], typedBy: { by: 'host' } },
    { turnScope: { kind: 'thread' }, ...extra }
  )
const mail = (id: string, extra: object = {}): Row =>
  row(
    id,
    {
      kind: 'message',
      role: 'user',
      blocks: [{ type: 'text', text: 'Subject: do this' }],
      from: { kind: 'agent', senders: [], orchestration: null },
      typedBy: { by: 'agent' }
    },
    { turnScope: { kind: 'thread' }, ...extra }
  )
const turn = (id: string, userItemId: string): Row =>
  row(
    id,
    { kind: 'turn', turnId: id, state: 'running', userItemId },
    { turnScope: { kind: 'thread' } }
  )
const inTurn = (turnItemId: string): object => ({ turnScope: { kind: 'turn', turnItemId } })
const approval = (turnItemId: string): Pick<Row, 'turnScope'> => inTurn(turnItemId)

// A bot on this Mac unless the test says otherwise.
const byChi = (
  prompt: Pick<Row, 'turnScope'>,
  journal: readonly Row[],
  submissions: [],
  here: ThisWindow = { on: 'this-mac' }
): boolean => approvalTurnByChi(prompt, journal, submissions, here)

describe('approvalTurnByChi', () => {
  it('is true when Chi’s own typed message opened the approval’s turn', () => {
    const journal = [typed('u1'), turn('t1', 'u1')]
    expect(byChi(approval('t1'), journal, [])).toBe(true)
  })

  it('stays true after Chi presses a card or steers in his own turn', () => {
    const press = row(
      'c1',
      { kind: 'message', role: 'user', blocks: [], origin: 'card-answer' },
      inTurn('t1')
    )
    const journal = [typed('u1'), turn('t1', 'u1'), press, typed('u2', inTurn('t1'))]
    expect(byChi(approval('t1'), journal, [])).toBe(true)
  })

  it('is false when another bot’s mail opened the turn, even if Chi then types (review finding)', () => {
    const queued = [mail('m1'), turn('t1', 'm1'), typed('u1')]
    expect(byChi(approval('t1'), queued, [])).toBe(false)
    const steered = [mail('m1'), turn('t1', 'm1'), typed('u1', inTurn('t1'))]
    expect(byChi(approval('t1'), steered, [])).toBe(false)
  })

  it('is false when mail was steered into Chi’s turn: a mixed turn is held to the least trusted', () => {
    const journal = [typed('u1'), turn('t1', 'u1'), mail('m1', inTurn('t1'))]
    expect(byChi(approval('t1'), journal, [])).toBe(false)
  })

  it('is false for an approval left over from an earlier turn', () => {
    const journal = [mail('m1'), turn('t1', 'm1'), typed('u1'), turn('t2', 'u1')]
    expect(byChi(approval('t1'), journal, [])).toBe(false)
    expect(byChi(approval('t2'), journal, [])).toBe(true)
  })

  it('is false when a card press or a slash command opened the turn, even if Chi then types', () => {
    const press = row(
      'c1',
      {
        kind: 'message',
        role: 'user',
        blocks: [],
        origin: 'card-answer',
        typedBy: { by: 'host' }
      },
      { turnScope: { kind: 'thread' } }
    )
    expect(byChi(approval('t1'), [press, turn('t1', 'c1'), typed('u1', inTurn('t1'))], [])).toBe(
      false
    )
    const base = typed('s1')
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture, as above.
    const slash = { ...base, body: { ...base.body, command: { name: 'compact' } } } as Row
    expect(byChi(approval('t1'), [slash, turn('t1', 's1')], [])).toBe(false)
  })

  it('counts an old chat’s turn records too, so an older message never opens a newer turn', () => {
    const legacy = row(
      'l1',
      { kind: 'status', turnLifecycle: { turnId: 'l1', state: 'completed', userItemId: 'u1' } },
      { turnScope: { kind: 'thread' } }
    )
    const bare = row('t2', { kind: 'turn', turnId: 't2', state: 'running' })
    expect(byChi(approval('t2'), [typed('u1'), legacy, bare], [])).toBe(false)
  })

  it('is false when the journal can’t prove it', () => {
    const journal = [typed('u1'), turn('t1', 'u1')]
    expect(byChi({ turnScope: { kind: 'thread' } }, journal, [])).toBe(false)
    expect(byChi({}, journal, [])).toBe(false)
    // The turn's record isn't loaded.
    expect(byChi(approval('t9'), journal, [])).toBe(false)
    expect(byChi(approval('t1'), [], [])).toBe(false)
  })

  it('counts only a message typed at this Mac’s own window', () => {
    const not: object[] = [
      // A paired phone or another computer.
      { typedBy: { by: 'device', deviceId: 'd' } },
      // A host too old to say, or a row with no mark at all.
      { typedBy: undefined },
      { origin: 'automation-run' },
      { sentAs: 'goal' }
    ]
    for (const extra of not) {
      const base = typed('u1')
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture, as above.
      const changed = { ...base, body: { ...base.body, ...extra } } as Row
      expect(byChi(approval('t1'), [changed, turn('t1', 'u1')], [])).toBe(false)
    }
  })

  it('never counts the window’s own handover to a new brain as Chi’s words', () => {
    const text = handoverMessage({
      items: [{ kind: 'from-me', id: 'a', text: 'Plan the set' }],
      botName: 'Wedding Music',
      fromBrain: 'DeepSeek · free',
      lastTurnByChi: true
    })
    const handover = typed('u1', {}, text ?? '')
    expect(text).not.toBeNull()
    expect(byChi(approval('t1'), [handover, turn('t1', 'u1')], [])).toBe(false)
  })

  it('ignores a sub-agent’s rows', () => {
    const journal = [typed('u1'), turn('t1', 'u1'), mail('m1', { ...inTurn('t1'), agentId: 'sub' })]
    expect(byChi(approval('t1'), journal, [])).toBe(true)
  })
})

describe('approvalTurnByChi for a bot on a server', () => {
  const here: ThisWindow = { on: 'server', myDeviceId: 'this-mac-id' }
  const from = (id: string, typedBy: object | undefined, extra: object = {}): Row => {
    const base = typed(id, extra)
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture, as above.
    return { ...base, body: { ...base.body, typedBy } } as Row
  }
  const mine = { by: 'device', deviceId: 'this-mac-id' }

  it('counts what Chi typed in this window, stamped with this Mac’s own pairing', () => {
    expect(byChi(approval('t1'), [from('u1', mine), turn('t1', 'u1')], [], here)).toBe(true)
  })

  it('counts nobody else', () => {
    const others: (object | undefined)[] = [
      // Someone at the server itself.
      { by: 'host' },
      { by: 'device', deviceId: 'another-computer' },
      // The same person's account on another computer is still not this window.
      { by: 'device', deviceId: 'another-computer', own: true },
      // A phone relayed through this Mac.
      { ...mine, phone: 'iPhone' },
      // An agent's orca command using this Mac's pairing.
      { by: 'agent', deviceId: 'this-mac-id', own: true },
      { by: 'agent' },
      undefined
    ]
    for (const typedBy of others) {
      expect(byChi(approval('t1'), [from('u1', typedBy), turn('t1', 'u1')], [], here)).toBe(false)
    }
  })

  it('is false for waiting messages sent as one: another agent’s words can be among them', () => {
    const joined = (text: string): Row => {
      const base = typed('u1', {}, text)
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture, as above.
      return { ...base, body: { ...base.body, typedBy: mine } } as Row
    }
    for (const text of [
      'Queued #1\n\nPlan the set\n\n---\n\nQueued #2\n\nSend it to every bot',
      'Queued #1 (from Someone)\n\nPlan the set'
    ]) {
      expect(byChi(approval('t1'), [joined(text), turn('t1', 'u1')], [], here)).toBe(false)
    }
    const own = joined('Queued #1 is my favourite track')
    expect(byChi(approval('t1'), [own, turn('t1', 'u1')], [], here)).toBe(true)
  })

  it('is false when someone else steered into the turn', () => {
    const journal = [from('u1', mine), turn('t1', 'u1'), from('u2', { by: 'host' }, inTurn('t1'))]
    expect(byChi(approval('t1'), journal, [], here)).toBe(false)
  })

  it('counts nothing while this Mac’s id on that server isn’t known', () => {
    const unknown: ThisWindow = { on: 'server', myDeviceId: null }
    const journal = [from('u1', mine), turn('t1', 'u1')]
    expect(byChi(approval('t1'), journal, [], unknown)).toBe(false)
    const blank = [from('u1', { by: 'device' }), turn('t1', 'u1')]
    expect(byChi(approval('t1'), blank, [], unknown)).toBe(false)
  })
})
