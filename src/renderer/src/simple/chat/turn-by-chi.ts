import {
  agentJournalItemSubagentId,
  isStructuredAgentSessionCommandEntry,
  readAgentJournalTurn,
  structuredAgentTurnAnchors,
  type AgentJournalRenderItem,
  type AgentJournalSubmission
} from '../orca'
import { readHandover } from './finish-on-claude'
import { withoutMentions } from './mentions'
import { commandOf } from './ok-cards'
import { orcaCommandWords } from './orca-command'

type Row = AgentJournalRenderItem

/** Where the bot's chat lives, and so which stamp means "typed in this window". */
export type ThisWindow =
  | { on: 'this-mac' }
  /** `myDeviceId`: this Mac's pairing on that server; null when unknown, and then nothing counts. */
  | { on: 'server'; myDeviceId: string | null }

type TypedBy = Extract<Row['body'], { kind: 'message' }>['typedBy']

/** On a server, 'host' is someone at the server itself, so only this Mac's own pairing counts: not
 *  a phone (relayed or paired) or another computer. An agent's orca command marks itself
 *  (`by: 'agent'`); a program on this Mac that uses the pairing without that mark would pass. */
function stampedHere(typedBy: TypedBy, here: ThisWindow): boolean {
  return here.on === 'this-mac'
    ? typedBy?.by === 'host'
    : here.myDeviceId !== null &&
        typedBy?.by === 'device' &&
        typedBy.deviceId === here.myDeviceId &&
        typedBy.phone === undefined
}

// "Send all" (Advanced) joins waiting messages into one and keeps one sender's stamp, so another
// agent's words can sit in it under this Mac's.
const JOINED_QUEUE = /^Queued #1(?: \(from [^\n]*\))?(?:\n|$)/

const textOf = ({ body }: Row): string =>
  body.kind === 'message'
    ? body.blocks
        .flatMap((block) => (block.type === 'text' ? [block.text.trim()] : []))
        .filter(Boolean)
        .join('\n\n')
    : ''

