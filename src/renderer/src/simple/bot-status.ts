import { readReply } from './chat/reply'
import { BOT_CREATED_STATUS_LABEL, isBotCreatedKickoff, isQuietBotResult } from './orca'
import { readHandover } from './chat/finish-on-claude'
import { isRestartLine } from './chat/restart-note'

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

// Mail from another bot, as Orca's summary flattens its envelope onto one line: a banner, the
// subject (and body), then bracketed notes for the receiving agent. The summary carries no sender
// name, only a session address, so the line can't say which bot.
// Several mails in one notice start with Orca's own "[Orca: 2 messages…]" line (seen live).
const MAIL_BANNER = /^(?:\[Orca: [^\]]*\] )?─{2,} From: .*? \([a-z_]+\) ─{2,}(?: Subject:(.*))?$/
// The summary may cut the line anywhere, so a note is dropped from its opening bracket on.
const MAIL_NOTES = / \[(?:Payload|Reply):.*$| ─{2,}.*$| \[Agent mail\..*$/

function mailPreview(prompt: string): string | null {
  const match = MAIL_BANNER.exec(prompt)
  if (!match) {
    return null
  }
  const words = (match[1] ?? '').replace(MAIL_NOTES, '').trim()
  return words ? `From another bot: ${words}` : 'From another bot'
}

/** The bot's last reply; "You: <prompt>" only before it has replied, and never for Orca's kickoff,
 *  another bot's mail, a brain-switch recap, its restart note or Orca's `NO_REPLY` marker. */
export function summaryPreview(s: SummaryLike | undefined): string | null {
  const reply = oneLine(s?.lastAssistantMessage)
  if (reply && !isQuietBotResult(reply)) {
    return reply
  }
  const prompt = oneLine(s?.latestPrompt)
  if (!prompt || isOrcaKickoff(prompt)) {
    return null
  }
  // The window's own recap to a new brain: Chi never typed it. True even if the brain never answers.
  if (readHandover(prompt)) {
    return 'Switched to a new brain'
  }
  if (isRestartLine(prompt)) {
    return 'Picking up after a restart'
  }
  return mailPreview(prompt) ?? `You: ${oneLine(readReply(s?.latestPrompt ?? '').text) || prompt}`
}
