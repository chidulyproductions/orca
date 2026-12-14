import { describe, expect, it } from 'vitest'
import { freeLimitHit } from './free-limit'

const base = { onFreeBrain: true, failureKind: null, failureText: '', usageLimit: false }

describe('freeLimitHit', () => {
  it('is never true off a free brain', () => {
    expect(freeLimitHit({ ...base, onFreeBrain: false, usageLimit: true })).toBe(false)
  })
  it('is true for Orca’s own usage-limit signals', () => {
    expect(freeLimitHit({ ...base, usageLimit: true })).toBe(true)
    expect(freeLimitHit({ ...base, failureKind: 'usageLimitReached' })).toBe(true)
  })
  it('is true when the provider’s words say rate limit or quota', () => {
    expect(
      freeLimitHit({
        ...base,
        failureKind: 'providerRejected',
        failureText: 'HTTP 429 Too Many Requests'
      })
    ).toBe(true)
    expect(
      freeLimitHit({
        ...base,
        failureKind: 'providerResponseFailed',
        failureText: 'Rate limit exceeded: free-models-per-day'
      })
    ).toBe(true)
    expect(
      freeLimitHit({
        ...base,
        failureKind: 'providerRejected',
        failureText: 'RESOURCE_EXHAUSTED quota'
      })
    ).toBe(true)
  })
  it('ignores a temporary provider retry, even when its text says 429', () => {
    expect(
      freeLimitHit({ ...base, failureKind: 'providerRetrying', failureText: 'retrying after 429' })
    ).toBe(false)
  })
  it('is false for other failures', () => {
    expect(freeLimitHit({ ...base, failureKind: 'notSignedIn', failureText: 'sign in' })).toBe(
      false
    )
  })
})
