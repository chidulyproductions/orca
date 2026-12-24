// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SettingsDialog } from './SettingsDialog'
import { readSimplePrefs, updateSimplePrefs } from './simple-prefs-store'
import { DEFAULT_PREFS } from './simple-prefs'

const notifications = {
  enabled: true,
  agentTaskComplete: true,
  agentNeedsInput: true,
  customSoundId: 'sonar'
}
const updateSettings = vi.hoisted(() => vi.fn(async () => undefined))
const settings = vi.hoisted((): { now: object | null } => ({ now: null }))
vi.mock('./orca', async (original) => ({
  ...(await original<object>()),
  useAppStore: (pick: (state: object) => unknown) =>
    pick({ settings: settings.now, updateSettings })
}))
vi.mock('./PlanUsage', () => ({ PlanUsageDetails: () => null }))

beforeEach(() => {
  settings.now = { theme: 'system', notifications }
  updateSimplePrefs(() => DEFAULT_PREFS)
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it('changes one notification and leaves the rest of Orca’s own as they were', () => {
  render(<SettingsDialog open onOpenChange={vi.fn()} onImport={vi.fn()} />)
  fireEvent.click(screen.getByLabelText('When a bot finishes'))
  expect(updateSettings).toHaveBeenCalledWith({
    notifications: { ...notifications, agentTaskComplete: false }
  })
})

it('turns notifications back on when they were all off', () => {
  settings.now = { theme: 'system', notifications: { ...notifications, enabled: false } }
  render(<SettingsDialog open onOpenChange={vi.fn()} onImport={vi.fn()} />)
  const finishes = screen.getByLabelText<HTMLInputElement>('When a bot finishes')
  expect(finishes.checked).toBe(false)
  fireEvent.click(finishes)
  // Only the one he ticked: the other was off too, as he saw it.
  expect(updateSettings).toHaveBeenCalledWith({
    notifications: {
      ...notifications,
      enabled: true,
      agentTaskComplete: true,
      agentNeedsInput: false
    }
  })
})

it('holds two quick changes, though the first isn’t saved yet', () => {
  render(<SettingsDialog open onOpenChange={vi.fn()} onImport={vi.fn()} />)
  fireEvent.click(screen.getByLabelText('When a bot finishes'))
  fireEvent.click(screen.getByLabelText('When a bot needs you'))
  expect(updateSettings).toHaveBeenLastCalledWith({
    notifications: { ...notifications, agentTaskComplete: false, agentNeedsInput: false }
  })
})

it('saves the look, the name as it is typed, and the narrow list', () => {
  render(<SettingsDialog open onOpenChange={vi.fn()} onImport={vi.fn()} />)
  fireEvent.click(screen.getByLabelText('Dark'))
  expect(updateSettings).toHaveBeenCalledWith({ theme: 'dark' })
  const name = screen.getByLabelText('Your name')
  fireEvent.change(name, { target: { value: ' Chi ' } })
  fireEvent.click(screen.getByLabelText('Show only faces in the list'))
  expect(readSimplePrefs()).toMatchObject({ profileName: 'Chi', narrow: true })
})
