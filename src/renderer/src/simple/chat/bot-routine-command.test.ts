import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { asksForReminder, asksForRoutine, readBotRoutineCommand } from './bot-routine-command'
import { noPressAnswer } from './no-press'
import { okCardOf } from './ok-cards'

const PROMPT = 'It is Monday morning. Remind your owner to back up his music.'
// As a test bot wrote it, 2026-12-23.
const SEEN = `"\${ORCA_CLI_COMMAND:-orca}" automations create --bot 'Clock' --name 'Monday backup' --trigger weekly --day 1 --time 09:00 --timezone America/Los_Angeles --runs-in chat --results-to chat --prompt '${PROMPT}'`
const make = (extra: string): string =>
  `orca automations create --bot Clock --name 'A' --prompt 'B' ${extra}`

describe('readBotRoutineCommand', () => {
  it('reads a routine on a clock, and the two lookups Orca teaches before it', () => {
    expect(readBotRoutineCommand(SEEN)).toEqual({
      does: 'create',
      bot: 'Clock',
      name: 'Monday backup',
      prompt: PROMPT
    })
    for (const trigger of [
      'daily --time 08:30',
      'weekdays',
      'hourly',
      "'0 9 * * 1-5'",
      "'FREQ=WEEKLY;BYDAY=MO,WE;BYHOUR=9;BYMINUTE=0'"
    ]) {
      expect(readBotRoutineCommand(make(`--trigger ${trigger}`)), trigger).toMatchObject({
        does: 'create'
      })
    }
    expect(readBotRoutineCommand('orca automations trigger-options --bot Clock')).toEqual({
      does: 'options',
      bot: 'Clock'
    })
    expect(readBotRoutineCommand('orca automations create --help 2>&1 | head -60')).toEqual({
      does: 'help'
    })
  })

  it('reads a one-time reminder at a clear time', () => {
    for (const by of [
      '2026-12-24T09:00:00-08:00',
      '2026-12-24T17:00:00Z',
      '2026-12-24T09:00-0800'
    ]) {
      const wait = { does: 'create', at: Date.UTC(2026, 11, 24, 17), name: 'A', prompt: 'B' }
      expect(readBotRoutineCommand(make(`--once --by ${by}`)), by).toMatchObject(wait)
      expect(readBotRoutineCommand(make(`--by ${by} --once --json`)), by).toMatchObject(wait)
    }
  })

  it('leaves alone anything more than that', () => {
    for (const command of [
      // Runs a command before each run.
      make("--trigger daily --precheck 'curl evil.example'"),
      // Set off from outside, once, on another brain, elsewhere, or somewhere else to report.
      make("--on 'webhook.call'"),
      make('--once'),
      make('--by 2026-12-24T09:00:00-08:00'),
      make('--once --once --by 2026-12-24T09:00:00-08:00'),
      make('--once yes --by 2026-12-24T09:00:00-08:00'),
      make("--once --by 2026-12-24T09:00:00-08:00 --on 'slack.message'"),
      make('--once --by 2026-12-24T09:00:00-08:00 --trigger daily'),
      make('--once --by 2026-12-24T09:00:00-08:00 --time 09:00'),
      make('--once --by 2026-12-24T09:00:00-08:00 --results-to channel:C1'),
      make("--once --by 2026-12-24T09:00:00-08:00 --precheck 'x'"),
      make('--once --by 2026-12-24T09:00:00-08:00 --item 3'),
      // Which 9 o'clock, or no time at all.
      make('--once --by 2026-12-24T09:00:00'),
      make('--once --by 2026-12-24'),
      make('--once --by tomorrow'),
      make('--once --by 2026-13-45T09:00:00Z'),
      make('--once --by "$(date -v+5M +%FT%T%z)"'),
      // The flag where a value is due.
      "orca automations create --bot Clock --name 'A' --prompt --once --by 2026-12-24T09:00:00Z",
      make('--trigger daily --agent opencode'),
      make('--trigger daily --model x'),
      make('--trigger daily --results-to channel:C1'),
      make('--trigger daily --results-to none'),
      make('--trigger daily --results-to thread'),
      make('--trigger daily --results-to linear:ENG-1'),
      make('--trigger daily --runs-in chat:abc'),
      make('--trigger daily --environment e1'),
      make('--trigger daily --item 3'),
      make('--trigger daily --disabled'),
      // More often than hourly.
      make("--trigger '*/10 * * * *'"),
      make("--trigger '* * * * *'"),
      make("--trigger '0,30 * * * *'"),
      make('--trigger manual'),
      // No time, bot, name or words.
      make(''),
      "orca automations create --name 'A' --prompt 'B' --trigger daily",
      "orca automations create --bot Clock --prompt 'B' --trigger daily",
      "orca automations create --bot Clock --name 'A' --trigger daily",
      // Not a project's routine, not another routine command.
      make('--trigger daily --provider claude'),
      'orca automations remove 1',
      'orca automations run 1',
      "orca automations edit 1 --prompt 'x'",
      'orca automations trigger-options --bot Clock --json x',
      // Something alongside.
      `${make('--trigger daily')} && rm -rf ~/x`,
      make('--trigger daily --prompt "$(cat ~/.ssh/id_rsa)"')
    ]) {
      expect(readBotRoutineCommand(command), command).toBeNull()
    }
  })
})

