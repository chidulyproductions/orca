// @vitest-environment happy-dom
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { useCallback, useRef, useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useFindRequest, type FindRequest } from './find-in-chat'
import type { SimpleChatItem } from './simplify-chat'

const bar = { open: vi.fn(), setQuery: vi.fn() }

beforeEach(() => {
  vi.clearAllMocks()
  page.box = null
})
afterEach(cleanup)

const page: { box: HTMLElement | null } = { box: null }

type Chat = { request: FindRequest | null; items?: SimpleChatItem[]; settled?: boolean }
const said = (text: string): SimpleChatItem => ({ kind: 'from-bot', id: text, text })

/** The window keeps a request until it is answered. */
const show = (first: Chat) =>
  renderHook(
    ({ request, items = [], settled = false }: Chat) => {
      const boxRef = useRef(page.box)
      const [open, setOpen] = useState(request)
      const [last, setLast] = useState(request)
      if (request !== last) {
        setLast(request)
        setOpen(request)
      }
      const onAnswered = useCallback((): void => setOpen(null), [])
      useFindRequest(bar, { boxRef, request: open, onAnswered, items, settled })
    },
    { initialProps: first }
  )

it('opens an empty bar at once for the shortcut', () => {
  const { rerender } = show({ request: null })
  expect(bar.open).not.toHaveBeenCalled()
  rerender({ request: { query: null } })
  expect(bar.open).toHaveBeenCalledTimes(1)
  expect(bar.setQuery).not.toHaveBeenCalled()
})

it('waits for the words to be on the page, and gives them to a bar that is already open', async () => {
  const request = { query: 'Rosa' }
  const { rerender } = show({ request, items: [said('Hello')] })
  expect(bar.open).not.toHaveBeenCalled()
  rerender({ request, items: [said('Call ROSA'), said('Hello')] })
  expect(bar.open).toHaveBeenCalledTimes(1)
  expect(bar.setQuery.mock.calls).toEqual([['']])
  await waitFor(() => expect(bar.setQuery).toHaveBeenLastCalledWith('Rosa'))
  // Once per ask: closing the bar must not bring it back.
  rerender({ request, items: [said('Call ROSA')] })
  expect(bar.open).toHaveBeenCalledTimes(1)
})

it('opens on nothing found once no more is coming, whether all of it came or not', () => {
  show({ request: { query: 'Rosa' }, items: [said('Hello')], settled: true })
  expect(bar.open).toHaveBeenCalledTimes(1)
})

it('waits until the words are drawn, not only there', async () => {
  page.box = document.createElement('div')
  show({ request: { query: 'Rosa' }, items: [said('Call Rosa')] })
  await new Promise((resolve) => requestAnimationFrame(resolve))
  expect(bar.open).not.toHaveBeenCalled()
  page.box.textContent = 'Call Rosa'
  await waitFor(() => expect(bar.open).toHaveBeenCalledTimes(1))
})
