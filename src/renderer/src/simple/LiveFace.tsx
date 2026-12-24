import { BotIcon } from './BotIcon'
import { botAction } from './bot-look'
import { offlineText } from './computers'
import { Tooltip, TooltipContent, TooltipTrigger, cn, type Bot } from './orca'
import { useBotFace } from './use-bot-face'
import { useBotStatus } from './use-bot-status'
import { useOffline, useServerName } from './use-computers'

type Props = {
  bot: Bot
  color: string
  size: number
  /** The chat already knows the bot is at work, which the status can be a moment late to say. */
  atWork?: boolean
  className?: string
  /** Says the bot's name too, where it isn't written beside the face. */
  named?: boolean
}

/** A bot's icon with its live face; hovering says what it is doing. */
export function LiveFace({
  bot,
  color,
  size,
  atWork = false,
  named = false,
  className
}: Props): React.JSX.Element {
  const status = useBotStatus(bot)
  const face = useBotFace(bot)
  const offline = useOffline(bot)
  const serverName = useServerName(bot)
  const behind = atWork && status.look !== 'working'
  const look = behind ? 'thinking' : status.look
  const action = behind ? botAction('thinking') : status.action
  // A face from before the server went out of reach may no longer be true, so none is shown.
  const words = offline ? offlineText(offline.kind, serverName ?? 'your server') : action
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn('flex shrink-0', offline && 'opacity-40', className)}>
          <BotIcon
            color={color}
            size={size}
            look={offline ? 'idle' : look}
            still={offline !== null}
            {...face}
          />
          {(offline || look !== 'idle') && <span className="sr-only">{words}</span>}
        </span>
      </TooltipTrigger>
      <TooltipContent side={named ? 'right' : 'bottom'}>
        {named ? `${bot.name}: ${words}` : words}
      </TooltipContent>
    </Tooltip>
  )
}