// The names of attached files are nobody's words, and could say anything. The window puts them last,
// so all from the first one on is left out: Orca's own reading of them misses folders, names with no
// ending and any after a stray backtick. Losing words typed after a path only means a card shows.
const FIRST_FILE = /@(?:["']|[^\s@]*[\\/])/
// So are the lines he quotes: they are what he answers, often the bot's own words.
const QUOTED = /^[^\S\n]*>.*$/gm
// The button on a routine's card starts his message with the routine's name, which a bot wrote.
export const changeRoutine = (name: string): string =>
  `Change the routine “${name.replace(/\s+/g, ' ')}”: `
const ROUTINE_NAME = /^Change the routine “.*”:/gm
const wordsOf = (row: Row): string =>
  withoutMentions(
    textOf(row)
      .replace(QUOTED, '')
      .replace(ROUTINE_NAME, 'Change the routine:')
      .split(FIRST_FILE, 1)[0] ?? ''
  ).trim()

/** A message typed in this window. A positive mark, never the absence of others: a paired phone,
 *  another agent, a routine, a relayed message and Orca's own notices all read false. The window's
 *  handover to a new brain is sent the same way but is not Chi's words. */
function typedHere(row: Row, here: ThisWindow): boolean {
  const body = row.body
  if (body.kind !== 'message' || body.role !== 'user') {
    return false
  }
  if (
    isStructuredAgentSessionCommandEntry(body) ||
    !stampedHere(body.typedBy, here) ||
    body.origin !== undefined ||
    body.from !== undefined ||
    body.sentAs !== undefined
  ) {
    return false
  }
  const text = textOf(row)
  return readHandover(text) === null && !JOINED_QUEUE.test(text)
}

/** A message steered into a running turn that says something to the bot. Chi pressing a card is
 *  his own click, and a slash command says nothing (Orca's own reading leaves commands out,
 *  main/bots/bot-turn-messages.ts); neither changes whose turn it is. */
function steeredWords(row: Row, turnId: string): boolean {
  const body = row.body
  return (
    row.turnScope?.kind === 'turn' &&
    row.turnScope.turnItemId === turnId &&
    body.kind === 'message' &&
    body.role === 'user' &&
    body.origin !== 'card-answer' &&
    !isStructuredAgentSessionCommandEntry(body)
  )
}

type Turns = {
  /** The bot's own rows, in order (sub-agents' left out). */
  roots: Row[]
  /** Every kind of turn record Orca writes, old chats' included; `index` is its place in `roots`. */
  records: { id: string; index: number; openedItself: boolean }[]
  /** The message that opened each turn, as Orca reads it. */
  openers: ReadonlyMap<string, string>
}

function turnsOf(journal: readonly Row[], submissions: readonly AgentJournalSubmission[]): Turns {
  const ordered = journal.toSorted(
    (a, b) => a.sequence - b.sequence || (a.sequenceIndex ?? 0) - (b.sequenceIndex ?? 0)
  )
  const roots = ordered.filter((row) => agentJournalItemSubagentId(row) === null)
  const records = roots.flatMap((row, index) => {
    const turn = readAgentJournalTurn(row.body)
    return turn === null
      ? []
      : [{ id: row.itemId, index, openedItself: turn.userItemId === row.itemId }]
  })
  return { roots, records, openers: structuredAgentTurnAnchors(ordered, submissions) }
}

/** What Chi typed in this turn; null unless his own typed message opened it, with nothing else in it: design §4, "Bots
 *  talking to each other". Read as Orca reads a turn (its opener, plus every message steered into
 *  it), never from "the last message in the chat": Chi typing while a card waits must not turn
 *  another bot's turn into his. Null when the turn's record isn't loaded or has no opener. */
function chisWords(
  turnId: string,
  { roots, records, openers }: Turns,
  here: ThisWindow
): string | null {
  const at = records.findIndex((record) => record.id === turnId)
  // A turn the bot resumed by itself (a background task finished) names itself as its opener. Orca
  // pins it on a message still on its way, which may be one Chi has just typed.
  if (at === -1 || records[at]?.openedItself) {
    return null
  }
  const previous = records[at - 1]?.index ?? -1
  const openerId = openers.get(turnId)
  // The opener must be Chi's own typed message (a card press or a slash command that opened the
  // turn is not), and never one from before the turn record ahead of it.
  const opener = roots.find((row, index) => row.itemId === openerId && index > previous)
  if (opener === undefined) {
    return null
  }
  const said = [opener, ...roots.filter((row) => steeredWords(row, turnId))]
  const words = said.map(wordsOf).join('\n').trim()
  // Files sent without a word ask for nothing, so what stands in them can't pass for Chi's asking.
  return words !== '' && said.every((row) => typedHere(row, here)) ? words : null
}

/** What Chi typed in the turn an approval belongs to, when that turn is his; else null. The approval
 *  names its own turn; null when it
 *  names none, when that turn isn't the newest (the approval outlived its turn), or for a sub-agent:
 *  one left running from another bot's turn is stamped with whatever turn is open now. */
export function approvalTurnWords(
  prompt: Pick<Row, 'turnScope' | 'agentId' | 'parentAgentId' | 'producerKind'>,
  journal: readonly Row[],
  submissions: readonly AgentJournalSubmission[],
  here: ThisWindow
): string | null {
  if (prompt.turnScope?.kind !== 'turn' || agentJournalItemSubagentId(prompt) !== null) {
    return null
  }
  const turnId = prompt.turnScope.turnItemId
  const turns = turnsOf(journal, submissions)
  return turns.records.at(-1)?.id === turnId ? chisWords(turnId, turns, here) : null
}

/** Whether the turn an approval belongs to is Chi's. */
export const approvalTurnByChi = (...args: Parameters<typeof approvalTurnWords>): boolean =>
  approvalTurnWords(...args) !== null

/** The name in a command that is one plain `orca bot create --offer --name …`; null for anything
 *  else, or when it can't be read with certainty. */
function offeredName(row: Row): string | null {
  const command = row.body.kind === 'tool-call' ? commandOf(row.body.input) : null
  // Bots often break a long command over lines with a trailing backslash.
  const words = command === null ? null : orcaCommandWords(command.replace(/\\\n\s*/g, ' '))
  if (words?.[0] !== 'bot' || words[1] !== 'create' || !words.includes('--offer')) {
    return null
  }
  const at = words.indexOf('--name')
  const name = words[at + 1]
  return at === -1 || name === undefined || words.lastIndexOf('--name') !== at ? null : name.trim()
}

/** The turn under way when an offer arrived, and whether the offer is proven to be from Chi's. */
export type OfferTurn = { turnId: string; byChi: boolean }

/** Reads which turn each bot offer in a journal came out of; null when no turn was under way. Orca
 *  writes an offer into the chat without naming its turn, so it is traced: the command that made
 *  the offer names its own turn, and that must be the turn under way when the offer arrived (a
 *  command left running from an earlier turn is not). */
export function offerTurnReader(
  journal: readonly Row[],
  submissions: readonly AgentJournalSubmission[],
  here: ThisWindow
): (itemId: string, botName: string) => OfferTurn | null {
  // Worked out at the first offer, once: most chats have none, and a journal changes as it streams.
  let read: Turns | null = null
  return (itemId, botName) => {
    const turns = (read ??= turnsOf(journal, submissions))
    const at = turns.roots.findIndex((row) => row.itemId === itemId)
    const underWay = turns.records.findLast((record) => record.index < at)
    if (underWay === undefined) {
      return null
    }
    const turnId = underWay.id
    const scope = turns.roots
      .slice(underWay.index + 1, at)
      .findLast((row) => offeredName(row) === botName.trim())?.turnScope
    const fromTurn = scope?.kind === 'turn' && scope.turnItemId === turnId
    return { turnId, byChi: fromTurn && chisWords(turnId, turns, here) !== null }
  }
}
