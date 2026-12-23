import {
  OPENCODE_ASK_CONTENT,
  OPENCODE_ASK_CONTENT_BEFORE,
  OPENCODE_ASK_FILE,
  OPENCODE_ASK_FOLDER,
  openCodeAskPlan
} from './opencode-ask'
import {
  botHomeKey,
  botHomePath,
  botTarget,
  createRuntimePath,
  folderWorkspaceKey,
  getDiskBaselineSignature,
  isConfirmedFileNotFoundError,
  readBotHomeDir,
  readBotHomeFile,
  writeBotHomeFile,
  type BotHome
} from './orca'

/** The bot's folder already has OpenCode settings of its own, so they were left alone. */
export class OpenCodeAskBlocked extends Error {
  constructor() {
    super(
      'This bot’s folder already has its own OpenCode settings, so it stays on its brain. Check opencode.json and the .opencode folder in Advanced.'
    )
  }
}

// OpenCode notices a new settings file by itself, within a second when measured on 2.5.1.
const NOTICED_AFTER_MS = 2_000

async function readOrNull(home: BotHome, relativePath: string): Promise<string | null> {
  try {
    return await readBotHomeFile(home, relativePath)
  } catch (error) {
    if (isConfirmedFileNotFoundError(error)) {
      return null
    }
    throw error
  }
}

function makeAskFolder(home: BotHome): Promise<void> {
  const at = {
    target: botTarget(home.bot),
    worktreeId: folderWorkspaceKey(home.bot.folderWorkspaceId),
    worktreePath: home.folderPath
  }
  return createRuntimePath(at, botHomePath(home, OPENCODE_ASK_FOLDER), 'directory')
}

/** A hand-written opencode.json(c) can't loosen the bot's own rules, but it can add a helper or a
 *  plugin that has none. */
async function hasOwnSettings(home: BotHome, names: readonly string[]): Promise<boolean> {
  const own = names.filter((name) => /^opencode\.jsonc?$/i.test(name))
  const texts = await Promise.all(own.map((name) => readBotHomeFile(home, name)))
  return texts.some((text) => text.trim() !== '' && text !== OPENCODE_ASK_CONTENT_BEFORE)
}

async function putAskRules(home: BotHome): Promise<void> {
  const root = await readBotHomeDir(home, '')
  const own = await hasOwnSettings(
    home,
    root.map((entry) => entry.name)
  )
  if (own) {
    throw new OpenCodeAskBlocked()
  }
  const folder = root.find((entry) => entry.name.toLowerCase() === OPENCODE_ASK_FOLDER)
  if (folder && (folder.isSymlink || !folder.isDirectory)) {
    throw new OpenCodeAskBlocked()
  }
  const beside = folder ? await readBotHomeDir(home, OPENCODE_ASK_FOLDER) : []
  const existing = folder ? await readOrNull(home, OPENCODE_ASK_FILE) : null
  const plan = openCodeAskPlan(
    existing,
    beside.map((entry) => entry.name)
  )
  if (plan === 'ready') {
    return
  }
  if (plan === 'blocked') {
    throw new OpenCodeAskBlocked()
  }
  if (!folder) {
    await makeAskFolder(home)
  }
  // Only writes if the file is still as just read (missing stays missing), so nothing is clobbered.
  const result = await writeBotHomeFile(home, OPENCODE_ASK_FILE, OPENCODE_ASK_CONTENT, {
    expectedSignature: getDiskBaselineSignature(existing ?? ''),
    allowMissing: existing === null
  })
  if (!result.ok) {
    throw new Error(
      `${OPENCODE_ASK_FILE} changed while it was being written (${result.diskConflict})`
    )
  }
  await new Promise((resolve) => setTimeout(resolve, NOTICED_AFTER_MS))
}

// One check per bot at a time: a second one asked for meanwhile waits for the same answer, so it
// never says yes before OpenCode has noticed the file the first one wrote.
const running = new Map<string, Promise<void>>()

/** Puts OpenCode's ask-first rules in the bot's home folder (where its chats run), or finds them
 *  there. Throws unless they are in place and nothing that could get round them is beside them. */
export function ensureOpenCodeAsks(home: BotHome): Promise<void> {
  const key = botHomeKey(home)
  const already = running.get(key)
  if (already) {
    return already
  }
  const check = putAskRules(home).finally(() => running.delete(key))
  running.set(key, check)
  return check
}
