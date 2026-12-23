// A free brain (OpenCode) ignores Orca's "ask first" setting; its own rules file makes it ask. The
// window checks that file when a chat opens, but a routine or another bot can start a bot nobody is
// looking at, so the engine checks it before every start and refuses when it can't be sure.
import { mkdir, readFile, readdir, realpath, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import {
  agentChatPermissionModes,
  savedChatPermissionMode
} from '../../shared/agent-launch/permissions/agent-chat-permission-support'
import { isDefinitiveAbsence } from '../../shared/errors/definitive-filesystem-absence'
import { getDiskBaselineSignature } from '../../shared/file-write/disk-baseline-signature'
import { ASK_FIRST_WHY } from '../../shared/simple/ask-first-why'
import {
  OPENCODE_ASK_FILE,
  OPENCODE_ASK_FOLDER,
  isOpenCode
} from '../../shared/simple/opencode-ask'
import {
  NOTICED_AFTER_MS,
  placeAskRules,
  type AskRulesHome
} from '../../shared/simple/opencode-ask-place'
import { writeLocalTextFileWithDiskPrecondition } from '../filesystem/local-file-io/local-disk-write-precondition'
import { providerRelayPlacedRun } from '../provider-relay/provider-relay-placed-records'
import {
  keptProviderRelay,
  stopListedDedicatedProviderRelay
} from '../provider-relay/app-provider-relays'
import { AgentSessionPreSpawnError } from '../native-chat/agent-session-wire/providers/structured-agent-session-adapter-errors'

// The chat's Details show the innermost cause's words, so the reason is that cause.
const refused = (why: string): AgentSessionPreSpawnError =>
  new AgentSessionPreSpawnError(new Error(why), { reason: 'launchPreparationFailed' })

const localHome = (folder: string): AskRulesHome => ({
  list: async (inside) =>
    (await readdir(join(folder, inside), { withFileTypes: true })).map((entry) => ({
      name: entry.name,
      isDirectory: entry.isDirectory(),
      isSymlink: entry.isSymbolicLink()
    })),
  read: async (path) => {
    try {
      return await readFile(join(folder, path), 'utf8')
    } catch (error) {
      if (isDefinitiveAbsence(error)) {
        return null
      }
      throw error
    }
  },
  makeFolder: async () => {
    await mkdir(join(folder, OPENCODE_ASK_FOLDER), { recursive: true })
  },
  write: async (text, existing) => {
    const result = await writeLocalTextFileWithDiskPrecondition(
      join(folder, OPENCODE_ASK_FILE),
      text,
      {
        expectedSignature: getDiskBaselineSignature(existing ?? ''),
        allowMissing: existing === null
      }
    )
    if (!result.ok) {
      throw new Error(`${OPENCODE_ASK_FILE} changed while it was being written`)
    }
  }
})

/** The rules may have been written a moment ago, here, by the window or by another start. */
async function letOpenCodeNotice(folder: string): Promise<void> {
  const age = Date.now() - (await stat(join(folder, OPENCODE_ASK_FILE))).mtimeMs
  if (age < NOTICED_AFTER_MS) {
    await wait(NOTICED_AFTER_MS - Math.max(age, 0))
  }
}

/** Before every start of a bot's chat, whoever or whatever started it. Rejects, which stops the
 *  start, unless a chat on OpenCode is known to ask first. */
export async function askFirstBeforeStart(
  chat: Pick<AgentSessionRecord, 'provider' | 'permissionMode'>,
  launchDirectory: string,
  homeFolder: string
): Promise<void> {
  if (!isOpenCode(chat.provider)) {
    return
  }
  const modes = agentChatPermissionModes(chat.provider)
  // In any other mode Orca itself answers yes to what OpenCode asks.
  if (!modes || savedChatPermissionMode(modes, chat.permissionMode) !== 'ask') {
    throw refused(ASK_FIRST_WHY.mode)
  }
  let found: Awaited<ReturnType<typeof placeAskRules>> | 'elsewhere'
  try {
    const [runsIn, home] = await Promise.all([realpath(launchDirectory), realpath(homeFolder)])
    found = runsIn === home ? await placeAskRules(localHome(homeFolder)) : 'elsewhere'
    if (found === 'ready' || found === 'written') {
      await letOpenCodeNotice(homeFolder)
    }
  } catch (error) {
    console.warn('[simple] ask-first check before a start', error)
    throw refused(ASK_FIRST_WHY.unknown)
  }
  if (found === 'blocked' || found === 'elsewhere') {
    throw refused(found === 'blocked' ? ASK_FIRST_WHY.settings : ASK_FIRST_WHY.folder)
  }
}

/** Orca can leave a bot's program running while the app is closed and pick it up again. A refused
 *  one must not carry on unseen, where Stop can't reach it. */
export async function askFirstOrStop(
  chat: AgentSessionRecord,
  launchDirectory: string,
  homeFolder: string
): Promise<void> {
  try {
    await askFirstBeforeStart(chat, launchDirectory, homeFolder)
  } catch (refusal) {
    if (providerRelayPlacedRun(chat) || keptProviderRelay(chat.sessionId)) {
      const stopped = await stopListedDedicatedProviderRelay(chat.sessionId).catch(() => false)
      if (!stopped) {
        console.warn('[simple] a refused bot may still be running', chat.sessionId)
      }
    }
    throw refusal
  }
}
