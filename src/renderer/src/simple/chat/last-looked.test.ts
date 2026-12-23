// @vitest-environment happy-dom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLastLooked } from './last-looked'

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ now: 1000 })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
const look = (key: string) => renderHook(() => useLastLooked(key))

it('remembers when each chat was last open, by a switch or by quitting', () => {
  const first = look('a')
  expect(first.result.current).toBeNull()
  vi.setSystemTime(2000)
  first.unmount()
  vi.setSystemTime(3000)
  const second = look('a')
  expect(second.result.current).toBe(2000)
  expect(look('b').result.current).toBeNull()
  vi.setSystemTime(4000)
  window.dispatchEvent(new Event('pagehide'))
  // Still the same look: the line doesn't move while the chat is open.
  second.rerender()
  expect(second.result.current).toBe(2000)
  expect(look('a').result.current).toBe(4000)
})

it('starts over from damaged data', () => {
  localStorage.setItem('simple-shell:left-at:v1', '{"a":"x"')
  expect(look('a').result.current).toBeNull()
})
