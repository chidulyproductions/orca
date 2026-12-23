import { flagPairs, orcaCommandWords } from './orca-command'

/** What a bot does about routines, read from the exact shell command an approval is for. */
export type BotRoutine =
  | { does: 'create'; bot: string; name: string; prompt: string }
  /** The two lookups Orca teaches a bot to make first: what can start a routine, and the help. */
  | { does: 'options'; bot: string }
  | { does: 'help' }

// Left out on purpose, so a command using them still asks: --precheck (runs a command), --on (set
// off from outside), --once (runs and deletes itself, so no routine card ever shows it), --agent /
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
const PRESETS: ReadonlySet<string> = new Set(['hourly', 'daily', 'weekdays', 'weekly'])

// Hourly at most, so an unattended routine can't eat Chi's plan: a cron line must name one minute,
// and the longer form (FREQ=…) has nothing below hourly.
const oftenEnough = (trigger: string): boolean =>
  PRESETS.has(trigger) ||
  /^\d{1,2}( [\d*,/A-Za-z-]+){4}$/.test(trigger) ||
  /^FREQ=(HOURLY|DAILY|WEEKLY)(;BY(DAY|HOUR|MINUTE)=[A-Z0-9,]+)*$/.test(trigger)

/** What the command does about routines, when the whole command is one plain call that makes a
 *  clock routine reporting in the bot's own chat, or one of the two lookups. Null otherwise. */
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
  const given = flagPairs(rest, CREATE_FLAGS)
  const bot = given?.get('--bot')
  const name = given?.get('--name')?.trim()
  const prompt = given?.get('--prompt')?.trim()
  const trigger = given?.get('--trigger')
  if (!bot || !name || !prompt || !trigger || !oftenEnough(trigger)) {
    return null
  }
  const runsIn = given?.get('--runs-in') ?? 'new'
  const resultsTo = given?.get('--results-to') ?? 'chat'
  return (runsIn === 'new' || runsIn === 'chat') && resultsTo === 'chat'
    ? { does: 'create', bot, name, prompt }
    : null
}

const ABOUT_A_ROUTINE =
  /\b(?:routines?|remind(?:ers?)?|schedules?|scheduled|recurring|automat\w*|every|each|hourly|daily|nightly|weekly|weekdays?|weekends?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|mornings?|evenings?)\b/i

/** Whether Chi's own words could be asking for a routine at all. Anything he types starts a turn of
 *  his, so without this a page he asked a bot to read could have one set up in his name. */
export const asksForRoutine = (words: string): boolean => ABOUT_A_ROUTINE.test(words)
