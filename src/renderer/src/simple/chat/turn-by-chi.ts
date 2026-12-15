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

/** A message typed at this computer's own Orca window. The host stamps that itself
 *  (`typedBy.by === 'host'`), so it is a positive mark and never the absence of others: a paired
 *  phone, another agent, a routine, a relayed message and Orca's own notices all read false. The
 *  window's handover to a new brain is sent the same way but is not Chi's words. */
function typedHere(row: Row): boolean {
  const body = row.body
  if (body.kind !== 'message' || body.role !== 'user') {
    return false
  }
  if (
    isStructuredAgentSessionCommandEntry(body) ||
    body.typedBy?.by !== 'host' ||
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
  return readHandover(text) === null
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
  submissions: readonly AgentJournalSubmission[]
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
    typedHere(opener) &&
    roots.filter((row) => steeredWords(row, turnId)).every(typedHere)
  )
}
