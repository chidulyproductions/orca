import { describe, expect, it } from 'vitest'
import { RAINBOW, displayColor, nextRainbowColor } from './rainbow'

describe('nextRainbowColor', () => {
  it('starts at red and walks the rainbow in order', () => {
    expect(nextRainbowColor([])).toBe('#ef4444')
    expect(nextRainbowColor(['#ef4444'])).toBe('#f97316')
    expect(nextRainbowColor(RAINBOW.slice(0, 7))).toBe('#ec4899')
  })

  it('starts again after pink, filling the least-used colour first', () => {
    expect(nextRainbowColor([...RAINBOW])).toBe('#ef4444')
    expect(nextRainbowColor([...RAINBOW, '#ef4444'])).toBe('#f97316')
  })

  it('ignores non-rainbow, missing and differently-cased colours correctly', () => {
    expect(nextRainbowColor([null, undefined, '#123456'])).toBe('#ef4444')
    expect(nextRainbowColor(['#EF4444'])).toBe('#f97316')
  })
})

describe('displayColor', () => {
  it("keeps a bot's own rainbow colour", () => {
    expect(displayColor('#8b5cf6', 0)).toBe('#8b5cf6')
  })

  it('maps missing or non-rainbow colours onto the rainbow by list position', () => {
    expect(displayColor(null, 0)).toBe('#ef4444')
    expect(displayColor('#123456', 9)).toBe('#f97316')
  })
})
