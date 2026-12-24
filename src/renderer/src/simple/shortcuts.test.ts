// @vitest-environment happy-dom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { readShortcut, takenBySimpleWindow, useShortcuts } from './shortcuts'
import { updateSimplePrefs } from './simple-prefs-store'

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})

const press = (key: string, extra: object = {}) =>
  readShortcut({
    key,
    metaKey: true,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    ...extra
  })

it('reads the window’s shortcuts, and leaves every other key alone', () => {
  expect(press('k')).toEqual({ does: 'search' })
  expect(press('n')).toEqual({ does: 'new' })
  expect(press('f')).toEqual({ does: 'find' })
  expect(press('1')).toEqual({ does: 'open', index: 0 })
  expect(press('9')).toEqual({ does: 'open', index: 8 })
  for (const key of ['0', 'c', 'v', 'Enter', '10']) {
    expect(press(key), key).toBeNull()
  }
  expect(press('k', { metaKey: false })).toBeNull()
  expect(press('n', { shiftKey: true })).toBeNull()
  expect(press('1', { altKey: true })).toBeNull()
  expect(press('1', { ctrlKey: true })).toBeNull()
})

it('takes the commands Orca makes of these keys while the simple window is shown', () => {
  const run = vi.fn()
  renderHook(() => useShortcuts(run))
  updateSimplePrefs((p) => ({ ...p, advanced: false }))
  expect(takenBySimpleWindow({ does: 'open', index: 2 })).toBe(true)
  expect(run).toHaveBeenCalledExactlyOnceWith({ does: 'open', index: 2 })
  updateSimplePrefs((p) => ({ ...p, advanced: true }))
  expect(takenBySimpleWindow({ does: 'search' })).toBe(false)
  expect(run).toHaveBeenCalledTimes(1)
})

it('does nothing behind an open dialog', () => {
  const run = vi.fn()
  renderHook(() => useShortcuts(run))
  updateSimplePrefs((p) => ({ ...p, advanced: false }))
  document.body.innerHTML = '<div role="dialog"></div>'
  expect(takenBySimpleWindow({ does: 'new' })).toBe(true)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', metaKey: true }))
  expect(run).not.toHaveBeenCalled()
})

it('makes one bot for a held ⌘N, and another for a later press', () => {
  vi.useFakeTimers({ now: 10_000 })
  try {
    const run = vi.fn()
    renderHook(() => useShortcuts(run))
    updateSimplePrefs((p) => ({ ...p, advanced: false }))
    for (const wait of [0, 500, 30, 30, 1000, 30]) {
      vi.advanceTimersByTime(wait)
      takenBySimpleWindow({ does: 'new' })
    }
    expect(run).toHaveBeenCalledTimes(2)
  } finally {
    vi.useRealTimers()
  }
})
