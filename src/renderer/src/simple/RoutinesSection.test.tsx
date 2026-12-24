// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Automation, Bot } from './orca'
import { RoutinesSection } from './RoutinesSection'

const world = vi.hoisted(() => {
  const list: { now: object[] | null } = { now: null }
  return { list, update: vi.fn(), remove: vi.fn(), run: vi.fn(), confirm: vi.fn() }
})
vi.mock('./orca', async (original) => ({
  ...(await original<object>()),
  updateAutomationForTarget: world.update,
  deleteAutomationForTarget: world.remove,
  runAutomationNowForTarget: world.run,
  useConfirmationDialog: () => world.confirm
}))
vi.mock('./use-bot-routines', () => ({ useBotRoutines: () => world.list.now }))

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the section reads only these fields.
const bot = { hostId: 'local', id: 'b', name: 'Maker', agent: 'claude' } as Bot
// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; the section reads only these fields.
const backup = {
  id: 'r1',
  name: 'Backup',
  prompt: 'Remind Chi to back up.',
  rrule: 'FREQ=WEEKLY;BYDAY=MO;BYHOUR=9;BYMINUTE=0',
  enabled: true,
  dtstart: 1,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  nextRunAt: new Date(2026, 11, 28, 9).getTime()
} as Automation

beforeEach(() => {
  world.list.now = [backup]
  world.update.mockImplementation(async (routine: object, updates: object) => ({
    ...routine,
    ...updates
  }))
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})
const open = (): void => {
  render(<RoutinesSection bot={bot} />)
  fireEvent.click(screen.getByRole('button', { name: /^Backup/ }))
}

it('turns a routine off, and shows it at once', async () => {
  render(<RoutinesSection bot={bot} />)
  const toggle = screen.getByRole<HTMLInputElement>('switch', { name: 'Backup on' })
  fireEvent.click(toggle)
  expect(world.update).toHaveBeenCalledWith(backup, { enabled: false }, { kind: 'local' })
  await waitFor(() => expect(toggle.checked).toBe(false))
  expect(screen.getByText(/^Off · /)).toBeTruthy()
})

it('saves changed instructions only, and never empty ones', async () => {
  open()
  const box = screen.getByRole('textbox')
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  fireEvent.change(box, { target: { value: '  ' } })
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  fireEvent.change(box, { target: { value: 'Remind Chi twice.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(world.update).toHaveBeenCalledWith(
    backup,
    { prompt: 'Remind Chi twice.' },
    { kind: 'local' }
  )
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).toBeNull())
})

it('keeps unsaved words when the routine is switched off', async () => {
  open()
  const box = screen.getByRole<HTMLTextAreaElement>('textbox')
  fireEvent.change(box, { target: { value: 'Remind Chi twice.' } })
  const toggle = screen.getByRole<HTMLInputElement>('switch')
  fireEvent.click(toggle)
  await waitFor(() => expect(toggle.checked).toBe(false))
  expect(box.value).toBe('Remind Chi twice.')
})

it('changes when it runs, and shows the new time at once', async () => {
  open()
  expect(screen.queryByRole('button', { name: 'Save time' })).toBeNull()
  fireEvent.change(screen.getByLabelText('Which day Backup runs'), { target: { value: '5' } })
  fireEvent.change(screen.getByLabelText('What time Backup runs'), { target: { value: '18:30' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save time' }))
  expect(world.update).toHaveBeenCalledWith(
    backup,
    { rrule: 'FREQ=WEEKLY;BYDAY=FR;BYHOUR=18;BYMINUTE=30', dtstart: expect.any(Number) },
    { kind: 'local' }
  )
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Save time' })).toBeNull())
  expect(screen.getByText(/^Fridays at/)).toBeTruthy()
})

it('never saves a reminder for a time gone by', () => {
  world.list.now = [{ ...backup, once: { by: new Date(2099, 0, 1).getTime() } }]
  open()
  const box = screen.getByLabelText('When Backup comes')
  fireEvent.change(box, { target: { value: '2020-01-01T09:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save time' }))
  expect(world.update).not.toHaveBeenCalled()
})

it('runs it now, once per press', async () => {
  world.run.mockResolvedValue({})
  open()
  fireEvent.click(screen.getByRole('button', { name: 'Run now' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Started' })).toBeTruthy())
  expect(world.run).toHaveBeenCalledTimes(1)
})

it('deletes only after a yes', async () => {
  world.confirm.mockResolvedValueOnce(false)
  open()
  fireEvent.click(screen.getByRole('button', { name: 'Delete…' }))
  await waitFor(() =>
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Delete…' }).disabled).toBe(false)
  )
  expect(world.remove).not.toHaveBeenCalled()
  world.confirm.mockResolvedValueOnce(true)
  fireEvent.click(screen.getByRole('button', { name: 'Delete…' }))
  await waitFor(() => expect(screen.getByText(/None yet/)).toBeTruthy())
  expect(world.remove).toHaveBeenCalledTimes(1)
})
