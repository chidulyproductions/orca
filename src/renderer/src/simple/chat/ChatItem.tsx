import { BotItemMarkdown, type Bot } from '../orca'
import { LiveFace } from '../LiveFace'
import { AskedLine } from './AskedLine'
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
  onSelectBot,
  onAnswer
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
  /** Chi wants to answer this message. */
  onAnswer: (message: string) => void
}): React.JSX.Element {
  switch (item.kind) {
    case 'from-me':
      return (
        <>
          {(item.pictures || item.files) && (
            <SentFiles bot={bot} pictures={item.pictures ?? []} files={item.files ?? []} />
          )}
          {(item.text || item.quote || item.unsent) && (
            <div className="group flex items-center justify-end gap-2">
              {item.text && <AnswerButton onPress={() => onAnswer(item.text)} />}
              <MyMessage
                text={item.text}
                quote={item.quote}
                color={color}
                note={item.unsent ? `Not sent: ${bot.name} never got this.` : undefined}
              />
            </div>
          )}
        </>
      )
    case 'from-bot':
      return (
        <div className="group flex items-end gap-2">
          <div className="min-w-0 max-w-[90%]">
            <BotItemMarkdown text={item.text} className="text-[15px] leading-[22px]" />
          </div>
          <AnswerButton onPress={() => onAnswer(item.text)} />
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
        <div className="text-sm text-muted-foreground">
          <AskedLine
            hostId={bot.hostId}
            line={item.text}
            request={item.request}
            asked={item.asked}
            onOpen={onSelectBot}
          />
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
            : `Moved to Claude — ${item.fromBrain} ${item.gone ? 'is no longer offered' : 'ran out for today'}.`}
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

/** Shown beside the message under the mouse. A sign, not a word: ⌘F would find the word on every row. */
function AnswerButton({ onPress }: { onPress: () => void }): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label="Answer this message"
      title="Answer this message"
      className="flex size-7 shrink-0 items-center justify-center rounded-full border bg-card text-sm opacity-0 hover:bg-accent focus-visible:opacity-100 group-hover:opacity-100"
      data-simple-answer
    >
      ↩
    </button>
  )
}
