import { OkCardView } from '../chat/OkCardView'
import { LiveFace } from '../LiveFace'
import { useSimpleChat } from '../use-simple-chat'
import type { Member } from './group-rows'

/** What one bot in the group may not do before Chi says so. Every card is his to press here: the
 *  words that reach a bot in a group quote other bots, so none can be read as Chi asking. */
export function MemberCards({
  member: { bot, sessionId },
  color
}: {
  member: Member
  color: string
}): React.JSX.Element | null {
  const chat = useSimpleChat(bot, sessionId, null, true)
  return chat.cards.length === 0 ? null : (
    <div className="flex flex-col gap-2" data-simple-member-cards>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <LiveFace bot={bot} color={color} size={24} />
        {bot.name} asks
      </div>
      {chat.cards.map(({ card, prompt }) => (
        <OkCardView
          key={card.id}
          card={card}
          always={null}
          botName={bot.name}
          held={chat.holds(prompt)}
          onAnswer={(optionId) => chat.answer(prompt, optionId)}
          onAlways={() => undefined}
        />
      ))}
    </div>
  )
}
