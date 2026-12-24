import { useMemo, useRef, useState } from 'react'
import { BotIcon } from '../BotIcon'
import { Composer } from '../chat/Composer'
import { giveBack } from '../chat/drafts'
import { MyMessage } from '../chat/MyMessage'
import { useStickToBottom } from '../chat/stick-to-bottom'
import { LiveFace } from '../LiveFace'
import {
  botErrorText,
  botGroupRoomTimeline,
  callBotRpc,
  createNonSecureContextUuid,
  useBotGroupTranscript,
  useBots,
  type BotGroup,
  type BotGroupMessage
} from '../orca'
import { reportSimpleError } from '../report-error'
import { groupKey, groupRows, membersOf, whyNotSend, type GroupRow } from './group-rows'
import { Faces } from './GroupList'
import { MemberCards } from './MemberCards'
import { SaidText } from './SaidText'
import { useMemberAgents } from './use-member-agents'

const MINE = '#8b8b8b'

/** Several bots in one chat. What each says, and what it asks, stands under its own name. */
export function GroupChat({
  group,
  colorOf,
  onEdit
}: {
  group: BotGroup
  colorOf: (botId: string) => string
  onEdit: () => void
}): React.JSX.Element {
  const key = groupKey(group)
  const bots = useBots()
  const [problem, setProblem] = useState<string | null>(null)
  const { data, apply, loadEarlier } = useBotGroupTranscript(group, undefined, true, setProblem)
  const members = useMemo(() => membersOf(group, bots), [group, bots])
  const rows = useMemo(
    () => (data ? groupRows(botGroupRoomTimeline(data.messages, data.replies)) : []),
    [data]
  )
  const working = rows.some((row) => row.kind === 'working')
  const [stopping, setStopping] = useState(false)
  if (stopping && !working) {
    setStopping(false)
  }
  const blocked = whyNotSend(group, members, useMemberAgents(members))
  const box = useRef<HTMLTextAreaElement>(null)
  const scrollBox = useRef<HTMLDivElement>(null)
  const column = useRef<HTMLDivElement>(null)
  const last = rows.at(-1)
  const stick = useStickToBottom(scrollBox, column, {
    last: last ? `${last.id}:${last.kind}` : '',
    routines: []
  })
  // Orca takes the same words under the same id once, so sending again what did arrive adds nothing.
  const unsent = useRef<{ text: string; id: string } | null>(null)
  const send = (text: string): boolean => {
    if (blocked !== null) {
      return false
    }
    const id = unsent.current?.text === text ? unsent.current.id : createNonSecureContextUuid()
    unsent.current = null
    callBotRpc<{ message: BotGroupMessage }>(group, 'bots.groups.send', {
      groupId: group.id,
      revision: group.revision,
      messageId: id,
      text
    })
      .then(({ message }) => {
        setProblem(null)
        apply({ kind: 'sent', message })
      })
      .catch((error: unknown) => {
        unsent.current = { text, id }
        giveBack(key, text, 'returned')
        setProblem(botErrorText(error))
      })
    stick.follow()
    return true
  }
  const stop = (): void => {
    setStopping(true)
    callBotRpc<{ results: { ok: boolean }[] }>(group, 'bots.groups.stop', { groupId: group.id })
      .then(({ results }) => {
        if (results.some((result) => !result.ok)) {
          throw new Error('not every bot stopped')
        }
      })
      .catch((error: unknown) => {
        setStopping(false)
        reportSimpleError('stop the group')(error)
      })
  }
  return (
    <section className="flex h-full min-w-0 flex-1 flex-col" data-simple-group-chat>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b px-5 [-webkit-app-region:drag]">
        <Faces members={members} colorOf={colorOf} />
        <button
          type="button"
          onClick={onEdit}
          className="truncate text-[16px] font-semibold hover:underline [-webkit-app-region:no-drag]"
        >
          {group.name}
        </button>
        <span className="truncate text-xs text-muted-foreground">
          {members.map(({ bot }) => bot.name).join(', ')}
        </span>
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-6 py-5"
          ref={scrollBox}
          onScroll={stick.onScroll}
          data-simple-chat-scroll
        >
          <div ref={column} className="mx-auto flex max-w-[720px] flex-col gap-3">
            {data?.hasEarlier && (
              <button
                type="button"
                onClick={() => void loadEarlier()}
                className="self-center rounded-full border px-3 py-1 text-xs hover:bg-accent"
              >
                Show older messages
              </button>
            )}
            {data && rows.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Say something to all of them, or name one with @.
              </p>
            )}
            {rows.map((row) => (
              <Row
                key={`${row.kind}:${row.id}`}
                group={group}
                row={row}
                members={members}
                colorOf={colorOf}
              />
            ))}
            {members.map((member) => (
              <MemberCards key={member.sessionId} member={member} color={colorOf(member.bot.id)} />
            ))}
          </div>
        </div>
        {!stick.following && stick.arrived && (
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={stick.follow}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border bg-card px-4 py-1.5 text-sm font-medium shadow-md hover:bg-accent"
          >
            New messages ↓
          </button>
        )}
      </div>
      {(problem ?? blocked) && (
        <p role="alert" className="mx-auto max-w-[720px] px-6 pb-1 text-xs text-destructive">
          {problem ?? blocked}
        </p>
      )}
      <Composer
        boxRef={box}
        draftKey={key}
        botName={group.name}
        serverName={null}
        offline={null}
        send={send}
        stop={working ? { press: stop, stopping } : null}
        attach={null}
        canSpeak
        among={members.map(({ bot }) => bot)}
      />
    </section>
  )
}

function Row({
  group,
  row,
  members,
  colorOf
}: {
  group: BotGroup
  row: GroupRow
  members: ReturnType<typeof membersOf>
  colorOf: (botId: string) => string
}): React.JSX.Element {
  if (row.kind === 'me') {
    return <MyMessage text={row.text} color={MINE} />
  }
  if (row.kind === 'note') {
    return <div className="whitespace-pre-wrap text-sm text-muted-foreground">{row.text}</div>
  }
  const bot = members.find((member) => member.bot.id === row.botId)?.bot
  const color = colorOf(row.botId)
  return (
    <div className="flex items-start gap-3" data-simple-group-row={row.kind}>
      {bot && row.kind === 'working' ? (
        <LiveFace bot={bot} color={color} size={28} atWork />
      ) : (
        <BotIcon color={color} size={28} still />
      )}
      <div className="min-w-0 max-w-[90%]">
        <div className="text-xs text-muted-foreground">{row.name}</div>
        {row.kind === 'said' ? (
          <SaidText group={group} turnId={row.id} text={row.text} />
        ) : row.kind === 'failed' ? (
          <div className="text-sm text-destructive">Couldn’t answer: {row.why}</div>
        ) : row.kind === 'quiet' ? (
          <div className="text-sm text-muted-foreground">
            {row.why === 'stopped' ? 'Stopped.' : 'Nothing to add.'}
          </div>
        ) : null}
      </div>
    </div>
  )
}
