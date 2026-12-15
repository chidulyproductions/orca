import {
  agentJournalItemSubagentId,
  isStructuredAgentSessionCommandEntry,
  readAgentJournalTurn,
  structuredAgentTurnAnchors,
  type AgentJournalRenderItem,
  type AgentJournalSubmission
} from '../orca'
import { readHandover } from './finish-on-claude'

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
  const text = body.blocks
    .flatMap((block) => (block.type === 'text' ? [block.text.trim()] : []))
    .filter(Boolean)
    .join('\n\n')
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

/** Whether the turn an approval belongs to was opened by Chi's own typed message, with nothing
 *  else in it: design §4, "Bots talking to each other". Read from the approval's own turn, as Orca
 *  reads it (the turn's opener, plus every message steered into it), never from "the last message
 *  in the chat": Chi typing while a card waits must not turn another bot's turn into his.
 *  False whenever the journal can't prove it: the approval names no turn, that turn's record isn't
 *  loaded or isn't the newest (the approval outlived its turn), or no opener is found. */
export function approvalTurnByChi(
  prompt: Pick<Row, 'turnScope'>,
  journal: readonly Row[],
  submissions: readonly AgentJournalSubmission[],
  here: ThisWindow
): boolean {
  if (prompt.turnScope?.kind !== 'turn') {
    return false
  }
  const turnId = prompt.turnScope.turnItemId
  const ordered = journal.toSorted(
    (a, b) => a.sequence - b.sequence || (a.sequenceIndex ?? 0) - (b.sequenceIndex ?? 0)
  )
  const roots = ordered.filter((row) => agentJournalItemSubagentId(row) === null)
  // Every kind of turn record Orca writes, old chats' included.
  const records = roots.flatMap((row, index) =>
    readAgentJournalTurn(row.body) === null ? [] : [{ row, index }]
  )
  if (records.at(-1)?.row.itemId !== turnId) {
    return false
  }
  const previous = records.at(-2)?.index ?? -1
  const openerId = structuredAgentTurnAnchors(ordered, submissions).get(turnId)
  // The opener must be Chi's own typed message (a card press or a slash command that opened the
  // turn is not), and never one from before the turn record ahead of it.
  const opener = roots.find((row, index) => row.itemId === openerId && index > previous)
  return (
    opener !== undefined &&
    typedHere(opener, here) &&
    roots.filter((row) => steeredWords(row, turnId)).every((row) => typedHere(row, here))
  )
}