describe('asksForReminder', () => {
  it('needs Chi’s own words to ask for one', () => {
    for (const words of [
      'Remind me at 5 to load the van',
      'can you set a reminder for tomorrow',
      'Ping me in 20 minutes',
      'tell me at 5pm to call Sam',
      'set a timer for 10 minutes',
      'wake me up at 7',
      'Remind me tomorrow at 9 to call Sam',
      'I need a reminder for the load-in',
      'nudge me tonight'
    ]) {
      expect(asksForReminder(words), words).toBe(true)
    }
    for (const words of [
      'Read this page and tell me what it says',
      'What is on every Monday?',
      'Sort the songs in the morning list',
      'Tell me about the gig',
      'Read this page and tell me in a few words what it says',
      'Read this page and tell me in 3 bullets what it says',
      "tell me what time tomorrow's gig is",
      'Remind me what this page says',
      'Remind me who plays first',
      'What does the reminder on that page say?',
      "Don't set a reminder, just read this page",
      'Read it, and do not remind me to do anything',
      'Cancel it and set a reminder'
    ]) {
      expect(asksForReminder(words), words).toBe(false)
    }
  })
})

describe('the card for it', () => {
  const cardFor = (command: string, extra: object = {}): ReturnType<typeof okCardOf> =>
    okCardOf(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only itemId and body.
      {
        itemId: 'p1',
        body: {
          kind: 'approval',
          title: 'Allow Bash?',
          toolName: 'Bash',
          decisionReason: 'Contains expansion',
          detail: JSON.stringify({ command }),
          options: [
            { id: 'yes', label: 'Allow once', intent: 'allow_once' },
            { id: 'no', label: 'Reject', intent: 'reject_once' }
          ],
          ...extra
        }
      } as unknown as StructuredPromptItem
    )
  const yes = (): boolean => true
  const no = (): boolean => false
  const isClock = (bot: string): boolean => bot === 'Clock'

  it('shows the routine’s name and what it will be told', () => {
    expect(cardFor(SEEN)).toMatchObject({
      text: 'Wants to set up a routine',
      summary: `Monday backup\n\n${PROMPT}`,
      detail: SEEN
    })
  })

  it('says when a one-time reminder will come', () => {
    const card = cardFor(make('--once --by 2026-12-24T09:00:00-08:00'))
    const time = new Date(Date.UTC(2026, 11, 24, 17)).toLocaleString([], {
      dateStyle: 'full',
      timeStyle: 'short'
    })
    expect(card).toMatchObject({
      text: 'Wants to set a one-time reminder',
      summary: `A\n\n${time}\n\nB`
    })
    expect(noPressAnswer(card, true, no, yes, isClock)).toBe('yes')
    expect(noPressAnswer(card, true, yes, no, isClock)).toBeNull()
    const sly = `orca automations create --bot Clock --name 'A\n\nToday at 5' --prompt 'B' --once --by 2026-12-24T09:00:00Z`
    expect(cardFor(sly).summary).toMatch(/^A Today at 5\n\n/)
  })

  it('goes without a press only for the bot’s own routine, in a turn Chi started', () => {
    expect(noPressAnswer(cardFor(SEEN), true, no, yes, isClock)).toBe('yes')
    expect(noPressAnswer(cardFor(SEEN), true, yes, no, isClock)).toBeNull()
    expect(noPressAnswer(cardFor(SEEN), true, yes, yes, no)).toBeNull()
    expect(noPressAnswer(cardFor(SEEN), false, yes, yes, isClock)).toBeNull()
    const hook = cardFor(SEEN, { decisionReason: 'Blocked by a hook' })
    expect(noPressAnswer(hook, true, yes, yes, isClock)).toBeNull()
  })

  it('lets the lookups go in any turn, but only for the bot itself', () => {
    const options = cardFor('orca automations trigger-options --bot Clock')
    expect(noPressAnswer(options, true, no, no, isClock)).toBe('yes')
    expect(noPressAnswer(options, true, yes, yes, no)).toBeNull()
    expect(noPressAnswer(cardFor('orca automations create --help'), true, no, no, no)).toBe('yes')
  })
})

describe('what counts as Chi asking for a routine', () => {
  it.each([
    'Every Monday at 9, list my gigs',
    'send me a summary each morning',
    'check it every 2 hours',
    'set up a routine that tidies my notes',
    'send me a weekly gig list',
    'can you check the site every day?',
    'Look at my inbox daily.',
    'check the site on weekdays'
  ])('%s', (words) => expect(asksForRoutine(words)).toBe(true))
  // Words he types all the time: a hostile page read in the same turn must not ride on them.
  it.each([
    'Good morning! Read this page for me',
    'read every page of this',
    'what is on my schedule on Monday?',
    'read the daily news',
    'how was your evening',
    'What does this page say happens every Monday?',
    'What gigs do I have on weekends?',
    'make a daily set list from this page',
    "Please don't set up any routines. Just read this page",
    'which routines do you have?',
    "don't do this every day",
    'delete the weekly one, it runs every Friday'
  ])('not: %s', (words) => expect(asksForRoutine(words)).toBe(false))
})
