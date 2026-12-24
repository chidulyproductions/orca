import { botMentionLabel, botMentionToken, botRefKey, splitBotMentions, type Bot } from '../orca'

type Named = { id: string; name: string }

/** The @ being typed just before the caret, and what follows it so far. */
export function mentionAt(text: string, caret: number): { start: number; query: string } | null {
  const typed = /(?:^|[\s(])@([^\n@]{0,60})$/.exec(text.slice(0, caret))
  return typed?.[1] === undefined ? null : { start: caret - typed[1].length - 1, query: typed[1] }
}

const lower = (text: string): string => text.toLowerCase()

/** The bots one chat's bot can be told about: the others on its own computer. Of two with the same
 *  name neither, since the name couldn't say which. */
export const mentionable = (bots: readonly Bot[], botKey: string): Bot[] => {
  const self = bots.find((b) => botRefKey(b) === botKey)
  const others = bots.filter((b) => b !== self && b.hostId === self?.hostId && !b.paused)
  return others.filter(
    (bot) => others.filter((other) => lower(other.name) === lower(bot.name)).length === 1
  )
}

/** The bot of exactly that name first, so Enter after a whole name never picks a longer one. */
export const botsMatching = <B extends Named>(bots: readonly B[], query: string): B[] =>
  bots
    .filter(({ name }) => {
      const all = lower(name)
      return [...all.matchAll(/(?<![\p{L}\p{N}])[\p{L}\p{N}]|^./gu)].some((word) =>
        all.startsWith(lower(query), word.index)
      )
    })
    .toSorted(
      (a, b) => Number(lower(b.name) === lower(query)) - Number(lower(a.name) === lower(query))
    )

const escaped = (name: string): string => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Not the start of a longer word, a path (@Nine/list.md) or an address (@nine.com).
const NAME_ENDS = String.raw`(?![\p{L}\p{N}_/\\]|[-.:@][\p{L}\p{N}_])`

/** Chi's `@Name` as Orca names a bot, so his bot knows which one and how to reach it. `all`: every
 *  bot there is, since "@Gig Bot Two" must not become "Gig Bot" when only that one can be named. */
export function namedBots(text: string, sure: readonly Named[], all: readonly Named[]): string {
  if (sure.length === 0) {
    return text
  }
  // Taken whole (the look ahead, then \1): one that doesn't end there is not a shorter name instead.
  const names = all.map((bot) => bot.name).toSorted((a, b) => b.length - a.length)
  const named = new RegExp(
    `(?<=^|[\\s(])@(?=(${names.map(escaped).join('|')}))\\1${NAME_ENDS}`,
    'giu'
  )
  return text.replace(named, (typed: string, name: string) => {
    const bot = sure.find((b) => lower(b.name) === lower(name))
    return bot ? botMentionToken(bot) : typed
  })
}

/** A sent message with its bots by plain name again, to show it. */
export const plainMentions = (text: string): string =>
  splitBotMentions(text)
    .map((part) => (typeof part === 'string' ? part : botMentionLabel(part)))
    .join('')

/** A bot can be called anything, so its name is not something Chi said. */
export const withoutMentions = (text: string): string =>
  splitBotMentions(text)
    .map((part) => (typeof part === 'string' ? part : ' '))
    .join('')
