// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { BotImportPlan } from '../orca'
import { ImportPlanCard } from './ImportPlanCard'

const offer = vi.hoisted(() => {
  const answer: { dismissed: boolean; sent: readonly string[] | null } = {
    dismissed: false,
    sent: null
  }
  return Object.assign(answer, { dismiss: vi.fn(), send: vi.fn() })
})
vi.mock('../orca', async (original) => ({
  ...(await original<object>()),
  useNativeChatOffer: () => offer
}))

const plan: BotImportPlan = {
  botId: 'b1',
  app: 'Grok Bot',
  name: 'Sunny',
  items: [
    { group: 'comes', what: 'Who Sunny is', to: 'Soul', why: 'In its own words' },
    { group: 'changed', what: 'Friday routine', why: 'Comes over switched off' },
    { group: 'stays', what: 'Weather connector', why: 'Not available here' }
  ]
}
let cards = 0
const show = (caughtUp = true, cardId = `m${++cards}`, shown = plan, replaced = false): void => {
  render(<ImportPlanCard plan={shown} cardId={cardId} caughtUp={caughtUp} replaced={replaced} />)
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  offer.dismissed = false
  offer.sent = null
})

it('shows what comes over, with a tick each, and what stays', () => {
  show()
  expect(screen.getByText('Bring Sunny over from Grok Bot?')).toBeTruthy()
  expect(screen.getAllByRole<HTMLInputElement>('checkbox').map((box) => box.checked)).toEqual([
    true,
    true
  ])
  expect(screen.getByText('Stays in Grok Bot')).toBeTruthy()
  expect(screen.getByText('Weather connector')).toBeTruthy()
})

it('sends Chi’s choice, naming what was left out', () => {
  show()
  fireEvent.click(screen.getByRole('checkbox', { name: /Friday routine/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Bring 1 over' }))
  expect(offer.send).toHaveBeenCalledWith('Import it, but leave out: Friday routine.', ['0'])
})

it('sends everything when nothing is unticked, and can’t send nothing', () => {
  show()
  fireEvent.click(screen.getByRole('button', { name: 'Bring 2 over' }))
  expect(offer.send).toHaveBeenCalledWith('Import all of it.', ['0', '1'])
  for (const box of screen.getAllByRole('checkbox')) {
    fireEvent.click(box)
  }
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Bring 0 over' }).disabled).toBe(
    true
  )
})

it('says no through Orca', () => {
  show()
  fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
  expect(offer.dismiss).toHaveBeenCalledTimes(1)
})

it('is a record once answered: what was chosen, and nothing left to press', () => {
  offer.sent = ['0']
  show()
  expect(screen.queryAllByRole('button')).toEqual([])
  const boxes = screen.getAllByRole<HTMLInputElement>('checkbox')
  expect(boxes.map((box) => [box.checked, box.disabled])).toEqual([
    [true, true],
    [false, true]
  ])
  expect(screen.getByText('You asked to bring 1 over.')).toBeTruthy()
})

it('can still be answered after Not now', () => {
  offer.dismissed = true
  show()
  expect(screen.queryByRole('button', { name: 'Not now' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Bring 2 over' }))
  expect(offer.send).toHaveBeenCalledTimes(1)
})

it('can’t be answered while the chat is out of touch with the bot', () => {
  show(false)
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Bring 2 over' }).disabled).toBe(
    true
  )
})

it('keeps what Chi unticked while he looks at another chat', () => {
  show(true, 'kept')
  fireEvent.click(screen.getByRole('checkbox', { name: /Friday routine/ }))
  cleanup()
  show(true, 'kept')
  fireEvent.click(screen.getByRole('button', { name: 'Bring 1 over' }))
  expect(offer.send).toHaveBeenCalledWith('Import it, but leave out: Friday routine.', ['0'])
})

it('says where each thing goes, and tells two of the same name apart', () => {
  const twins = [
    { group: 'comes' as const, what: 'Schedules', to: 'Routines', why: 'Mondays' },
    { group: 'comes' as const, what: 'Schedules', why: 'Fridays' }
  ]
  show(true, 'twins', { ...plan, items: twins })
  expect(screen.getByText('→ Routines')).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox', { name: /Fridays/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Bring 1 over' }))
  expect(offer.send).toHaveBeenCalledWith(
    'Import it, but leave out: Schedules (number 2: Fridays).',
    ['0']
  )
})

it('can’t be answered once the bot has shown a newer plan', () => {
  show(true, 'old', plan, true)
  expect(screen.queryAllByRole('button')).toEqual([])
  expect(screen.getByText('There is a newer plan below.')).toBeTruthy()
})
