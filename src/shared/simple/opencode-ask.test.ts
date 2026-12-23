import { describe, expect, it } from 'vitest'
import { OPENCODE_ASK_CONTENT, OPENCODE_ASK_RULES, openCodeAskPlan } from './opencode-ask'

type Rule = { action: string; resource: string; effect: string }

// OpenCode v2: the last matching rule wins; `*` matches anything. Enough of it to check our rules.
function effectOf(rules: readonly Rule[], action: string, resource: string): string | undefined {
  const matches = (pattern: string, value: string): boolean =>
    new RegExp(
      `^${pattern
        .split('*')
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('.*')}$`
    ).test(value)
  return rules.findLast((r) => matches(r.action, action) && matches(r.resource, resource))?.effect
}

describe('OPENCODE_ASK_RULES', () => {
  it('asks before edits, deletes, shell commands, the web, other folders and any other tool', () => {
    for (const [action, resource] of [
      ['edit', 'note.txt'],
      ['shell', 'rm note.txt'],
      ['shell', 'curl https://example.com'],
      ['external_directory', '/Users/someone/elsewhere/*'],
      ['webfetch', 'https://example.com'],
      ['subagent', 'general'],
      ['orca_send_message', '*']
    ]) {
      expect(effectOf(OPENCODE_ASK_RULES, action, resource)).toBe('ask')
    }
  })

  it('lets the bot look around its own folder and talk to Chi without asking', () => {
    for (const action of ['read', 'glob', 'grep', 'question', 'todowrite', 'skill']) {
      expect(effectOf(OPENCODE_ASK_RULES, action, 'notes/today.md')).toBe('allow')
    }
  })

  it('still asks before reading secrets, as OpenCode does by default', () => {
    expect(effectOf(OPENCODE_ASK_RULES, 'read', '.env')).toBe('ask')
    expect(effectOf(OPENCODE_ASK_RULES, 'read', 'app/.env.local')).toBe('ask')
    expect(effectOf(OPENCODE_ASK_RULES, 'read', '.env.example')).toBe('allow')
  })
})

describe('OPENCODE_ASK_CONTENT', () => {
  // Another file's rules for one agent beat plain rules (checked on OpenCode 2.5.1, 2026-12-22).
  it('gives the rules to every agent OpenCode ships with, and starts on one of them', () => {
    const config: unknown = JSON.parse(OPENCODE_ASK_CONTENT)
    const own = { permissions: OPENCODE_ASK_RULES }
    expect(config).toEqual({
      $schema: 'https://opencode.ai/config.json',
      default_agent: 'build',
      permissions: OPENCODE_ASK_RULES,
      // Without this, one "Always allow" pressed elsewhere beats every rule in new chats too.
      policies: [{ action: 'experimental.permission.save', resource: '*', effect: 'deny' }],
      agents: { build: own, plan: own, general: own, explore: own }
    })
  })
})

describe('openCodeAskPlan', () => {
  it('writes the rules when they are missing or empty', () => {
    expect(openCodeAskPlan(null, [])).toBe('write')
    expect(openCodeAskPlan('  \n', ['opencode.json'])).toBe('write')
  })

  it('is ready only when the file is exactly the rules', () => {
    expect(openCodeAskPlan(OPENCODE_ASK_CONTENT, ['opencode.json', 'plans'])).toBe('ready')
    const more = { ...JSON.parse(OPENCODE_ASK_CONTENT), agents: { build: { permissions: [] } } }
    expect(openCodeAskPlan(JSON.stringify(more), ['opencode.json'])).toBe('blocked')
  })

  it('never overwrites a file someone else wrote', () => {
    for (const content of ['{"permission":{"edit":"allow"}}', 'not json', '[]']) {
      expect(openCodeAskPlan(content, ['opencode.json'])).toBe('blocked')
    }
  })

  it('is blocked beside anything OpenCode reads over the rules', () => {
    for (const name of [
      'opencode.jsonc',
      'agent',
      'agents',
      'mode',
      'modes',
      'plugins',
      'tools',
      'Agents'
    ]) {
      expect(openCodeAskPlan(OPENCODE_ASK_CONTENT, ['opencode.json', name])).toBe('blocked')
      expect(openCodeAskPlan(null, [name])).toBe('blocked')
    }
  })
})
