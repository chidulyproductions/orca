import { brainUpdate, permissionFor, type Brain } from './brains'
import { ensureOpenCodeAsks } from './ensure-opencode-asks'
import { LOCAL_EXECUTION_HOST_ID, updateBot, type Bot, type BotHome } from './orca'

/** The one way the simple window moves a bot to another brain. OpenCode ignores Orca's 'ask'
 *  mode, so before a bot goes onto an OpenCode brain its ask-first rules are written (or found
 *  already in place) in its home folder; if that can't be done, this throws and the bot stays
 *  where it is. Every bot it moves asks before acting. The caller opens the new brain's fresh
 *  chat afterwards (updateBot doesn't move chatSessionId). */
export async function switchBrain(bot: Bot, brain: Brain, home: BotHome | null): Promise<Bot> {
  if (brain.thisMacOnly && bot.hostId !== LOCAL_EXECUTION_HOST_ID) {
    throw new Error(`${brain.label} only runs on this Mac`)
  }
  if (brain.agent === 'opencode') {
    if (!home) {
      throw new Error('The bot’s folder is not loaded yet')
    }
    await ensureOpenCodeAsks(home)
  }
  return updateBot(bot, { ...brainUpdate(brain), permissionMode: permissionFor(brain.agent) })
}
