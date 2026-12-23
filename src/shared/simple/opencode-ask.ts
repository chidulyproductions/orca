// OpenCode bots ignore Orca's `permissionMode: 'ask'` (Plan 2 Task 2): OpenCode's own default lets
// every tool run. Its permission rules come from config files, merged in an order: the global one,
// `opencode.json` from the disk's root down to the bot's folder, then `.opencode/` the same way. So
// only the bot's own `.opencode/opencode.json` is read after every other. Rules for one agent still
// beat plain rules, so each agent gets them too (checked on OpenCode 2.5.1, 2026-12-22:
// docs/research/2026-12-22-gemini-and-ask-rules.md). Orca shows each ask as an OK card.

type Rule = { action: string; resource: string; effect: 'ask' | 'allow' }

/** OpenCode v2 rules; the last matching rule wins. Ask for everything (edits, shell, the web,
 *  folders outside the home, MCP tools…) except looking around and talking to Chi. */
export const OPENCODE_ASK_RULES: readonly Rule[] = [
  { action: '*', resource: '*', effect: 'ask' },
  { action: 'read', resource: '*', effect: 'allow' },
  { action: 'glob', resource: '*', effect: 'allow' },
  { action: 'grep', resource: '*', effect: 'allow' },
  { action: 'question', resource: '*', effect: 'allow' },
  { action: 'todowrite', resource: '*', effect: 'allow' },
  { action: 'skill', resource: '*', effect: 'allow' },
  // OpenCode's own default asks before reading secrets; the read allow above must not undo that.
  { action: 'read', resource: '*.env', effect: 'ask' },
  { action: 'read', resource: '*.env.*', effect: 'ask' },
  { action: 'read', resource: '*.env.example', effect: 'allow' }
]

/** OpenCode's two names in Orca: the program and the installer's alias for its 2.x. */
export const isOpenCode = (agent: string | null): boolean =>
  agent === 'opencode' || agent === 'opencode2'

export const OPENCODE_ASK_FOLDER = '.opencode'
export const OPENCODE_ASK_FILE = `${OPENCODE_ASK_FOLDER}/opencode.json`

const own = { permissions: OPENCODE_ASK_RULES }

/** The whole file: the rules for all agents, then again for each agent OpenCode ships with. The
 *  policy makes OpenCode ignore a saved "Always allow", which otherwise beats every rule. Bots hold
 *  this text: when it changes, the text before it has to be written over, not refused. */
export const OPENCODE_ASK_CONTENT = `${JSON.stringify(
  {
    $schema: 'https://opencode.ai/config.json',
    default_agent: 'build',
    permissions: OPENCODE_ASK_RULES,
    policies: [{ action: 'experimental.permission.save', resource: '*', effect: 'deny' }],
    agents: { build: own, plan: own, general: own, explore: own }
  },
  null,
  2
)}\n`

/** What the window wrote as `opencode.json` in the bot's folder until 2026-12-22. Harmless now. */
export const OPENCODE_ASK_CONTENT_BEFORE = `${JSON.stringify(
  { $schema: 'https://opencode.ai/config.json', permissions: OPENCODE_ASK_RULES },
  null,
  2
)}\n`

// What OpenCode reads after `opencode.json` in the same folder, or runs as code from it: either
// could loosen the rules.
export const READ_LATER: ReadonlySet<string> = new Set([
  'opencode.jsonc',
  'agent',
  'agents',
  'mode',
  'modes',
  'plugin',
  'plugins',
  'tool',
  'tools'
])

/** What to do with the bot's rules file. `existing` is null when missing; `beside`: the names in
 *  the same folder. A file someone else wrote is never changed. */
export function openCodeAskPlan(
  existing: string | null,
  beside: readonly string[]
): 'ready' | 'write' | 'blocked' {
  if (beside.some((name) => READ_LATER.has(name.toLowerCase()))) {
    return 'blocked'
  }
  if (existing === null || existing.trim() === '') {
    return 'write'
  }
  return existing.trim() === OPENCODE_ASK_CONTENT.trim() ? 'ready' : 'blocked'
}
