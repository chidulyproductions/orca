// Pure helpers over a host status summary. Kept structural (not Orca's summary type) so they
// stay testable and don't import Orca.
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

const oneLine = (t: string | undefined): string => (t ?? '').replace(/\s+/g, ' ').trim()

/** The bot's last reply; "You: <prompt>" only before it has replied. */
export function summaryPreview(s: SummaryLike | undefined): string | null {
  const reply = oneLine(s?.lastAssistantMessage)
  if (reply) {
    return reply
  }
  const prompt = oneLine(s?.latestPrompt)
  return prompt ? `You: ${prompt}` : null
}
