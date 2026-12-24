import { expect, it } from 'vitest'
import { arrangeRoster } from './roster'
import { moveToSection, newSection, parseSections, removeSection, renameSection } from './sections'
import { DEFAULT_PREFS, parseSimplePrefs, togglePinned } from './simple-prefs'

const bots = ['a', 'b', 'c', 'd'].map((key, index) => ({ key, name: key, createdAt: index }))
const list = (p: typeof DEFAULT_PREFS) =>
  arrangeRoster(bots, p).main.map((b) => (b.section ? `${b.section}:${b.key}` : b.key))

it('puts bots under their heading, after the ones without, and each in one place only', () => {
  const start = list(DEFAULT_PREFS)
  const first = start[0] ?? ''
  let p = newSection(DEFAULT_PREFS, first, 's1')
  p = newSection(p, 'c', 's2')
  expect(list(p)).toEqual([...start.filter((k) => k !== first && k !== 'c'), `s1:${first}`, 's2:c'])
  p = moveToSection(p, 'c', 's1')
  expect(p.sections.map((s) => s.bots)).toEqual([[first, 'c'], []])
  expect(moveToSection(p, 'c', null).sections[0]?.bots).toEqual([first])
})

it('brings a pinned or hidden bot into the section it is moved to', () => {
  const p = moveToSection(newSection(togglePinned(DEFAULT_PREFS, 'a'), 'b', 's1'), 'a', 's1')
  expect(p.pinned).toEqual([])
  expect(list(p)).toContain('s1:a')
})

it('keeps a name that says something, and the bots when a heading goes', () => {
  const p = renameSection(newSection(DEFAULT_PREFS, 'a', 's1'), 's1', '  Weddings ')
  expect(p.sections[0]?.name).toBe('Weddings')
  expect(renameSection(p, 's1', '  ').sections[0]?.name).toBe('Weddings')
  expect(list(removeSection(p, 's1'))).toEqual(list(DEFAULT_PREFS))
})

it('survives a restart, and drops what it can’t read', () => {
  const p = renameSection(newSection(DEFAULT_PREFS, 'a', 's1'), 's1', 'Weddings')
  expect(parseSimplePrefs(JSON.stringify(p)).sections).toEqual(p.sections)
  expect(
    parseSections([null, { id: 's' }, { id: '', name: 'x', bots: [] }, { id: 1, name: 'x' }, 'x'])
  ).toEqual([])
  // One bot in two places, or two headings with one id: the first holds.
  const twice = [
    { id: 's1', name: 'A', bots: ['a', 'a'] },
    { id: 's1', name: 'B', bots: ['b'] },
    { id: 's2', name: 'C', bots: ['a', 'c'] }
  ]
  expect(parseSections(twice)).toEqual([
    { id: 's1', name: 'A', bots: ['a'] },
    { id: 's2', name: 'C', bots: ['c'] }
  ])
})
