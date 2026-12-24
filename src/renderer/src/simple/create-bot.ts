import { permissionFor } from './brains'
import { BOT_IMPORT_REPLY_FILE, createBot, type Bot, type ExecutionHostId } from './orca'
import { nextRainbowColor } from './rainbow'

/** Every bot made here asks before acting unless the brain's tested quiet mode says otherwise
 *  (Orca's own default is Full access). Claude is the default brain. */
export function makeBot(
  hostId: ExecutionHostId,
  name: string,
  shownColours: readonly string[],
  /** What a bot in another app wrote about itself: the new one takes over from it. */
  oldBotSaid?: string
): Promise<Bot> {
  return createBot(hostId, {
    name,
    agent: 'claude',
    permissionMode: permissionFor('claude'),
    avatarColor: nextRainbowColor(shownColours),
    // Orca wants a folder of files here. There is none: what the old bot said is all there is, and
    // Orca saves that in the new bot's own folder under this name.
    ...(oldBotSaid === undefined
      ? {}
      : { importFrom: { app: 'export', path: BOT_IMPORT_REPLY_FILE, name, reply: oldBotSaid } })
  })
}
