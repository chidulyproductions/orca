import { flagPairs, orcaCommandWords } from './orca-command'

/** What a bot does about routines, read from the exact shell command an approval is for. */
export type BotRoutine =
  /** `at`: a one-time reminder's moment; a routine that repeats has none. */
  | { does: 'create'; bot: string; name: string; prompt: string; at?: number }
  /** The two lookups Orca teaches a bot to make first: what can start a routine, and the help. */
  | { does: 'options'; bot: string }
  | { does: 'help' }

// Left out on purpose, so a command using them still asks: --precheck (runs a command), --on (set
// off from outside), --agent /
// --model (another brain), --provider and the project flags, and another computer.
const CREATE_FLAGS: ReadonlySet<string> = new Set([
  '--bot',
  '--name',
  '--prompt',
  '--trigger',
  '--time',
  '--day',
  '--timezone',
  '--runs-in',
  '--results-to'
])
// A one-time reminder: one moment, nothing that repeats.
const ONCE_FLAGS: ReadonlySet<string> = new Set([
  '--bot',
  '--name',
  '--prompt',
  '--by',
  '--runs-in',
  '--results-to'
])
// A full date and time with its offset: without one, which 9 o'clock is a guess.
const EXACT_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})$/

/** The moment `--by` names, or null when it isn't one clear moment. A past one is Orca's to refuse. */
function exactTime(by: string | undefined): number | null {
  const at = by !== undefined && EXACT_TIME.test(by) ? Date.parse(by) : Number.NaN
  return Number.isNaN(at) ? null : at
}
const PRESETS: ReadonlySet<string> = new Set(['hourly', 'daily', 'weekdays', 'weekly'])

// Hourly at most, so an unattended routine can't eat Chi's plan: a cron line must name one minute,
// and the longer form (FREQ=…) has nothing below hourly.
const oftenEnough = (trigger: string): boolean =>
  PRESETS.has(trigger) ||
  /^\d{1,2}( [\d*,/A-Za-z-]+){4}$/.test(trigger) ||
  /^FREQ=(HOURLY|DAILY|WEEKLY)(;BY(DAY|HOUR|MINUTE)=[A-Z0-9,]+)*$/.test(trigger)

/** What the command does about routines, when the whole command is one plain call that makes a
 *  clock routine or a one-time reminder reporting in the bot's own chat, or one of the two lookups.
 *  Null otherwise. */
export function readBotRoutineCommand(full: string): BotRoutine | null {
  const [group, verb, ...rest] = orcaCommandWords(full) ?? []
  if (group !== 'automations') {
    return null
  }
  if (verb === 'trigger-options') {
    const bot = flagPairs(rest, new Set(['--bot']))?.get('--bot')
    return bot ? { does: 'options', bot } : null
  }
  if (verb !== 'create') {
    return null
  }
  if (rest.length === 1 && rest[0] === '--help') {
    return { does: 'help' }
  }
  const once = rest.includes('--once')
  const given = flagPairs(rest, once ? ONCE_FLAGS : CREATE_FLAGS, ['--json', '--once'])
  const bot = given?.get('--bot')
  const name = given?.get('--name')?.trim()
  const prompt = given?.get('--prompt')?.trim()
  if (!given || !bot || !name || !prompt) {
    return null
  }
  const runsIn = given.get('--runs-in') ?? 'new'
  const resultsTo = given.get('--results-to') ?? 'chat'
  if ((runsIn !== 'new' && runsIn !== 'chat') || resultsTo !== 'chat') {
    return null
  }
  if (once) {
    const at = exactTime(given.get('--by'))
    return at === null ? null : { does: 'create', bot, name, prompt, at }
  }
  const trigger = given.get('--trigger')
  return trigger && oftenEnough(trigger) ? { does: 'create', bot, name, prompt } : null
}

