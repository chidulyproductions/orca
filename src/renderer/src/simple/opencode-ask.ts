// OpenCode bots ignore Orca's `permissionMode: 'ask'` (Plan 2 Task 2): OpenCode's own default lets
// every tool run. Its permission rules come from config, and the closest `opencode.json` to the
// folder it runs in wins over the global one (https://opencode.ai/docs/config,
// https://opencode.ai/docs/permissions, read 2026-12-14). So a bot gets an `opencode.json` in its
// home folder that asks first, and Orca shows each ask as an OK card.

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

export const OPENCODE_ASK_FILE = 'opencode.json'

/** Config files in the same folder that OpenCode merges over `opencode.json`. */
export const OPENCODE_OVERRIDE_FILES = [
  'opencode.jsonc',
  '.opencode/opencode.json',
  '.opencode/opencode.jsonc'
] as const

export type OpenCodeAskPlan =
  | { kind: 'write'; content: string }
  | { kind: 'ready' }
  | { kind: 'blocked' }

const sameRule = (a: unknown, b: Rule): boolean =>
  typeof a === 'object' &&
  a !== null &&
  'action' in a &&
  'resource' in a &&
  'effect' in a &&
  a.action === b.action &&
  a.resource === b.resource &&
  a.effect === b.effect

function endsWithAskRules(content: string): boolean {
  let config: unknown
  try {
    config = JSON.parse(content)
  } catch {
    return false
  }
  if (typeof config !== 'object' || config === null || !('permissions' in config)) {
    return false
  }
  const rules = config.permissions
  if (!Array.isArray(rules) || rules.length < OPENCODE_ASK_RULES.length) {
    return false
  }
  const tail = rules.slice(rules.length - OPENCODE_ASK_RULES.length)
  return OPENCODE_ASK_RULES.every((rule, i) => sameRule(tail[i], rule))
}

/** What to do with the bot's `opencode.json` (`existing` is null when missing). A file someone else
 *  wrote is never changed: it is ready only if it already ends with the ask rules. */
export function openCodeAskPlan(
  existing: string | null,
  otherConfigFound: boolean
): OpenCodeAskPlan {
  if (otherConfigFound) {
    return { kind: 'blocked' }
  }
  if (existing === null || existing.trim() === '') {
    const config = { $schema: 'https://opencode.ai/config.json', permissions: OPENCODE_ASK_RULES }
    return { kind: 'write', content: `${JSON.stringify(config, null, 2)}\n` }
  }
  return endsWithAskRules(existing) ? { kind: 'ready' } : { kind: 'blocked' }
}
