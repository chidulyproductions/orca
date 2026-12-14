import { BOT_CREATED_STATUS_LABEL, isBotCreatedKickoff } from './orca'

// Pure helpers over a host status summary. Kept structural (not Orca's summary type) so they
// stay testable.
type SummaryLike = {
  turnOutcome?: string
  usageLimitContinue?: unknown
  lastAssistantMessage?: string
  latestPrompt?: string
}

/** Stuck = the last turn failed, or a free brain is out of today's requests. A turn Chi stopped is not stuck. */
export function summaryStuck(s: SummaryLike | undefined): boolean {
  return s?.turnOutcome === 'failure' || s?.usageLimitContinue !== undefined
}

/** Plain words on one line: the bot's markdown (bold, code, list markers, links) is dropped. */
function oneLine(t: string | undefined): string {
  return (
    (t ?? '')
      // List markers at the start of a line: "- ", "* ", "+ ", "1. ", "1) ".
      .replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+/gm, '')
      // [text](url) → text
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\*\*|__|`/g, '')
      // Orca's summary arrives already on one line, so later list markers sit mid-line.
      .replace(/\s+[-*+]\s+/g, ' · ')
      .replace(/\s+/g, ' ')
      .trim()
  )
}

// Orca's own first-run turn to a new bot; Chi never typed it.
const isOrcaKickoff = (prompt: string): boolean =>
  prompt === BOT_CREATED_STATUS_LABEL || isBotCreatedKickoff(prompt)

/** The bot's last reply; "You: <prompt>" only before it has replied, and never for Orca's kickoff. */
export function summaryPreview(s: SummaryLike | undefined): string | null {
  const reply = oneLine(s?.lastAssistantMessage)
  if (reply) {
    return reply
  }
  const prompt = oneLine(s?.latestPrompt)
  return prompt && !isOrcaKickoff(prompt) ? `You: ${prompt}` : null
}
