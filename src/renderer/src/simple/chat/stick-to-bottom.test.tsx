// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newSince, newestOf, staysAtBottom, useStickToBottom, type Newest } from './stick-to-bottom'

// The sizes changed: what the browser tells the chat when its content or its box grows or shrinks.
let resized: (() => void)[] = []

beforeEach(() => {
  resized = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private readonly told: () => void
      constructor(told: () => void) {
        this.told = told
      }
      observe(): void {
        resized.push(this.told)
      }
      unobserve(): void {}
      disconnect(): void {
        resized = resized.filter((each) => each !== this.told)
      }
    }
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('whether the chat keeps following the newest message', () => {
  it('follows at the very end, however it got there', () => {
    expect(staysAtBottom(true, { gap: 0, rose: false })).toBe(true)
    expect(staysAtBottom(false, { gap: 0, rose: false })).toBe(true)
    // The chat got shorter and the browser pulled the view up to the new end.
    expect(staysAtBottom(true, { gap: 0, rose: true })).toBe(true)
    expect(staysAtBottom(false, { gap: 1, rose: true })).toBe(true)
  })

  it('stops following on any move up, however small', () => {
    // Small moves count: while a message is being written, a slow scroll up must still get away.
    expect(staysAtBottom(true, { gap: 2, rose: true })).toBe(false)
    expect(staysAtBottom(true, { gap: 25, rose: true })).toBe(false)
    expect(staysAtBottom(true, { gap: 900, rose: true })).toBe(false)
  })

  it('keeps following when the chat only grew under it', () => {
    expect(staysAtBottom(true, { gap: 900, rose: false })).toBe(true)
  })

  it('follows again only once the reader comes back down near the end', () => {
    expect(staysAtBottom(false, { gap: 300, rose: false })).toBe(false)
    expect(staysAtBottom(false, { gap: 49, rose: false })).toBe(false)
    expect(staysAtBottom(false, { gap: 48, rose: false })).toBe(true)
    // Near the end but still moving up is still reading back.
    expect(staysAtBottom(false, { gap: 30, rose: true })).toBe(false)
  })
})

describe('what counts as something new at the end of a chat', () => {
  const said = (id: string, text: string) => ({ kind: 'from-bot', id, text }) as const
  const at = (items: Parameters<typeof newestOf>[0]['items'], routines: string[] = []): Newest =>
    newestOf({ items, routines })
  const before = at([said('a', 'Hi')])

  it('is a new message, more of the same message, a longer notes line, a routine card, a stuck line', () => {
    for (const after of [
      at([said('a', 'Hi'), said('b', 'More')]),
      at([said('a', 'Hi there')]),
      at([said('a', 'Hi')], ['r-1']),
      at([said('a', 'Hi'), { kind: 'stuck' }]),
      at([])
    ]) {
      expect(newSince(before, after)).toBe(true)
    }
    expect(
      newSince(
        at([{ kind: 'notes', id: 'n', lines: ['one'] }]),
        at([{ kind: 'notes', id: 'n', lines: ['one', 'two'] }])
      )
    ).toBe(true)
  })

  it('is not the "working" line coming and going, or the same chat drawn again', () => {
    expect(newSince(before, at([said('a', 'Hi')]))).toBe(false)
    expect(newSince(before, at([said('a', 'Hi'), { kind: 'working' }]))).toBe(false)
    expect(newSince(before, at([said('a', 'Hi'), { kind: 'waiting-for-ok' }]))).toBe(false)
  })

  it('is not a routine card going away', () => {
    expect(newSince(at([said('a', 'Hi')], ['r-1', 'r-2']), at([said('a', 'Hi')], ['r-2']))).toBe(
      false
    )
    expect(newSince(at([said('a', 'Hi')], ['r-1']), at([said('a', 'Hi')], ['r-2']))).toBe(true)
  })
})

function Box({ newest }: { newest: Newest }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const column = useRef<HTMLDivElement>(null)
  const stick = useStickToBottom(box, column, newest)
  return (
    <div data-testid="box" ref={box} onScroll={stick.onScroll}>
      <div ref={column} />
      <span data-testid="following">{String(stick.following)}</span>
      <button type="button" onClick={stick.leave}>
        leave
      </button>
      {stick.arrived && (
        <button type="button" onClick={stick.follow}>
          jump
        </button>
      )}
    </div>
  )
}

const A: Newest = { last: 'a', routines: [] }
const B: Newest = { last: 'b', routines: [] }
const C: Newest = { last: 'c', routines: [] }

// The box as the browser would report it. The window's own scroll writes `top`.
const size = { top: 0, height: 2000, view: 500 }

function open(newest: Newest = A): ReturnType<typeof render> {
  Object.assign(size, { top: 0, height: 2000, view: 500 })
  const view = render(<Box newest={newest} />)
  const box = screen.getByTestId('box')
  Object.defineProperty(box, 'scrollHeight', { get: () => size.height, configurable: true })
  Object.defineProperty(box, 'clientHeight', { get: () => size.view, configurable: true })
  Object.defineProperty(box, 'scrollTop', {
    get: () => size.top,
    set: (top: number) => {
      size.top = Math.min(top, size.height - size.view)
    },
    configurable: true
  })
  // The browser reports sizes once when the watch starts.
  resize()
  return view
}

/** The reader, or the browser, moved the view. */
function scrollTo(top: number): void {
  size.top = top
  fireEvent.scroll(screen.getByTestId('box'))
}

/** The content or the box changed size; the browser then clamps the view if it was past the end. */
function resize(change: Partial<typeof size> = {}): void {
  Object.assign(size, change)
  const clamped = size.top > size.height - size.view
  act(() => {
    for (const told of resized) {
      told()
    }
  })
  if (clamped) {
    scrollTo(size.height - size.view)
  }
}

const following = (): string | null => screen.getByTestId('following').textContent
const atEnd = (): boolean => size.top === size.height - size.view

describe('the chat’s place while messages arrive', () => {
  it('opens at the end and follows, with nothing to jump to', () => {
    open()
    expect(atEnd()).toBe(true)
    expect(following()).toBe('true')
    expect(screen.queryByText('jump')).toBeNull()
  })

  it('goes down with the chat as it grows, while the reader is at the end', () => {
    open()
    resize({ height: 2800 })
    expect(atEnd()).toBe(true)
    fireEvent.scroll(screen.getByTestId('box'))
    expect(following()).toBe('true')
  })

  it('stays at a place the window took the reader to, even if no scroll was reported yet', () => {
    open()
    fireEvent.click(screen.getByText('leave'))
    size.top = 300
    resize({ height: 2800 })
    expect(size.top).toBe(300)
    expect(following()).toBe('false')
  })

  it('does not read a scroll report from the same place as a move up', () => {
    open()
    // The chat grew, and a scroll report arrives before the view has moved.
    size.height = 2800
    scrollTo(1500)
    expect(following()).toBe('true')
  })

  it('stays where the reader scrolled to while the chat grows, and offers the jump for what is new', () => {
    const view = open()
    scrollTo(700)
    expect(following()).toBe('false')
    expect(screen.queryByText('jump')).toBeNull()
    // The same content drawn again is not news.
    view.rerender(<Box newest={A} />)
    expect(screen.queryByText('jump')).toBeNull()
    view.rerender(<Box newest={B} />)
    resize({ height: 2800 })
    expect(size.top).toBe(700)
    expect(following()).toBe('false')
    expect(screen.getByText('jump')).toBeTruthy()
  })

  it('lets a slow scroll up get away while a message is being written', () => {
    const view = open()
    // A few pixels at a time, with more text arriving between each move.
    for (let step = 1; step <= 5; step += 1) {
      scrollTo(size.top - 5)
      view.rerender(<Box newest={{ last: `a${step}`, routines: [] }} />)
      resize({ height: size.height + 20 })
    }
    expect(following()).toBe('false')
    expect(size.top).toBe(1475)
  })

  it('remembers what was newest when the reader left, through more scrolling', () => {
    const view = open()
    scrollTo(700)
    view.rerender(<Box newest={B} />)
    resize({ height: 2400 })
    scrollTo(600)
    scrollTo(900)
    expect(screen.getByText('jump')).toBeTruthy()
  })

  it('follows again after the jump, and after scrolling back down near the end', () => {
    const view = open()
    scrollTo(700)
    view.rerender(<Box newest={B} />)
    fireEvent.click(screen.getByText('jump'))
    expect(following()).toBe('true')
    expect(atEnd()).toBe(true)
    expect(screen.queryByText('jump')).toBeNull()

    scrollTo(700)
    view.rerender(<Box newest={C} />)
    expect(screen.getByText('jump')).toBeTruthy()
    scrollTo(1460)
    expect(following()).toBe('true')
    expect(screen.queryByText('jump')).toBeNull()
    // And the next thing to arrive is followed.
    resize({ height: 2600 })
    expect(atEnd()).toBe(true)
  })

  it('follows again when the chat gets shorter and the end comes into view by itself', () => {
    open()
    scrollTo(1300)
    expect(following()).toBe('false')
    // A card 180 pixels tall went away: no scroll happened, but the end is now 20 pixels off.
    resize({ height: 1820 })
    expect(following()).toBe('true')
    expect(atEnd()).toBe(true)
  })

  it('does not take the chat growing a little as the reader coming back', () => {
    open()
    scrollTo(1480)
    expect(following()).toBe('false')
    // Still within reach of the end after it grew, but the reader has not moved.
    resize({ height: 2020 })
    expect(following()).toBe('false')
    expect(size.top).toBe(1480)
  })

  it('stays at the end when the chat gets shorter under a reader who is there', () => {
    open()
    resize({ height: 1700 })
    expect(atEnd()).toBe(true)
    expect(following()).toBe('true')
  })

  it('keeps the end in view when the box itself changes height', () => {
    open()
    resize({ view: 400 })
    expect(atEnd()).toBe(true)
    expect(following()).toBe('true')
  })
})
