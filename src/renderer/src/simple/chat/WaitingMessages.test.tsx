// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { WaitingMessages } from './WaitingMessages'

afterEach(cleanup)

it('lets Chi give a waiting message to the bot now, or take it back', () => {
  const sendNow = vi.fn()
  const remove = vi.fn()
  render(
    <WaitingMessages
      waiting={[
        { id: 'a', text: 'Make it shorter', files: 0, held: false, busy: false },
        { id: 'b', text: 'Then stop', files: 0, held: true, busy: true }
      ]}
      botName="Maker"
      color="#ef4444"
      sendNow={sendNow}
      sendingStops={false}
      remove={remove}
    />
  )
  expect(screen.getByText('Waiting for Maker to finish')).toBeTruthy()
  expect(screen.getByText('Not given to Maker yet')).toBeTruthy()
  const [first, second] = screen.getAllByRole<HTMLButtonElement>('button', { name: 'Send now' })
  fireEvent.click(first!)
  expect(sendNow).toHaveBeenCalledWith('a')
  expect(second?.disabled).toBe(true)
  fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]!)
  expect(remove).toHaveBeenCalledWith('a')
})

it('sends nothing while nothing may be sent, and says when sending stops the work', () => {
  const show = (sendNow: (() => void) | null, held: boolean): void => {
    render(
      <WaitingMessages
        waiting={[{ id: 'a', text: 'x', files: 0, held, busy: false }]}
        botName="Maker"
        color="#ef4444"
        sendNow={sendNow}
        sendingStops
        remove={vi.fn()}
      />
    )
  }
  show(null, true)
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Send now' }).disabled).toBe(true)
  cleanup()
  show(vi.fn(), false)
  expect(screen.getByRole('button', { name: 'Stop and send' })).toBeTruthy()
})
