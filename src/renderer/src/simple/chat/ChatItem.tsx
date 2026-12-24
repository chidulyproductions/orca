import { BotItemMarkdown, type Bot } from '../orca'
import { LiveFace } from '../LiveFace'
import { SentFiles } from './AttachedFiles'
import { ConnectGoogleCard } from './ConnectGoogleCard'
import { ImportPlanCard } from './ImportPlanCard'
import { MakeBotCard } from './MakeBotCard'
import { MyMessage } from './MyMessage'
import { OnBotsComputer } from './OnBotsComputer'
import { OpenAdvancedButton } from './OpenAdvancedButton'
import type { SimpleChatItem } from './simplify-chat'

/** One row of the chat. Every kind is drawn on purpose: the switch is exhaustive, so a new kind
 *  can't fall into another kind's look (such as "got stuck") by accident. */
export function ChatItem({
  item,
  bot,
  sessionId,
  color,
  arrived,
  caughtUp,
  maySend,
  onSelectBot
}: {
  item: SimpleChatItem
  bot: Bot
  sessionId: string
  color: string
  arrived: boolean
  caughtUp: boolean
  /** The bot can be reached, and asks before it acts. */
  maySend: boolean
  onSelectBot: (key: string) => void
}): React.JSX.Element {
  switch (item.kind) {
    case 'from-me':
      return (
        <>
          {(item.pictures || item.files) && (
            <SentFiles bot={bot} pictures={item.pictures ?? []} files={item.files ?? []} />
          )}
          {(item.text || item.unsent) && (
            <MyMessage
              text={item.text}
              color={color}
              note={item.unsent ? `Not sent: ${bot.name} never got this.` : undefined}
            />
          )}
        </>
      )
    case 'from-bot':
      return (
        <div className="max-w-[90%]">
          <BotItemMarkdown text={item.text} className="text-[15px] leading-[22px]" />
        </div>
      )
    case 'make-bot':
      return (
        <OnBotsComputer bot={bot} sessionId={sessionId}>
          <MakeBotCard
            offer={item.offer}
            cardId={item.messageId}
            askedByChi={item.askedByChi}
            arrivedWhileOpen={arrived}
            caughtUp={caughtUp}
            firstInTurn={item.firstInTurn}
            proposer={bot}
            onOpen={onSelectBot}
          />
        </OnBotsComputer>
      )
    case 'from-other-bot':
      return (
        <div className="max-w-[90%] border-l-2 pl-3" data-simple-bot-mail="in">
          <div className="text-xs text-muted-foreground">From {item.botName ?? 'another bot'}</div>
          <BotItemMarkdown text={item.text} className="text-[15px] leading-[22px]" />
        </div>
      )
    case 'to-other-bot':
      return (
        <div className="text-sm text-muted-foreground" data-simple-bot-mail="out">
          {item.text}
        </div>
      )
    case 'notes':
      return (
        <div className="whitespace-pre-line text-sm text-muted-foreground" data-simple-notes>
          {item.lines.join('\n')}
        </div>
      )
    case 'import-plan':
      return (
        <OnBotsComputer bot={bot} sessionId={sessionId}>
          <ImportPlanCard
            plan={item.plan}
            cardId={item.messageId}
            caughtUp={caughtUp && maySend}
            replaced={item.replaced}
          />
        </OnBotsComputer>
      )
    case 'connect-google':
      return (
        <OnBotsComputer bot={bot} sessionId={sessionId}>
          <ConnectGoogleCard
            card={item.card}
            cardId={item.messageId}
            line={item.line}
            bot={bot}
            sessionId={sessionId}
            mayAct={caughtUp && maySend}
          />
        </OnBotsComputer>
      )
    case 'import-done':
      return (
        <div className="whitespace-pre-line text-sm text-muted-foreground" data-simple-import-done>
          {item.text}
        </div>
      )
    case 'routine-failed':
      return (
        <div className="text-sm text-destructive" data-simple-routine-failed>
          {item.text}
        </div>
      )
    case 'not-resumed':
      return (
        <div className="text-sm text-destructive" data-simple-not-resumed>
          {bot.name} was stopped by a restart. Send a message and it will go on.
        </div>
      )
    case 'needs-you':
      return (
        <div className="rounded-2xl border bg-card p-4" data-simple-ok-card>
          <div className="text-[15px] font-medium">{item.text}</div>
          <OpenAdvancedButton />
        </div>
      )
    case 'handover':
      return (
        <div className="text-sm text-muted-foreground" data-simple-handover>
          {item.toBrain
            ? `Switched from ${item.fromBrain} to ${item.toBrain}, with a recap.`
            : `Moved to Claude — ${item.fromBrain} ran out for today.`}
        </div>
      )
    case 'working':
      return <LiveFace bot={bot} color={color} size={28} atWork className="self-start" />
    case 'waiting-for-ok':
      return <div className="text-sm text-muted-foreground">Waiting for your OK</div>
    case 'stuck':
      return (
        <div className="text-sm text-destructive">
          {item.why
            ? `${bot.name} didn’t start. ${item.why}`
            : `${bot.name} got stuck. Try asking again.`}
        </div>
      )
  }
}
