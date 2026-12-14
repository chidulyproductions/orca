import { describe, expect, it } from 'vitest'
import { arrangeRoster } from './roster'
import { coloursToSave, filterRoster, nextBotName } from './roster-tools'
import { DEFAULT_PREFS } from './simple-prefs'

const rb = (key: string, name: string, color = '#ef4444') => ({ key, name, color })

describe('filterRoster', () => {
  const roster = {
    pinned: [rb('a', 'Chief of Staff')],
    main: [rb('b', 'Gig Helper'), rb('c', 'Taxes')],
    hidden: [rb('d', 'Old Gig Bot')]
  }
  it('returns the roster unchanged for an empty or blank query', () => {
    expect(filterRoster(roster, '')).toBe(roster)
    expect(filterRoster(roster, '   ')).toBe(roster)
  })
  it('keeps bots whose name contains the query, ignoring case, in every section', () => {
    expect(filterRoster(roster, 'gIg')).toEqual({
      pinned: [],
      main: [rb('b', 'Gig Helper')],
      hidden: [rb('d', 'Old Gig Bot')]
    })
  })
})

describe('coloursToSave', () => {
  it('lists bots whose stored colour differs from the colour shown', () => {
    const inputs = [
      { key: 'a', name: 'A', createdAt: 0, avatarColor: '#ef4444' },
      { key: 'b', name: 'B', createdAt: 0 },
      { key: 'c', name: 'C', createdAt: 0, avatarColor: '#EF4444' },
      { key: 'd', name: 'D', createdAt: 0, avatarColor: '#123456' }
    ]
    const shown = [rb('a', 'A'), rb('b', 'B', '#f97316'), rb('c', 'C'), rb('d', 'D', '#eab308')]
    expect(coloursToSave(inputs, shown)).toEqual([
      { key: 'b', color: '#f97316' },
      { key: 'c', color: '#ef4444' },
      { key: 'd', color: '#eab308' }
    ])
  })
})

describe('coloursToSave with the roster’s colours', () => {
  it('saves several colourless bots the next unused rainbow colours, never all red', () => {
    const inputs = [
      { key: 'chief', name: 'Chief', createdAt: 1, avatarColor: '#ef4444' },
      { key: 'a', name: 'A', createdAt: 2 },
      { key: 'b', name: 'B', createdAt: 3, avatarColor: '#0ea5e9' },
      { key: 'c', name: 'C', createdAt: 4, avatarColor: null }
    ]
    const roster = arrangeRoster(inputs, DEFAULT_PREFS)
    const saved = coloursToSave(inputs, [...roster.pinned, ...roster.main, ...roster.hidden])
    expect(saved).toEqual(
      expect.arrayContaining([
        { key: 'a', color: '#f97316' },
        { key: 'b', color: '#eab308' },
        { key: 'c', color: '#22c55e' }
      ])
    )
    expect(saved).toHaveLength(3)
  })
})

describe('nextBotName', () => {
  it('uses the base name when free, else the first free number from 2', () => {
    expect(nextBotName('New Bot', [])).toBe('New Bot')
    expect(nextBotName('New Bot', ['new bot'])).toBe('New Bot 2')
    expect(nextBotName('New Bot', ['New Bot', 'New Bot 2', 'New Bot 4'])).toBe('New Bot 3')
  })
})