/** The card's own words for it. */
export function routineWords(routine: BotRoutine): { text: string; summary?: string } {
  if (routine.does !== 'create') {
    return { text: 'Wants to look up how routines are set up' }
  }
  const { prompt, at } = routine
  // On one line: a line break in it could put a made-up time above the real one.
  const name = routine.name.replace(/\s+/g, ' ')
  if (at === undefined) {
    return { text: 'Wants to set up a routine', summary: `${name}\n\n${prompt}` }
  }
  const time = new Date(at).toLocaleString([], { dateStyle: 'full', timeStyle: 'short' })
  return { text: 'Wants to set a one-time reminder', summary: `${name}\n\n${time}\n\n${prompt}` }
}

const WEEKDAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day'
const OFTEN = '(?:hourly|daily|nightly|weekly)'
const ROUTINE_ASKED: readonly RegExp[] = [
  // "every morning", "each Friday", "every other week", "every 2 hours"; not "every page".
  new RegExp(
    `\\b(?:every|each) (?:single |other |\\d+ )?(?:hour|day|morning|afternoon|evening|night|week|weekday|weekend|month|${WEEKDAY})s?\\b`,
    'i'
  ),
  new RegExp(`\\b(?:on|in the) (?:${WEEKDAY}s|weekdays|weekends|mornings|evenings)\\b`, 'i'),
  // "check it daily", "weekly at 9"; not "read the daily news".
  new RegExp(`\\b${OFTEN}(?=\\s*(?:$|[.,;!?\\n]| at \\d| on ))`, 'i'),
  /\b(?:set up|make|create|add|start|give me|i need|i want)(?: me)?(?: an?| another| the)? (?:[\w-]+ )?(?:routine|automation)\b/i,
  // "send me a daily summary"; "make a daily set list" may be one list, so it asks.
  new RegExp(`\\b(?:send|give|remind) me (?:an? )?${OFTEN}\\b`, 'i')
]
const REFUSED = /\b(?:don['’]?t|do not|never|without|cancel|remove|delete)\b/i

// A question about what repeats ("what gigs do I have on weekends?") asks for no routine; one that
// asks the bot to do it ("can you check it every day?") does.
const ONLY_A_QUESTION = /^(?!(?:can|could|would|will|please)\b).*\?$/i
const sentences = (words: string): string[] =>
  words.split(/(?<=[.!?])\s+|\n+/).map((sentence) => sentence.trim())

/** Whether Chi's own words ask for something that repeats. Anything he types starts a turn of his,
 *  so without this a page he asked a bot to read could have a routine set up in his name. "Good
 *  morning" or "check my schedule" is no such ask; anything in doubt only costs him a card. */
export const asksForRoutine = (words: string): boolean =>
  !REFUSED.test(words) &&
  sentences(words).some(
    (sentence) =>
      !ONLY_A_QUESTION.test(sentence) && ROUTINE_ASKED.some((asked) => asked.test(sentence))
  )

const DAY = '(?:tomorrow|tonight|later|(?:mon|tues|wednes|thurs|fri|satur|sun)day)'
const REMINDER_ASKED: readonly RegExp[] = [
  new RegExp(`\\bremind me (?:again )?(?:to|at|in|on|about|that|this|next|${DAY})\\b`, 'i'),
  /\b(?:set|make|create|add|give me|i need|i want)(?: me)?(?: an?| another)?(?: one-time| quick)? (?:reminder|timer|alarm)\b/i,
  // The time right after "me": "tell me in a few words" is no reminder.
  new RegExp(
    `\\b(?:tell|ping|nudge|message|text|wake) me (?:up )?(?:at \\d|in (?:\\d+|an?|half an?) ?(?:s|m|h|d|sec|min|hr|second|minute|hour|day|week)s?\\b|${DAY}\\b)`,
    'i'
  )
]

/** The same for a one-time reminder, and much narrower: it runs unseen later, so his words must ask
 *  for one outright. Anything else in doubt only costs him a card. */
export const asksForReminder = (words: string): boolean =>
  !REFUSED.test(words) && REMINDER_ASKED.some((asked) => asked.test(words))
