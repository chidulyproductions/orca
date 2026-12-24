import { useEffect, useState } from 'react'
import {
  BotItemMarkdown,
  botRefKey,
  callBotRpc,
  useBots,
  type Bot,
  type BotRequestCard,
  type BotRequestCardReading,
  type ExecutionHostId
} from '../orca'
import { useBotStatus } from '../use-bot-status'

type Reading = Pick<BotRequestCardReading, 'outcome' | 'answer' | 'chatId'>

/** "Asked Gig Bot: …": opens to what the two bots said. */
export function AskedLine({
  hostId,
  line,
  request,
  asked,
  onOpen
}: {
  /** The computer the asking bot lives on, which keeps the record. */
  hostId: ExecutionHostId
  line: string
  request: BotRequestCard
  /** The whole question, when the chat still has it. */
  asked: string | null
  onOpen: (key: string) => void
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const other = useBots().find((b) => b.hostId === hostId && b.id === request.toBotId)
  const { messageId } = request
  // An ask to another computer's agent is kept elsewhere, and one never sent has nothing to show.
  if (!messageId || request.client) {
    return <div data-simple-bot-mail="out">{line}</div>
  }
  return (
    <div data-simple-bot-mail="out">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="text-left hover:underline"
      >
        {line} {open ? '▾' : '▸'}
      </button>
      {open && (
        <div className="mt-2 flex flex-col gap-3 border-l-2 pl-3 text-foreground">
          <Said by={asked === null ? 'The question, in short' : 'The question'}>
            {asked ?? request.subject}
          </Said>
          {other ? (
            <WatchedAnswer bot={other} request={request} messageId={messageId} />
          ) : (
            <Answer hostId={hostId} request={request} messageId={messageId} />
          )}
          {other && (
            <button
              type="button"
              onClick={() => onOpen(botRefKey(other))}
              className="self-start rounded-full border px-3 py-1 text-xs hover:bg-accent"
            >
              Open {other.name}’s chat
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Said({ by, children }: { by: string; children: string }): React.JSX.Element {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{by}</div>
      <BotItemMarkdown text={children} />
    </div>
  )
}

type AnswerProps = { request: BotRequestCard; messageId: string }

/** Reads again whenever the other bot starts or stops, which is when an answer comes in. */
function WatchedAnswer({ bot, ...rest }: AnswerProps & { bot: Bot }): React.JSX.Element {
  const { status } = useBotStatus(bot)
  return <Answer hostId={bot.hostId} readAgain={status ?? undefined} {...rest} />
}

function Answer({
  hostId,
  readAgain,
  request,
  messageId
}: AnswerProps & { hostId: ExecutionHostId; readAgain?: string }): React.JSX.Element {
  const [reading, setReading] = useState<Reading | 'failed' | null>(null)
  useEffect(() => {
    let current = true
    callBotRpc<Reading>({ hostId }, 'bots.request.outcome', { messageId }).then(
      (result) => current && setReading(result),
      (error: unknown) => {
        console.error('[simple] read the answer failed', error)
        if (current) {
          setReading('failed')
        }
      }
    )
    return () => {
      current = false
    }
  }, [hostId, messageId, readAgain])
  if (reading !== null && reading !== 'failed' && reading.answer) {
    return <Said by={`${request.toBotName} answered`}>{reading.answer}</Said>
  }
  return <div className="text-xs text-muted-foreground">{withoutAnswer(reading, request)}</div>
}

function withoutAnswer(reading: Reading | 'failed' | null, request: BotRequestCard): string {
  if (reading === null) {
    return 'Looking for the answer…'
  }
  // Orca keeps no record of it (any more) when it can't name the chat either.
  if (reading === 'failed' || (reading.outcome === null && !reading.chatId)) {
    return 'The answer couldn’t be read.'
  }
  switch (reading.outcome) {
    case 'posted':
      return `${request.toBotName} answered where it was asked from.`
    case 'dropped':
      return `${request.toBotName} never got it.`
    case 'unanswered':
      return request.purpose === 'handoff'
        ? `${request.toBotName} has the job.`
        : `${request.toBotName} didn’t answer.`
    case 'answered':
    case null:
      return 'No answer yet.'
  }
}
