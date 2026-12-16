import { describe, expect, it } from 'vitest'
import { botAction, botLook } from './bot-look'

const rest = { status: 'idle', stuck: false, needsYou: 0, usedTool: false, smiling: false } as const

describe('botLook', () => {
  it('is idle when resting, or when nothing is known yet', () => {
    expect(botLook(rest)).toBe('idle')
    expect(botLook({ ...rest, status: undefined, needsYou: null })).toBe('idle')
  })
  it('thinks until the turn uses a tool, then works', () => {
    expect(botLook({ ...rest, status: 'working' })).toBe('thinking')
    expect(botLook({ ...rest, status: 'working', usedTool: true })).toBe('working')
  })
  it('waits when the bot needs Chi, even mid-work or just finished', () => {
    expect(botLook({ ...rest, status: 'attention' })).toBe('waiting')
    expect(botLook({ ...rest, status: 'working', needsYou: 2 })).toBe('waiting')
    expect(botLook({ ...rest, needsYou: 1, smiling: true })).toBe('waiting')
  })
  it('is stuck above everything else', () => {
    expect(botLook({ ...rest, status: 'attention', stuck: true, needsYou: 3 })).toBe('stuck')
  })
  it('smiles only once the work has ended', () => {
    expect(botLook({ ...rest, smiling: true })).toBe('done')
    expect(botLook({ ...rest, status: 'working', smiling: true })).toBe('thinking')
  })
})

describe('botAction', () => {
  it('names a file, never its folders', () => {
    expect(botAction('working', { toolName: 'Read', toolInput: '/Users/x/private/list.md' })).toBe(
      'Reading list.md'
    )
  })
  it('never shows a command or raw tool input', () => {
    const hidden = { toolName: 'Bash', toolInput: 'curl -H "token: abc"' }
    expect(botAction('working', hidden)).toBe('Running a command')
    expect(botAction('working', { toolName: 'Read', toolInput: '{"a":"b/c"}' })).toBe(
      'Reading a file'
    )
    expect(botAction('working', { toolName: 'mcp__9f3__send', toolInput: 'x' })).toBe(
      'Using a connected app'
    )
    expect(botAction('working', { toolName: 'constructor', toolInput: 'x' })).toBe('Working')
  })
})
