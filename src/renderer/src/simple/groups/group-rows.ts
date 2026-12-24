import {
  botGroupSavedTurnNoReplyKind,
  botGroupTurnHasSavedEnd,
  botGroupTurnReplyText,
  type Bot,
  type BotGroup,
  type BotGroupMember,
  type BotGroupRoomRow,
  type BotGroupTurn
} from '../orca'

const PREFIX = 'group:'

/** What the list and the drafts know a group by; a bot's key never looks like this. */
export const groupKey = (group: Pick<BotGroup, 'id'>): string => PREFIX + group.id
export const isGroupKey = (key: string | null): boolean => key?.startsWith(PREFIX) === true

type Joining = { agent: string; hostId: string; permissionMode?: string | undefined }

/** Only bots on Claude, on this Mac, that ask first: a free brain must never act in a room whose
 *  words we don't read for it, Orca keeps a group on one computer, and one set to act by itself (in
 *  Advanced) would do what other bots say without a card. */
export const mayJoin = (bot: Joining): boolean =>
  bot.agent === 'claude' && bot.hostId === 'local' && bot.permissionMode === 'ask'

export type Member = { bot: Bot; sessionId: string }

/** A group's bots, each as it is in this group: here it talks in a chat of its own. */
export const membersOf = (
  group: { members: readonly BotGroupMember[] },
  bots: readonly Bot[]
): Member[] =>
  group.members.flatMap(({ botId, sessionId }) => {
    const bot = bots.find((b) => b.id === botId && b.hostId === 'local')
    return bot ? [{ bot: { ...bot, chatSessionId: sessionId }, sessionId }] : []
  })

/** Why nothing may be sent here; null when it may. `agents`: what each member's chat in this group
 *  runs on, which stays what it was when the bot joined, whatever its card says since. */
export function whyNotSend(
  group: Pick<BotGroup, 'remoteMembers'>,
  members: readonly Member[],
  agents: readonly (string | null)[]
): string | null {
  if (group.remoteMembers?.length) {
    return 'This group has a bot on another computer. It only works in Advanced.'
  }
  const acts = members.filter(({ bot }) => bot.agent === 'claude' && bot.permissionMode !== 'ask')
  if (acts.length > 0) {
    const names = acts.map(({ bot }) => bot.name).join(', ')
    return `Set to act without asking: ${names}. Press the group’s name and take it out to go on.`
  }
  const other = members.filter(
    ({ bot }, at) => !mayJoin(bot) || (agents[at] !== null && agents[at] !== 'claude')
  )
  if (other.length > 0) {
    const names = other.map(({ bot }) => bot.name).join(', ')
    return `Not on Claude in this group: ${names}. Press the group’s name and take it out to go on. A bot that is on Claude now can be put back after.`
  }
  return agents.includes(null) ? 'One moment: checking what these bots run on.' : null
}

export type GroupRow =
  | { kind: 'me'; id: string; text: string }
  /** Something between the bots, or a routine: in Orca's words, never Chi's. */
  | { kind: 'note'; id: string; text: string }
  | { kind: 'said'; id: string; botId: string; name: string; text: string }
  | { kind: 'working'; id: string; botId: string; name: string }
  | { kind: 'quiet'; id: string; botId: string; name: string; why: 'stopped' | 'no-reply' }
  | { kind: 'failed'; id: string; botId: string; name: string; why: string }

function turnRow(turn: BotGroupTurn): GroupRow | null {
  const who = { id: turn.operationId, botId: turn.botId, name: turn.botName }
  if (turn.error !== undefined) {
    return { kind: 'failed', ...who, why: turn.error }
  }
  const text = botGroupTurnReplyText(turn.reply, turn.answer)
  if (text?.trim()) {
    return { kind: 'said', ...who, text }
  }
  if (turn.outcome === 'failure') {
    return { kind: 'failed', ...who, why: 'it got stuck. Try asking again.' }
  }
  if (botGroupTurnHasSavedEnd(turn)) {
    return { kind: 'quiet', ...who, why: botGroupSavedTurnNoReplyKind(turn) ?? 'no-reply' }
  }
  // Its bot left the group before it was done.
  return turn.revoked ? null : { kind: 'working', ...who }
}

/** A group's chat, line by line, in the order it is read. */
export const groupRows = (timeline: readonly BotGroupRoomRow[]): GroupRow[] =>
  timeline.flatMap((message): GroupRow[] => {
    const { id, text, author } = message
    const line: GroupRow[] =
      message.detached || !text.trim()
        ? []
        : message.automationRun
          ? // Orca files a routine's instructions under Chi, but a bot may have written them.
            [{ kind: 'note', id, text: `Routine “${message.automationRun.automation.name}”` }]
          : author.kind === 'owner'
            ? [{ kind: 'me', id, text }]
            : [{ kind: 'note', id, text }]
    return [...line, ...message.turns.flatMap((turn) => turnRow(turn) ?? [])]
  })
