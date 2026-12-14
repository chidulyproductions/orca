import { describe, expect, it } from 'vitest'
import { OPENCODE_ASK_RULES, openCodeAskPlan } from './opencode-ask'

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

describe('openCodeAskPlan', () => {
  it('writes the ask rules when the folder has no opencode.json', () => {
    const plan = openCodeAskPlan(null, false)
    expect(plan.kind).toBe('write')
    if (plan.kind === 'write') {
      expect(JSON.parse(plan.content)).toEqual({
        $schema: 'https://opencode.ai/config.json',
        permissions: OPENCODE_ASK_RULES
      })
    }
  })

  it('writes over an empty file', () => {
    expect(openCodeAskPlan('  \n', false).kind).toBe('write')
  })

  it('is ready when the file already holds the ask rules', () => {
    const written = openCodeAskPlan(null, false)
    const content = written.kind === 'write' ? written.content : ''
    expect(openCodeAskPlan(content, false)).toEqual({ kind: 'ready' })
  })

  it('is ready when Chi’s own file ends with the ask rules', () => {
    const content = JSON.stringify({
      model: 'x',
      permissions: [{ action: 'shell', resource: 'ls', effect: 'allow' }, ...OPENCODE_ASK_RULES]
    })
    expect(openCodeAskPlan(content, false)).toEqual({ kind: 'ready' })
  })

  it('never overwrites a file someone else wrote', () => {
    for (const content of [
      '{"permission":{"edit":"allow"}}',
      '{"permissions":[{"action":"*","resource":"*","effect":"allow"}]}',
      '{ // jsonc\n}',
      'not json',
      '[]'
    ]) {
      expect(openCodeAskPlan(content, false)).toEqual({ kind: 'blocked' })
    }
  })

  it('is blocked when another OpenCode config in the folder would override opencode.json', () => {
    expect(openCodeAskPlan(null, true)).toEqual({ kind: 'blocked' })
  })
})
