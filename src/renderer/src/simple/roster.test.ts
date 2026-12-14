import { describe, expect, it } from 'vitest'
import { arrangeRoster, type RosterInput } from './roster'
import { DEFAULT_PREFS } from './simple-prefs'

const bot = (key: string, extra: Partial<RosterInput> = {}): RosterInput => ({
  key,
  name: key.toUpperCase(),
  createdAt: 0,
  ...extra
})

describe('arrangeRoster', () => {
  it('uses Orca’s sidebar order (new bots on top, newest first; dragged bots after)', () => {
    const r = arrangeRoster(
      [bot('c', { createdAt: 3 }), bot('a', { sidebarOrder: 0 }), bot('b', { createdAt: 1 })],
      DEFAULT_PREFS
    )
    expect(r.main.map((b) => b.key)).toEqual(['c', 'b', 'a'])
  })

  it('gives colourless bots the next unused rainbow colours, oldest bot first, never by position', () => {
    // Four bots made outside the + button, newest on top: none may all turn red.
    const r = arrangeRoster(
      [
        bot('chief', { createdAt: 1, avatarColor: '#ef4444' }),
        bot('w', { createdAt: 2 }),
        bot('x', { createdAt: 3, avatarColor: '#123456' }),
        bot('y', { createdAt: 4 }),
        bot('z', { createdAt: 5 })
      ],
      DEFAULT_PREFS
    )
    const colourOf = Object.fromEntries(r.main.map((b) => [b.key, b.color]))
    expect(colourOf).toEqual({
      chief: '#ef4444',
      w: '#f97316',
      x: '#eab308',
      y: '#22c55e',
      z: '#14b8a6'
    })
  })

  it('a colourless bot’s colour does not depend on where it sits in the list', () => {
    const bots = [bot('a', { createdAt: 1 }), bot('b', { createdAt: 2, sidebarOrder: 0 })]
    const first = arrangeRoster(bots, DEFAULT_PREFS)
    const moved = arrangeRoster(
      [bot('a', { createdAt: 1, sidebarOrder: 0 }), bot('b', { createdAt: 2 })],
      DEFAULT_PREFS
    )
    const colours = (r: typeof first) => Object.fromEntries(r.main.map((b) => [b.key, b.color]))
    expect(colours(first)).toEqual({ a: '#ef4444', b: '#f97316' })
    expect(colours(moved)).toEqual(colours(first))
  })

  it('splits pinned (in pin order), main and hidden, and keeps own rainbow colours', () => {
    const r = arrangeRoster([bot('a'), bot('b', { avatarColor: '#8b5cf6' }), bot('c')], {
      ...DEFAULT_PREFS,
      pinned: ['c', 'b'],
      hidden: ['a']
    })
    expect(r.pinned.map((b) => b.key)).toEqual(['c', 'b'])
    expect(r.pinned[1].color).toBe('#8b5cf6')
    expect(r.main).toEqual([])
    expect(r.hidden.map((b) => b.key)).toEqual(['a'])
  })

  it('ignores prefs that name bots which no longer exist', () => {
    const r = arrangeRoster([bot('a')], { ...DEFAULT_PREFS, pinned: ['gone'], hidden: ['gone2'] })
    expect(r).toMatchObject({ pinned: [], hidden: [] })
    expect(r.main.map((b) => b.key)).toEqual(['a'])
  })
})
