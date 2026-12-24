import { botRefKey, parseBotAvatar, useBotAvatarLook, type Bot } from './orca'
import { shapeFor, type BotShape } from './simple-prefs'
import { useSimplePrefsState } from './simple-prefs-store'

/** Whether the bot has a picture of Chi's. Orca's own drawings don't count: Advanced may give a bot
 *  one, and here it has its eyes instead. */
export const hasPicture = (bot: Pick<Bot, 'avatar'>): boolean =>
  parseBotAvatar(bot.avatar)?.kind === 'upload'

/** The bot's shape, and its picture when it has one. */
export function useBotFace(bot: Bot): { shape: BotShape; picture: string | null } {
  const shape = shapeFor(useSimplePrefsState(), botRefKey(bot))
  const { src } = useBotAvatarLook(bot)
  return { shape, picture: hasPicture(bot) ? src : null }
}
