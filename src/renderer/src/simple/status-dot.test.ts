import { describe, expect, it } from 'vitest'
import { botDot } from './status-dot'

describe('botDot', () => {
  it('is none when resting', () => {
    expect(botDot({ status: 'idle', stuck: false, needsYou: 0 })).toBe('none')
    expect(botDot({ status: null, stuck: false, needsYou: null })).toBe('none')
    expect(botDot({ status: undefined, stuck: false, needsYou: null })).toBe('none')
  })
  it('is blue while working', () => {
    expect(botDot({ status: 'working', stuck: false, needsYou: 0 })).toBe('blue')
  })
  it('is orange when the bot needs Chi, even mid-work', () => {
    expect(botDot({ status: 'attention', stuck: false, needsYou: 0 })).toBe('orange')
    expect(botDot({ status: 'working', stuck: false, needsYou: 2 })).toBe('orange')
  })
  it('is red when stuck, above everything else', () => {
    expect(botDot({ status: 'attention', stuck: true, needsYou: 3 })).toBe('red')
  })
})
