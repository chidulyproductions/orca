import {
  agentJournalItemSubagentId,
  isStructuredAgentSessionCommandEntry,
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

/** A person-side message a turn can take. Pressing a card is not one, and neither is a slash
 *  command (Orca's own reading leaves both out, main/bots/bot-turn-messages.ts). */
function takesPart(row: Row): boolean {
  const body = row.body
  return (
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
  const roots = journal
    .filter((row) => agentJournalItemSubagentId(row) === null)
    .toSorted((a, b) => a.sequence - b.sequence || (a.sequenceIndex ?? 0) - (b.sequenceIndex ?? 0))
  const records = roots.flatMap((row, index) => (row.body.kind === 'turn' ? [{ row, index }] : []))
  if (records.at(-1)?.row.itemId !== turnId) {
    return false
  }
  const previous = records.at(-2)?.index ?? -1
  const opener = structuredAgentTurnAnchors(journal, submissions).get(turnId)
  const taken = roots.filter((row, index) => {
    if (!takesPart(row)) {
      return false
    }
    const steered = row.turnScope?.kind === 'turn' && row.turnScope.turnItemId === turnId
    return steered || (row.itemId === opener && index > previous)
  })
  return taken.length > 0 && taken.every(typedHere)
}
