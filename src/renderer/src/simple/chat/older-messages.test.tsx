// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { useOlderMessages, type Paging } from './older-messages'

afterEach(cleanup)

type Answer = Awaited<ReturnType<Paging['loadOlder']>>

/** A box 500 high; `tall` is how high its content is. */
function Chat({
  paging,
  first,
  all = false,
  tall = 5000
}: {
  paging: Paging
  first: string
  all?: boolean
  tall?: number
}): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const size = (el: HTMLDivElement | null): void => {
    box.current = el
    if (el) {
      Object.defineProperty(el, 'clientHeight', { value: 500, configurable: true })
      Object.defineProperty(el, 'scrollHeight', { value: tall, configurable: true })
    }
  }
  const older = useOlderMessages(box, paging, first, all)
  return (
    <>
      <div ref={size} onScroll={older.onScroll} data-testid="box" />
      <span data-testid="state">{older.searchingBack ? 'looking' : 'done'}</span>
    </>
  )
}

function paging(answer: Answer, more: Partial<Paging> = {}): Paging {
  return {
    hasOlder: true,
    loadingOlder: false,
    olderHistoryGeneration: 0,
    loadOlder: vi.fn(async () => answer),
    retainHistory: vi.fn(() => vi.fn()),
    trimHistory: vi.fn(),
    ...more
  }
}

const box = (): HTMLElement => screen.getByTestId('box')
const scrollTo = async (top: number): Promise<void> => {
  box().scrollTop = top
  await act(async () => {
    fireEvent.scroll(box())
  })
}

it('brings in older messages only when the reader comes near the top', async () => {
  const p = paging('applied')
  render(<Chat paging={p} first="m9" />)
  await scrollTo(4500)
  vi.mocked(p.loadOlder).mockClear()
  await scrollTo(3000)
  expect(p.loadOlder).not.toHaveBeenCalled()
  await scrollTo(200)
  expect(p.loadOlder).toHaveBeenCalledTimes(1)
})

it('keeps what the reader was looking at in its place when older ones land above it', async () => {
  const p = paging('applied')
  const { rerender } = render(<Chat paging={p} first="m9" />)
  await scrollTo(200)
  rerender(<Chat paging={p} first="m1" tall={9000} />)
  // 4800 from the end before, and still.
  expect(box().scrollTop).toBe(4200)
})

it('keeps the reader’s place when the bot writes while older ones are on their way', async () => {
  const p = paging('applied')
  const { rerender } = render(<Chat paging={p} first="m9" />)
  await scrollTo(200)
  // 300 more at the end, then 4000 above.
  rerender(<Chat paging={{ ...p, loadingOlder: true }} first="m9" tall={5300} />)
  rerender(<Chat paging={p} first="m1" tall={9300} />)
  expect(box().scrollTop).toBe(4200)
})

it('does not ask again and again after a failure, until the reader scrolls', async () => {
  const p = paging('failed')
  const { rerender } = render(<Chat paging={p} first="m9" />)
  await scrollTo(100)
  vi.mocked(p.loadOlder).mockClear()
  rerender(<Chat paging={{ ...p, loadingOlder: true }} first="m9" />)
  await act(async () => rerender(<Chat paging={{ ...p, loadingOlder: false }} first="m9" />))
  expect(p.loadOlder).not.toHaveBeenCalled()
  await scrollTo(90)
  expect(p.loadOlder).toHaveBeenCalledTimes(1)
})

it('is not held back in a search by a try that came to nothing before it', async () => {
  const p = paging('superseded')
  const { rerender } = render(<Chat paging={p} first="m9" tall={600} />)
  await act(async () => undefined)
  expect(p.loadOlder).toHaveBeenCalledTimes(1)
  await act(async () => rerender(<Chat paging={p} first="m9" tall={600} all />))
  expect(p.loadOlder).toHaveBeenCalledTimes(2)
  // Orca started its paging over: worth another try.
  await act(async () =>
    rerender(<Chat paging={{ ...p, olderHistoryGeneration: 1 }} first="m9" tall={600} all />)
  )
  expect(p.loadOlder).toHaveBeenCalledTimes(3)
})

it('asks again when Orca started its paging over while a try was on its way', async () => {
  let settle: (answer: Answer) => void = () => undefined
  const loadOlder = vi.fn(() => new Promise<Answer>((resolve) => (settle = resolve)))
  const p = paging('applied', { loadOlder })
  const { rerender } = render(<Chat paging={p} first="m9" all />)
  expect(loadOlder).toHaveBeenCalledTimes(1)
  rerender(<Chat paging={{ ...p, olderHistoryGeneration: 1 }} first="m9" all />)
  await act(async () => settle('superseded'))
  expect(loadOlder).toHaveBeenCalledTimes(2)
})

it('does not take a chat that is only just opening for one read back to its top', () => {
  const p = paging('applied')
  render(<Chat paging={p} first="m9" />)
  expect(p.loadOlder).not.toHaveBeenCalled()
})

it('brings in the whole chat while something is being looked for', async () => {
  const p = paging('applied')
  const { rerender } = render(<Chat paging={p} first="m9" all />)
  await scrollTo(4000)
  for (const first of ['m8', 'm7', 'm6']) {
    vi.mocked(p.loadOlder).mockClear()
    await act(async () => rerender(<Chat paging={p} first={first} all />))
    expect(p.loadOlder).toHaveBeenCalledTimes(1)
  }
  expect(screen.getByTestId('state').textContent).toBe('looking')
  await act(async () => rerender(<Chat paging={{ ...p, hasOlder: false }} first="m1" all />))
  expect(screen.getByTestId('state').textContent).toBe('done')
})

it('lets Orca drop the older part again once the chat is left', () => {
  const release = vi.fn()
  const p = paging('applied', { retainHistory: vi.fn(() => release) })
  const { unmount } = render(<Chat paging={p} first="m9" />)
  expect(p.retainHistory).toHaveBeenCalledTimes(1)
  unmount()
  expect(release).toHaveBeenCalledTimes(1)
  expect(p.trimHistory).toHaveBeenCalledTimes(1)
})
