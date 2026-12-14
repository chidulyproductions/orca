import { describe, expect, it } from 'vitest'
import { BRAINS, brainUpdate, currentBrain, permissionFor } from './brains'

describe('BRAINS', () => {
  it('lists Claude, DeepSeek · free and Gemini · free, in that order', () => {
    expect(BRAINS.map((b) => b.label)).toEqual(['Claude', 'DeepSeek · free', 'Gemini · free'])
  })

  it('lets Chi pick Claude and DeepSeek, and not Gemini until he has a key', () => {
    expect(BRAINS.map((b) => b.pickable)).toEqual([true, true, false])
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
