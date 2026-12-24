import {
  agentJournalItemSubagentId,
  callBotRpc,
  type AgentJournalRenderItem,
  type Bot,
  type BotItem,
  type StructuredPromptItem
} from '../orca'
import { asksForReminder, asksForRoutine } from './bot-routine-command'
import { notesAreReal } from './notes-search-command'
import { commandOf, type OkCard } from './ok-cards'
import { ownFileIsReal, ownFolderIsReal, type ListedEntry } from './own-file-links'
import { LIST_AFTER_FOLDER_GOES } from './own-folder-command'

// One answer without a press per request, for as long as the window is open: the request's id (with
// its chat) and the card that used it. Shared by the open chat and the background watcher, so a bot
// can't answer the same request over and over, each answer waking the bot that asked. A routine
// counts the same way, by its turn: one message from Chi sets up one routine, a second one asks.
const answeredRequests = new Map<string, string>()

export function mayAnswerRequest(sessionId: string, messageId: string, cardKey: string): boolean {
  const used = answeredRequests.get(`${sessionId}:${messageId}`)
  return used === undefined || used === cardKey
}

export function noteRequestAnswered(sessionId: string, messageId: string, cardKey: string): void {
  answeredRequests.set(`${sessionId}:${messageId}`, cardKey)
}

/** What a card that goes without a press may use up only once; null for the rest. */
export function onceFor(card: OkCard, prompt: StructuredPromptItem): string | null {
  if (card.mail?.kind === 'reply') {
    return card.mail.messageId
  }
  return card.routine?.does === 'create' && prompt.turnScope?.kind === 'turn'
    ? `routine in ${prompt.turnScope.turnItemId}`
    : null
}

/** Whether the bot may have moved its shell out of its own folder. The notes search names its files
 *  from wherever the shell is, which the approval doesn't say. */
const shellMayHaveMoved = (journal: readonly AgentJournalRenderItem[]): boolean =>
  journal.some(
    (row) =>
      row.body.kind === 'tool-call' &&
      agentJournalItemSubagentId(row) === null &&
      /\b(?:cd|chdir|pushd|popd)\b/.test(commandOf(row.body.input) ?? '')
  )

/** A card no-press.ts would answer that stays Chi's all the same, for what only the chat shows.
 *  `own`: the bot's own, not a helper's. `words`: what Chi typed in its turn. `filesShown`: a web
 *  page made of files on this Mac is open (`showsOwnFiles`). */
export function staysChis(
  card: OkCard,
  own: boolean,
  words: () => string | null,
  journal: readonly AgentJournalRenderItem[],
  filesShown: boolean
): boolean {
  if (card.ownFile && filesShown) {
    return true
  }
  if (card.todo) {
    // A helper's to-do commands are not the bot's own, like its writes.
    return !own
  }
  if (card.ownFolders?.thenLists && !LIST_AFTER_FOLDER_GOES) {
    return true
  }
  if (card.search) {
    return shellMayHaveMoved(journal)
  }
  if (card.routine?.does !== 'create') {
    return false
  }
  const asks = card.routine.at === undefined ? asksForRoutine : asksForReminder
  return !asks(words() ?? '')
}

/** What the command or path alone can't show, looked up just before the window answers: that a file
 *  (or the notes a search reads) is no link out of the folder, and that a to-do named by number is
 *  this bot's own. Null when there is nothing to look up. */
export function lookFirst(
  card: OkCard,
  bot: Bot,
  list: (folder: string) => Promise<readonly ListedEntry[]>
): Promise<boolean> | null {
  if (card.ownFile) {
    return ownFileIsReal(card.ownFile.file, list)
  }
  if (card.ownFolders) {
    return Promise.all(card.ownFolders.folders.map((folder) => ownFolderIsReal(folder, list))).then(
      (real) => real.every(Boolean)
    )
  }
  if (card.search) {
    return notesAreReal(list)
  }
  if (card.todo && 'item' in card.todo) {
    return callBotRpc<{ item: BotItem }>(bot, 'bots.items.owner.show', {
      item: card.todo.item,
      newest: true
    }).then(({ item }) => item.owner.botId === bot.id)
  }
  return null
}

/** What a card says once the look found a link, or couldn't rule one out. */
export function linkedText(card: OkCard): string {
  if (card.search) {
    return 'Wants to search its notes through a link that may lead outside its folder'
  }
  return card.ownFolders
    ? 'Wants to make a folder where something may lead outside its own folder'
    : 'Wants to write through a link that may lead outside its own folder'
}
