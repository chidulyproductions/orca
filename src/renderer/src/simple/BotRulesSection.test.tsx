// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { BotRulesSection } from './BotRulesSection'
import { botRefKey, type Bot } from './orca'
import { DEFAULT_PREFS, PREFS_KEY, allowAlways, parseSimplePrefs, rulesFor } from './simple-prefs'
import { updateSimplePrefs } from './simple-prefs-store'

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the section reads only these fields.
const bot = { hostId: 'local', id: 'b', name: 'Maker', agent: 'claude' } as Bot
const saved = () => rulesFor(parseSimplePrefs(localStorage.getItem(PREFS_KEY)), botRefKey(bot))

beforeEach(() => updateSimplePrefs(() => DEFAULT_PREFS))
afterEach(cleanup)

it('turns a kind of work back into a card, and off again', () => {
  render(<BotRulesSection bot={bot} />)
  const files = screen.getByRole('checkbox', { name: 'Saving files in its own folder' })
  fireEvent.click(files)
  expect(saved().ask).toEqual(['files'])
  fireEvent.click(files)
  expect(saved().ask).toEqual([])
})

it('lists what was allowed for good, with a way to remove it', () => {
  updateSimplePrefs((p) => allowAlways(p, botRefKey(bot), 'wc -l gigs.txt'))
  render(<BotRulesSection bot={bot} />)
  expect(screen.getByText('wc -l gigs.txt')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Remove wc -l gigs.txt' }))
  expect(saved().never).toEqual([])
  expect(screen.getByText(/Nothing yet/)).toBeTruthy()
})

it('has no lists for a free brain, which asks for everything', () => {
  render(<BotRulesSection bot={{ ...bot, agent: 'opencode' }} />)
  expect(screen.queryByRole('checkbox')).toBeNull()
})
