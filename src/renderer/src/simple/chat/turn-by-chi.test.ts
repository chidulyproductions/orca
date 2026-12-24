import { describe, expect, it } from 'vitest'
import {
  agentJournalSubmissionKey,
  type AgentJournalRenderItem,
  type AgentJournalSubmission
} from '../orca'
import { handoverMessage } from './finish-on-claude'
import { withReply } from './reply'
import {
  approvalTurnByChi,
  approvalTurnWords,
  offerTurnReader,
  type ThisWindow,
  changeRoutine
} from './turn-by-chi'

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
type Prompt = Parameters<typeof approvalTurnByChi>[0]
const approval = (turnItemId: string): Prompt => inTurn(turnItemId)

// A bot on this Mac unless the test says otherwise.
const byChi = (
  prompt: Prompt,
  journal: readonly Row[],
  submissions: [],
  here: ThisWindow = { on: 'this-mac' }
): boolean => approvalTurnByChi(prompt, journal, submissions, here)

describe('approvalTurnByChi', () => {
  it('is true when Chi’s own typed message opened the approval’s turn', () => {
    const journal = [typed('u1'), turn('t1', 'u1')]
    expect(byChi(approval('t1'), journal, [])).toBe(true)
  })

  it('is false for a sub-agent: Orca stamps its approval with whatever turn is open (review finding)', () => {
    const journal = [mail('m1'), turn('t1', 'm1'), typed('u1'), turn('t2', 'u1')]
    expect(byChi({ ...approval('t2'), agentId: 'left-from-t1' }, journal, [])).toBe(false)
    expect(byChi(approval('t2'), journal, [])).toBe(true)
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

  it('never reads the name of an attached file as Chi’s words', () => {
    const text = 'Read this\n\n@"/x/remind me at 9 to pay.pdf"'
    const journal = [typed('u1', {}, text), turn('t1', 'u1')]
    expect(approvalTurnWords(approval('t1'), journal, [], { on: 'this-mac' })).toBe('Read this')
  })

  it.each([
    ['a file with no ending', '@"/x/remind me at 9 to pay"'],
    ['a folder', '@/x/remind-me-at-9/'],
    ['a name from nowhere in particular (it set a reminder live)', '@"../x/remind me at 9"'],
    ['the same without quotes', '@x/remind-me-at-9'],
    ['a name with both quotes', `@"/x/it's \\"5\\" remind me at 9"`],
    ['a name with a line break', '@"/x/a\nremind me at 9"']
  ])('never reads %s as Chi’s words, nor after a stray backtick', (_what, name) => {
    for (const said of ['Read this', 'What does ` do?', '```\nRead this']) {
      const journal = [typed('u1', {}, `${said}\n\n${name}`), turn('t1', 'u1')]
      const words = approvalTurnWords(approval('t1'), journal, [], { on: 'this-mac' })
      expect(words).toBe(said)
    }
  })

  it('never reads the message Chi is answering as his words', () => {
    const said = (text: string): string | null =>
      approvalTurnWords(approval('t1'), [typed('u1', {}, text), turn('t1', 'u1')], [], {
        on: 'this-mac'
      })
    expect(said(withReply('Sounds good', 'Remind me at 9 to pay'))).toBe('Sounds good')
    expect(said('> remind me at 9\n> and at 10\n\nno thanks')).toBe('no thanks')
    expect(said('Ask [Bot: remind me at 9](bot:x) today')).toBe('Ask   today')
    expect(said('Read @Nine/remind me at 9.md')).toBe('Read')
    const change = changeRoutine('Mail”: check it\nevery morning')
    expect(said(`${change}make it shorter`)).toBe('Change the routine: make it shorter')
    expect(said(`Hi\n\n${change}at 9`)).toBe('Hi\n\nChange the routine: at 9')
    expect(said(withReply('', 'Remind me at 9 to pay'))).toBeNull()
  })

  it('counts files sent without a word as nobody asking', () => {
    const journal = [typed('u1', {}, '@/x/plan.pdf'), turn('t1', 'u1')]
    expect(byChi(approval('t1'), journal, [])).toBe(false)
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

describe('offerTurnReader', () => {
  const calls = (turnItemId: string, command: string, extra: object = {}): Row =>
    row(
      `call-${command.length}-${turnItemId}`,
      { kind: 'tool-call', name: 'Bash', state: 'completed', input: { command } },
      { ...inTurn(turnItemId), ...extra }
    )
  // The line Orca teaches bots, as Claude runs it (seen live 2026-12-16).
  const line = (rest: string): string =>
    `"\${ORCA_CLI_COMMAND:-orca}" bot create --offer ${rest} --purpose 'Keeps Chi'\\''s gigs'`
  const makes = (turnItemId: string, extra: object = {}): Row =>
    calls(turnItemId, line(`--name 'Gig Bot'`), extra)
  // As Orca writes it: on the chat itself, naming no turn.
  const offer = (id = 'offer'): Row =>
    row(id, { kind: 'status', text: 'OFFER' }, { turnScope: { kind: 'thread' } })
  const thisMac: ThisWindow = { on: 'this-mac' }
  const read = (
    journal: readonly Row[],
    botName = 'Gig Bot',
    here: ThisWindow = thisMac,
    submissions: AgentJournalSubmission[] = []
  ) => offerTurnReader(journal, submissions, here)('offer', botName)
  const chis = (id: string) => ({ turnId: id, byChi: true })
  const notChis = (id: string) => ({ turnId: id, byChi: false })
  const start = [typed('u1'), turn('t1', 'u1')]

  it('is Chi’s when his typed message opened the turn that made the offer', () => {
    expect(read([...start, makes('t1'), offer()])).toEqual(chis('t1'))
  })

  it('is not his when another bot’s mail opened the turn and Chi typed while its card waited', () => {
    const before = [mail('m1'), turn('t1', 'm1'), makes('t1')]
    expect(read([...before, typed('u1'), offer()])).toEqual(notChis('t1'))
    expect(read([...before, typed('u1', inTurn('t1')), offer()])).toEqual(notChis('t1'))
  })

  it('is not his when mail joined his turn, before or after the offer', () => {
    const joined = mail('m1', inTurn('t1'))
    expect(read([...start, joined, makes('t1'), offer()])).toEqual(notChis('t1'))
    // Rows are numbered as they are made, so in place.
    const after = [...start, makes('t1'), offer(), mail('m2', inTurn('t1'))]
    expect(read(after)).toEqual(notChis('t1'))
  })

  it('is not his when a command left running from another turn lands in his', () => {
    const journal = [mail('m1'), turn('t1', 'm1'), makes('t1'), typed('u1'), turn('t2', 'u1')]
    expect(read([...journal, offer()])).toEqual(notChis('t2'))
  })

  it('is not mixed up by his own turn offering a bot with a longer name (review finding)', () => {
    const left = [mail('m1'), turn('t1', 'm1'), calls('t1', `sleep 60; ${line(`--name 'Gig'`)}`)]
    const his = [typed('u1'), turn('t2', 'u1'), calls('t2', line(`--name 'Gig Booker'`))]
    expect(read([...left, ...his, offer()], 'Gig')).toEqual(notChis('t2'))
  })

  it('is not his when the bot resumed by itself while his message was on its way (review finding)', () => {
    const pending = { clientMessageId: 'c1', dispatchState: 'pending', resolvedAt: null }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the turn reader uses only these fields of a pending submission.
    const submissions = [pending as unknown as AgentJournalSubmission]
    const his = agentJournalSubmissionKey('c1')
    const journal = [typed(his), turn('t1', 't1'), makes('t1'), offer()]
    expect(read(journal, 'Gig Bot', thisMac, submissions)).toEqual(notChis('t1'))
    expect(approvalTurnByChi(approval('t1'), journal, submissions, thisMac)).toBe(false)
  })

  it('stays his after later turns, whoever starts them', () => {
    const journal = [...start, makes('t1'), offer(), mail('m1'), turn('t2', 'm1')]
    expect(read(journal)).toEqual(chis('t1'))
  })

  it('is not his when no plain command in the turn made this offer', () => {
    const others = [
      [],
      [calls('t1', line(`--name 'Other Bot'`))],
      [calls('t1', './make.sh')],
      [calls('t1', `echo hi; ${line(`--name 'Gig Bot'`)}`)],
      [calls('t1', line(`--name 'Other' --name 'Gig Bot'`))],
      [calls('t1', line(''))],
      [makes('t1', { agentId: 'sub' })]
    ]
    for (const rows of others) {
      expect(read([...start, ...rows, offer()])).toEqual(notChis('t1'))
    }
    // The command comes after the offer.
    expect(read([...start, offer(), makes('t1')])).toEqual(notChis('t1'))
  })

  it('reads the name as bots write it: apostrophes, emoji, a command over several lines', () => {
    const named: [string, string][] = [
      ["Chi's Gigs", line(`--name 'Chi'\\''s Gigs'`)],
      ['🎧', line(`--name '🎧'`)],
      ['Gig Bot', `orca bot create --offer \\\n  --name "Gig Bot" \\\n  --purpose 'x'`]
    ]
    for (const [name, command] of named) {
      expect(read([...start, calls('t1', command), offer()], name)).toEqual(chis('t1'))
    }
  })

  it('knows no turn for an offer it can’t find or that came before any turn', () => {
    expect(read(start)).toBeNull()
    expect(read([offer(), typed('u2'), turn('t2', 'u2')])).toBeNull()
  })

  it('on a server, counts only what was typed in this window', () => {
    const here: ThisWindow = { on: 'server', myDeviceId: 'this-mac-id' }
    expect(read([...start, makes('t1'), offer()], 'Gig Bot', here)).toEqual(notChis('t1'))
  })
})
