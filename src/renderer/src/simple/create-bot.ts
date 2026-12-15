import { permissionFor } from './brains'
import { createBot, type Bot, type ExecutionHostId } from './orca'
import { nextRainbowColor } from './rainbow'

/** Every bot made here asks before acting unless the brain's tested quiet mode says otherwise
 *  (Orca's own default is Full access). Claude is the default brain. */
export function makeBot(
  hostId: ExecutionHostId,
  name: string,
  shownColours: readonly string[]
): Promise<Bot> {
  return createBot(hostId, {
    name,
    agent: 'claude',
    permissionMode: permissionFor('claude'),
    avatarColor: nextRainbowColor(shownColours)
  })
}
