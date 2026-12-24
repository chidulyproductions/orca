// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useToday } from './last-looked'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('moves on to the next day by itself', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 23, 23, 58) })
  const { result } = renderHook(useToday)
  expect(result.current).toBe(new Date(2026, 11, 23).getTime())
  for (let minute = 0; minute < 3; minute++) {
    act(() => void vi.advanceTimersByTime(60_000))
  }
  expect(result.current).toBe(new Date(2026, 11, 24).getTime())
})
