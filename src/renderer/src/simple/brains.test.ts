import { describe, expect, it } from 'vitest'
import { permissionFor } from './brains'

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
