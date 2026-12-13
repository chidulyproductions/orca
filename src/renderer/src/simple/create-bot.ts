import { permissionFor } from './brains'
import { LOCAL_EXECUTION_HOST_ID, createBot, type Bot } from './orca'
import { nextRainbowColor } from './rainbow'

/** Every bot made here asks before acting unless the brain's tested quiet mode says otherwise
 *  (Orca's own default is Full access). Claude is the default brain. */
export function makeBot(name: string, shownColours: readonly string[]): Promise<Bot> {
  return createBot(LOCAL_EXECUTION_HOST_ID, {
    name,
    agent: 'claude',
    permissionMode: permissionFor('claude'),
    avatarColor: nextRainbowColor(shownColours)
  })
}
