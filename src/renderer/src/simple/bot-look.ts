export type BotLook = 'idle' | 'thinking' | 'working' | 'waiting' | 'stuck' | 'done'

/** The face a bot shows. What needs Chi wins over what doesn't. */
export function botLook(s: {
  status: 'working' | 'attention' | 'idle' | null | undefined
  stuck: boolean
  needsYou: number | null
  usedTool: boolean
  smiling: boolean
}): BotLook {
  if (s.stuck) {
    return 'stuck'
  }
  if (s.status === 'attention' || (s.needsYou ?? 0) > 0) {
    return 'waiting'
  }
  if (s.status === 'working') {
    return s.usedTool ? 'working' : 'thinking'
  }
  return s.smiling ? 'done' : 'idle'
}

type ActionFacts = {
  toolName?: string
  toolInput?: string
  attentionAsksOnlyQuestions?: boolean
  usageLimitContinue?: unknown
}

// Tool names, lowercased: Claude's and OpenCode's.
const FILE_ACTIONS = new Map([
  ['read', 'Reading'],
  ['write', 'Writing'],
  ['edit', 'Changing'],
  ['multiedit', 'Changing'],
  ['notebookedit', 'Changing']
])
const ACTIONS = new Map([
  ['bash', 'Running a command'],
  ['shell', 'Running a command'],
  ['grep', 'Looking through files'],
  ['glob', 'Looking through files'],
  ['list', 'Looking through files'],
  ['websearch', 'Searching the web'],
  ['webfetch', 'Reading a web page'],
  ['task', 'Working with a helper'],
  ['agent', 'Working with a helper'],
  ['todowrite', 'Planning the steps']
])

/** The file's own name, or null when the input isn't plainly a path. */
function fileName(input: string | undefined): string | null {
  return input && !/["{}]/.test(input) ? (input.split(/[\\/]/).findLast(Boolean) ?? null) : null
}

// Worded from the tool's name; a command, search or web address may hold something private.
function toolAction(name: string, input: string | undefined): string {
  const tool = name.toLowerCase()
  const verb = FILE_ACTIONS.get(tool)
  if (verb) {
    return `${verb} ${fileName(input) ?? 'a file'}`
  }
  return ACTIONS.get(tool) ?? (tool.startsWith('mcp__') ? 'Using a connected app' : 'Working')
}

/** What the bot is doing, in a few words, for the hover. */
export function botAction(look: BotLook, facts: ActionFacts = {}): string {
  switch (look) {
    case 'idle':
      return 'Resting'
    case 'thinking':
      return 'Thinking'
    case 'working':
      return toolAction(facts.toolName ?? '', facts.toolInput)
    case 'waiting':
      return facts.attentionAsksOnlyQuestions ? 'Has a question for you' : 'Needs your OK'
    case 'stuck':
      return facts.usageLimitContinue === undefined
        ? 'Got stuck on its last try'
        : 'Reached its message limit'
    case 'done':
      return 'Finished'
  }
}
