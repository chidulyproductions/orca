import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PREFS,
  parseSimplePrefs,
  toggleAdvanced,
  toggleHidden,
  togglePinned
} from './simple-prefs'

describe('parseSimplePrefs', () => {
  it('falls back to defaults for missing, corrupt or wrong-version data', () => {
    expect(parseSimplePrefs(null)).toEqual(DEFAULT_PREFS)
    expect(parseSimplePrefs('{not json')).toEqual(DEFAULT_PREFS)
    expect(parseSimplePrefs('{"version":2,"pinned":["a"]}')).toEqual(DEFAULT_PREFS)
  })

  it('keeps valid fields and drops bad entries', () => {
    const raw = JSON.stringify({ version: 1, pinned: ['a', 3, 'b'], hidden: 'x', advanced: true })
    expect(parseSimplePrefs(raw)).toEqual({
      version: 1,
      pinned: ['a', 'b'],
      hidden: [],
      advanced: true
    })
  })

  it('removes duplicates, and a key both pinned and hidden stays pinned only', () => {
    const raw = JSON.stringify({ version: 1, pinned: ['a', 'a'], hidden: ['a', 'b', 'b'] })
    expect(parseSimplePrefs(raw)).toMatchObject({ pinned: ['a'], hidden: ['b'] })
  })
})

describe('toggles', () => {
  it('pinning un-hides; hiding un-pins', () => {
    const hidden = toggleHidden(DEFAULT_PREFS, 'a')
    expect(hidden.hidden).toEqual(['a'])
    const pinned = togglePinned(hidden, 'a')
    expect(pinned).toMatchObject({ pinned: ['a'], hidden: [] })
    expect(toggleHidden(pinned, 'a')).toMatchObject({ pinned: [], hidden: ['a'] })
  })

  it('toggling twice restores the original', () => {
    expect(togglePinned(togglePinned(DEFAULT_PREFS, 'a'), 'a')).toEqual(DEFAULT_PREFS)
    expect(toggleAdvanced(toggleAdvanced(DEFAULT_PREFS))).toEqual(DEFAULT_PREFS)
  })
})
