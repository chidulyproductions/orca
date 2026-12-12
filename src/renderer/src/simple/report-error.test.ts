import { beforeEach, describe, expect, it, vi } from 'vitest'

const toastError = vi.fn()
vi.mock('sonner', () => ({ toast: { error: (msg: string) => toastError(msg) } }))

const { reportSimpleError } = await import('./report-error')

describe('reportSimpleError', () => {
  beforeEach(() => {
    toastError.mockReset()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('tells Chi in plain words and logs the details', () => {
    const boom = new Error('host offline')
    reportSimpleError('change the colour')(boom)
    expect(toastError).toHaveBeenCalledWith("Couldn't change the colour. Try again.")
    expect(console.error).toHaveBeenCalledWith('[simple] change the colour failed', boom)
  })
})
