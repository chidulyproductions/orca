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
  it('uses Orca’s sidebar order (new bots on top, newest first; dragged bots after) and colours by position', () => {
    const r = arrangeRoster(
      [bot('c', { createdAt: 3 }), bot('a', { sidebarOrder: 0 }), bot('b', { createdAt: 1 })],
      DEFAULT_PREFS
    )
    expect(r.main.map((b) => b.key)).toEqual(['c', 'b', 'a'])
    expect(r.main.map((b) => b.color)).toEqual(['#ef4444', '#f97316', '#eab308'])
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
