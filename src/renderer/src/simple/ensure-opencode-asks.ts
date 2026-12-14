import { OPENCODE_ASK_FILE, OPENCODE_OVERRIDE_FILES, openCodeAskPlan } from './opencode-ask'
import {
  getDiskBaselineSignature,
  isConfirmedFileNotFoundError,
  readBotHomeFile,
  writeBotHomeFile,
  type BotHome
} from './orca'

/** The bot's folder already has OpenCode settings of its own, so they were left alone. */
export class OpenCodeAskBlocked extends Error {}

function readOrNull(home: BotHome, relativePath: string): Promise<string | null> {
  return readBotHomeFile(home, relativePath).catch((error: unknown) => {
    if (isConfirmedFileNotFoundError(error)) {
      return null
    }
    throw error
  })
}

/** Puts OpenCode's ask-first rules in the bot's home folder (where its chats run) before it runs
 *  on OpenCode. Throws, so the brain is not switched, unless the rules are in place. */
export async function ensureOpenCodeAsks(home: BotHome): Promise<void> {
  const [existing, ...others] = await Promise.all(
    [OPENCODE_ASK_FILE, ...OPENCODE_OVERRIDE_FILES].map((file) => readOrNull(home, file))
  )
  const plan = openCodeAskPlan(
    existing ?? null,
    others.some((other) => other !== null)
  )
  if (plan.kind === 'ready') {
    return
  }
  if (plan.kind === 'blocked') {
    throw new OpenCodeAskBlocked(
      'This bot’s folder already has its own OpenCode settings, so it stays on its brain. Check its opencode.json in Advanced.'
    )
  }
  // Only writes if the file is still as just read (missing stays missing), so nothing is clobbered.
  const result = await writeBotHomeFile(home, OPENCODE_ASK_FILE, plan.content, {
    expectedSignature: getDiskBaselineSignature(existing ?? ''),
    allowMissing: existing === null
  })
  if (!result.ok) {
    throw new Error(
      `${OPENCODE_ASK_FILE} changed while it was being written (${result.diskConflict})`
    )
  }
}
