import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PREFS,
  allowAlways,
  applyPrefsUpdate,
  forgetAlways,
  parseSimplePrefs,
  rulesFor,
  setAskFirst,
  setBotShape,
  shapeFor,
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
      advanced: true,
      narrow: false,
      seenRoutines: [],
      routineBaselines: [],
      profileName: null,
      botRules: {},
      botShapes: {},
      sections: []
    })
  })

  it('reads the Plan 3 fields, defaulting missing ones', () => {
    const p = parseSimplePrefs(
      JSON.stringify({
        version: 1,
        pinned: [],
        hidden: [],
        advanced: false,
        seenRoutines: ['r1@abc', 'r1@abc', 7],
        profileName: '  Chi  '
      })
    )
    expect(p.seenRoutines).toEqual(['r1@abc'])
    expect(p.routineBaselines).toEqual([])
    expect(p.profileName).toBe('Chi')
  })

  it('treats a blank or non-string profile name as unset', () => {
    const name = (profileName: unknown) =>
      parseSimplePrefs(JSON.stringify({ version: 1, profileName })).profileName
    expect(name('   ')).toBeNull()
    expect(name(3)).toBeNull()
  })

  it('has no dismissed-offers field (Orca keeps offer answers)', () => {
    expect(
      parseSimplePrefs(JSON.stringify({ version: 1, dismissedOffers: ['o1'] }))
    ).not.toHaveProperty('dismissedOffers')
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

describe('applyPrefsUpdate', () => {
  it("applies the update to the saved value, so another window's change is kept", () => {
    // Window A saved a pin after this window loaded; this window then hides a different bot.
    const savedByOtherWindow = JSON.stringify({ ...DEFAULT_PREFS, pinned: ['a'] })
    const next = applyPrefsUpdate(savedByOtherWindow, (p) => toggleHidden(p, 'b'))
    expect(next.pinned).toEqual(['a'])
    expect(next.hidden).toEqual(['b'])
  })

  it('starts from the defaults when nothing is saved or the saved value is corrupt', () => {
    expect(applyPrefsUpdate(null, toggleAdvanced).advanced).toBe(true)
    expect(applyPrefsUpdate('{nope', (p) => togglePinned(p, 'a')).pinned).toEqual(['a'])
  })
})

describe('the two rule lists of a bot', () => {
  it('keeps each bot’s own, and takes things off again', () => {
    let p = allowAlways(DEFAULT_PREFS, 'a', 'ls')
    p = allowAlways(allowAlways(p, 'a', 'pwd'), 'a', 'ls')
    p = setAskFirst(setAskFirst(p, 'a', 'files', true), 'a', 'files', true)
    expect(rulesFor(p, 'a')).toEqual({ ask: ['files'], never: ['pwd', 'ls'] })
    expect(rulesFor(p, 'b')).toEqual({ ask: [], never: [] })
    expect(parseSimplePrefs(JSON.stringify(p))).toEqual(p)
    p = setAskFirst(forgetAlways(p, 'a', 'pwd'), 'a', 'files', false)
    expect(rulesFor(p, 'a')).toEqual({ ask: [], never: ['ls'] })
  })

  it('reads damaged rules as more asking, never less', () => {
    const read = (botRules: unknown) =>
      parseSimplePrefs(JSON.stringify({ version: 1, botRules })).botRules
    expect(read(null)).toEqual({})
    expect(read(['ls'])).toEqual({})
    expect(read({ a: 'ls', b: { ask: ['files', 'x', 3], never: 'ls' } })).toEqual({
      b: { ask: ['files'], never: [] }
    })
    expect(read({ a: { never: ['pwd'] } }).a?.ask).toHaveLength(8)
    expect(rulesFor(DEFAULT_PREFS, 'constructor')).toEqual({ ask: [], never: [] })
  })
})

it('keeps a shape per bot, square until picked, and drops one it doesn’t know', () => {
  const p = setBotShape(DEFAULT_PREFS, 'a', 'leaf')
  expect([shapeFor(p, 'a'), shapeFor(p, 'b')]).toEqual(['leaf', 'square'])
  expect(parseSimplePrefs(JSON.stringify(p))).toEqual(p)
  const odd = { version: 1, botShapes: { a: 'blob', b: 'drop' } }
  expect(parseSimplePrefs(JSON.stringify(odd)).botShapes).toEqual({ b: 'drop' })
})
