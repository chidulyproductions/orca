import { OPENCODE_ASK_FILE, OPENCODE_ASK_FOLDER } from '../../../shared/simple/opencode-ask'
import {
  NOTICED_AFTER_MS,
  placeAskRules,
  type AskRulesHome
} from '../../../shared/simple/opencode-ask-place'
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

function askRulesHome(home: BotHome): AskRulesHome {
  return {
    list: (folder) => readBotHomeDir(home, folder),
    read: async (path) => {
      try {
        return await readBotHomeFile(home, path)
      } catch (error) {
        if (isConfirmedFileNotFoundError(error)) {
          return null
        }
        throw error
      }
    },
    makeFolder: () =>
      createRuntimePath(
        {
          target: botTarget(home.bot),
          worktreeId: folderWorkspaceKey(home.bot.folderWorkspaceId),
          worktreePath: home.folderPath
        },
        botHomePath(home, OPENCODE_ASK_FOLDER),
        'directory'
      ),
    // Only writes if the file is still as just read (missing stays missing), so nothing is clobbered.
    write: async (text, existing) => {
      const result = await writeBotHomeFile(home, OPENCODE_ASK_FILE, text, {
        expectedSignature: getDiskBaselineSignature(existing ?? ''),
        allowMissing: existing === null
      })
      if (!result.ok) {
        throw new Error(
          `${OPENCODE_ASK_FILE} changed while it was being written (${result.diskConflict})`
        )
      }
    }
  }
}

async function putAskRules(home: BotHome): Promise<void> {
  const found = await placeAskRules(askRulesHome(home))
  if (found === 'blocked') {
    throw new OpenCodeAskBlocked()
  }
  if (found === 'written') {
    await new Promise((resolve) => setTimeout(resolve, NOTICED_AFTER_MS))
  }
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
