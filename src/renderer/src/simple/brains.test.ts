import { describe, expect, it } from 'vitest'
import { BRAINS, brainChoice, brainUpdate, currentBrain, permissionFor } from './brains'

describe('BRAINS', () => {
  it('lists Claude, DeepSeek · free and Gemini · free, in that order', () => {
    expect(BRAINS.map((b) => b.label)).toEqual(['Claude', 'DeepSeek · free', 'Gemini · free'])
  })

  it('warns, before a switch, about the one brain whose company may read the chats', () => {
    expect(BRAINS.map((b) => b.warning !== null)).toEqual([false, false, true])
  })
})

describe('currentBrain', () => {
  const [claude, deepseek, gemini] = BRAINS

  it('recognises each brain from a bot’s agent and model', () => {
    expect(currentBrain({ agent: 'claude' })).toBe(claude)
    expect(currentBrain({ agent: 'claude', launch: { model: 'sonnet' } })).toBe(claude)
    expect(currentBrain({ agent: 'opencode', launch: { model: deepseek.model ?? '' } })).toBe(
      deepseek
    )
    expect(currentBrain({ agent: 'opencode', launch: { model: gemini.model ?? '' } })).toBe(gemini)
  })

  it('returns null for anything else', () => {
    expect(
      currentBrain({ agent: 'opencode', launch: { model: 'opencode/mimo-v2.6-flash-free' } })
    ).toBeNull()
    expect(currentBrain({ agent: 'opencode' })).toBeNull()
    expect(currentBrain({ agent: 'opencode', launch: null })).toBeNull()
    expect(currentBrain({ agent: 'cursor' })).toBeNull()
  })
})

describe('brainUpdate', () => {
  it('builds the update that switches a bot to each brain', () => {
    expect(brainUpdate(BRAINS[0])).toEqual({ agent: 'claude', launch: null })
    expect(brainUpdate(BRAINS[1])).toEqual({
      agent: 'opencode',
      launch: { model: 'opencode/deepseek-v4.1-flash-free' }
    })
    expect(brainUpdate(BRAINS[2])).toEqual({
      agent: 'opencode',
      launch: { model: 'google/gemini-3.5-flash-lite' }
    })
  })
})

describe('permissionFor', () => {
  it('asks first for Claude, per the quiet-mode research', () => {
    expect(permissionFor('claude')).toBe('ask')
  })

  it('asks first for every other brain and never gives full access', () => {
    for (const agent of ['opencode', 'gemini', 'kimi', '']) {
      expect(permissionFor(agent)).toBe('ask')
    }
  })
})

describe('brainChoice', () => {
  const deepseek = BRAINS.find((b) => b.id === 'deepseek-free')!
  const gemini = BRAINS.find((b) => b.id === 'gemini-free')!
  it('on this Mac, offers what it always did', () => {
    expect(brainChoice(deepseek, { current: false, server: null })).toEqual({
      pickable: true,
      note: 'Starts a fresh chat'
    })
    expect(brainChoice(gemini, { current: false, server: null }).pickable).toBe(true)
    expect(brainChoice(deepseek, { current: true, server: null })).toEqual({
      pickable: false,
      note: 'In use'
    })
  })
  it('on a server, offers only a brain whose program is there', () => {
    const on = (installed: readonly string[] | null) =>
      brainChoice(deepseek, { current: false, server: { name: 'Home server', installed } })
    expect(on(['claude', 'opencode']).pickable).toBe(true)
    expect(on(['claude'])).toEqual({ pickable: false, note: 'Not set up on Home server' })
    // Not known yet, or the server didn't answer: never offered on a guess.
    expect(on(null)).toEqual({ pickable: false, note: 'Checking Home server…' })
    const server = { name: 'Home server', installed: null, checkFailed: true }
    expect(brainChoice(deepseek, { current: false, server })).toEqual({
      pickable: false,
      note: 'Couldn’t check Home server'
    })
  })
  it('never offers Gemini on a server: Chi’s key is only on this Mac', () => {
    const server = { name: 'Home server', installed: ['claude', 'opencode'] }
    expect(brainChoice(gemini, { current: false, server })).toEqual({
      pickable: false,
      note: 'Only on this Mac'
    })
  })
})
