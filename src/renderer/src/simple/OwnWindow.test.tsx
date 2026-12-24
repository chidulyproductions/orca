// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OwnWindow } from './OwnWindow'
import { closeOwnWindow, openOwnWindow, useOwnWindows } from './own-windows'

vi.mock('./orca', async () => {
  const { createContext } = await import('react')
  return {
    PortalContainerContext: createContext(null),
    TooltipProvider: ({ children }: { children: React.ReactNode }) => children
  }
})

const close = vi.fn()
const focus = vi.fn()
const openWindow = vi.fn()
let other: EventTarget & { document: Document }

beforeEach(() => {
  other = Object.assign(new EventTarget(), {
    document: document.implementation.createHTMLDocument(),
    closed: false,
    close,
    focus
  })
  openWindow.mockImplementation(() => other)
  vi.stubGlobal('open', openWindow)
})
afterEach(() => {
  act(() => closeOwnWindow('b1'))
  cleanup()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

function Shell({ press }: { press: () => void }): React.JSX.Element {
  const into = useOwnWindows().get('b1')
  return into ? (
    <OwnWindow into={into} title="Gig Bot">
      <button onClick={press}>Hello</button>
    </OwnWindow>
  ) : (
    <p>here</p>
  )
}

it('draws the chat in the other window, still working from this one', () => {
  const press = vi.fn()
  render(<Shell press={press} />)
  act(() => void openOwnWindow('b1'))
  expect(openWindow).toHaveBeenCalledWith('about:blank', 'simple-chat:b1')
  expect(screen.queryByText('Hello')).toBeNull()
  expect(other.document.title).toBe('Gig Bot')
  act(() => other.document.querySelector('button')?.click())
  expect(press).toHaveBeenCalledTimes(1)
})

it('brings the window to the front instead of opening a second one', () => {
  render(<Shell press={vi.fn()} />)
  act(() => void openOwnWindow('b1'))
  act(() => void openOwnWindow('b1'))
  expect(openWindow).toHaveBeenCalledTimes(1)
  expect(focus).toHaveBeenCalledTimes(1)
})

it('takes the chat back when the window is closed', () => {
  render(<Shell press={vi.fn()} />)
  act(() => void openOwnWindow('b1'))
  act(() => void other.dispatchEvent(new Event('pagehide')))
  expect(screen.getByText('here')).toBeTruthy()
})

it('says so when no window opened', () => {
  openWindow.mockImplementation(() => null)
  expect(openOwnWindow('b1')).toBe(false)
})
