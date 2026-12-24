import { flagPairs, orcaCommandWords } from './orca-command'

/** What a bot does with a to-do list, read from the exact shell command an approval is for. */
export type BotTodo =
  | { does: 'add'; title: string }
  | { does: 'list' }
  /** `item`: the to-do's number. Whose it is, the command doesn't say (see use-simple-chat.ts). */
  | { does: 'change' | 'comment' | 'finish' | 'drop' | 'show' | 'ask'; item: string }

/** Off until Chi says yes (docs/needs-chi.md): a to-do that puts a question to him still shows a card
 *  first, though the window shows the question itself now (TodoQuestions.tsx). */
export const TODO_QUESTION_GOES = false

// Left out on purpose, so a command using them still asks: --for / --chat / --bot / --everyone
// (another bot's or chat's list), --environment / --pairing-code (another computer), every -file
// twin and --file (reads a file into it), --link (ties outside work to it), and --force (closes over
// Orca's refusal).
const ADD = new Set(['--title', '--description', '--done-means', '--status'])
const LIST = { pairs: new Set(['--status', '--limit', '--cursor']), alone: ['--all', '--here'] }
const BY_NUMBER: ReadonlyMap<
  string,
  { does: Extract<BotTodo, { item: string }>['does']; pairs: ReadonlySet<string>; needs?: string }
> = new Map([
  [
    'set',
    {
      does: 'change',
      pairs: new Set([
        '--expected-version',
        '--title',
        '--description',
        '--done-means',
        '--status',
        '--note',
        '--reason',
        '--comment'
      ])
    }
  ],
  ['comment', { does: 'comment', pairs: new Set(['--text']), needs: '--text' }],
  ['done', { does: 'finish', pairs: new Set(['--note']) }],
  ['cancel', { does: 'drop', pairs: new Set(['--reason']), needs: '--reason' }],
  ['show', { does: 'show', pairs: new Set(['--after']) }]
])

/** The words without each of `alone`, once at most: a second one is left in, and fails later. */
function without(words: readonly string[], alone: readonly string[]): string[] {
  return words.filter((word, i) => !alone.includes(word) || words.indexOf(word) !== i)
}

const WITH_A_QUESTION: ReadonlySet<string> = new Set([
  '--status',
  '--comment',
  '--expected-version'
])

/** The words without a question for Chi (`--ask … --option … --recommended 2 --multi`, any number of
 *  times); `asked` says there was one. Null when a part of it isn't plain or stands before any --ask. */
function withoutQuestion(words: readonly string[]): { rest: string[]; asked: boolean } | null {
  const rest: string[] = []
  let asked = false
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i] ?? ''
    if (word === '--multi' && asked) {
      continue
    }
    if (!['--ask', '--option', '--recommended'].includes(word)) {
      rest.push(word)
      // A flag's own value is never read as a flag: it goes along, and flagPairs judges it.
      if (word.startsWith('--') && i + 1 < words.length) {
        i += 1
        rest.push(words[i] ?? '')
      }
      continue
    }
    asked ||= word === '--ask'
    i += 1
    const value = words[i]
    if (!asked || !value?.trim() || value.startsWith('--')) {
      return null
    }
  }
  return { rest, asked }
}

/** What the command does with a to-do list, when the whole command is one plain `orca bot item …`
 *  and nothing else. Null for everything else. */
export function readBotTodoCommand(full: string): BotTodo | null {
  const [group, noun, verb, ...given] = orcaCommandWords(full) ?? []
  if (group !== 'bot' || noun !== 'item' || verb === undefined) {
    return null
  }
  const rest = without(given, ['--json'])
  if (verb === 'add') {
    const title = flagPairs(rest, ADD)?.get('--title')?.trim()
    return title ? { does: 'add', title } : null
  }
  if (verb === 'list') {
    return flagPairs(without(rest, LIST.alone), LIST.pairs) ? { does: 'list' } : null
  }
  const known = BY_NUMBER.get(verb)
  const [item, ...flags] = rest
  if (known === undefined || item === undefined || !/^\d{1,9}$/.test(item)) {
    return null
  }
  const question = verb === 'set' ? withoutQuestion(flags) : { rest: flags, asked: false }
  const pairs = question && flagPairs(question.rest, known.pairs)
  if (question === null || pairs === null || (known.needs && !pairs.has(known.needs))) {
    return null
  }
  if (question.asked || pairs.get('--status')?.trim().replace('_', '-') === 'needs-you') {
    // The card says only that it asks, so a command that changes more is shown as any other command.
    const only = [...pairs.keys()].every((flag) => WITH_A_QUESTION.has(flag))
    const status = pairs.get('--status')?.trim().replace('_', '-') ?? 'needs-you'
    return only && status === 'needs-you' ? { does: 'ask', item } : null
  }
  return verb === 'set' && pairs.size === 0 ? null : { does: known.does, item }
}

/** The card's own words for it, never the bot's label. */
export function todoText(todo: BotTodo): string {
  switch (todo.does) {
    case 'add':
      return 'Wants to add a to-do to its own list'
    case 'list':
      return 'Wants to see its own to-do list'
    case 'change':
      return `Wants to change to-do ${todo.item}`
    case 'comment':
      return `Wants to add a comment to to-do ${todo.item}`
    case 'finish':
      return `Wants to mark to-do ${todo.item} as done`
    case 'ask':
      return `Wants to ask you something on to-do ${todo.item}`
    case 'drop':
      return `Wants to drop to-do ${todo.item}`
    case 'show':
      return `Wants to look at to-do ${todo.item}`
  }
}
