import { describe, expect, it } from 'vitest'
import { RAINBOW, nextRainbowColor, rainbowColours } from './rainbow'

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

describe('rainbowColours', () => {
  it("keeps a bot's own rainbow colour, in any case", () => {
    expect(rainbowColours([{ key: 'a', avatarColor: '#8B5CF6', createdAt: 0 }])).toEqual(
      new Map([['a', '#8b5cf6']])
    )
  })

  it('gives missing or non-rainbow colours the next unused rainbow colour, oldest first', () => {
    expect(
      rainbowColours([
        { key: 'new', avatarColor: '#123456', createdAt: 9 },
        { key: 'old', avatarColor: null, createdAt: 1 },
        { key: 'red', avatarColor: '#ef4444', createdAt: 5 }
      ])
    ).toEqual(
      new Map([
        ['red', '#ef4444'],
        ['old', '#f97316'],
        ['new', '#eab308']
      ])
    )
  })
})
