import { describe, expect, it } from 'vitest'
import { freeBrainStop, refusedSend } from './free-limit'

const stopFrom = (
  s: Partial<{
    onFreeBrain: boolean
    failureKind: string
    failureText: string
    usageLimit: boolean
  }>
) =>
  freeBrainStop({
    onFreeBrain: s.onFreeBrain ?? true,
    failures: [s.failureKind ? { kind: s.failureKind, text: s.failureText ?? '' } : null],
    usageLimit: s.usageLimit ?? false
  })

describe('freeBrainStop', () => {
  it('is never true off a free brain', () => {
    expect(stopFrom({ onFreeBrain: false, usageLimit: true })).toBeNull()
  })
  it('is true for Orca’s own usage-limit signals', () => {
    expect(stopFrom({ usageLimit: true })).toBe('limit')
    expect(stopFrom({ failureKind: 'usageLimitReached' })).toBe('limit')
  })
  it('is true when the provider’s words say rate limit or quota', () => {
    expect(
      stopFrom({
        failureKind: 'providerRejected',
        failureText: 'HTTP 429 Too Many Requests'
      })
    ).toBe('limit')
    expect(
      stopFrom({
        failureKind: 'providerResponseFailed',
        failureText: 'Rate limit exceeded: free-models-per-day'
      })
    ).toBe('limit')
    expect(
      stopFrom({
        failureKind: 'providerRejected',
        failureText: 'RESOURCE_EXHAUSTED quota'
      })
    ).toBe('limit')
  })
  it('ignores a temporary provider retry, even when its text says 429', () => {
    expect(
      stopFrom({ failureKind: 'providerRetrying', failureText: 'retrying after 429' })
    ).toBeNull()
  })
  it('is false for other failures', () => {
    expect(stopFrom({ failureKind: 'notSignedIn', failureText: 'sign in' })).toBeNull()
  })
  it('says a model was taken away, by Orca’s signal or the provider’s words', () => {
    expect(stopFrom({ failureKind: 'modelUnavailable' })).toBe('gone')
    for (const failureText of [
      'Invalid params: model not found: opencode/deepseek-v4.1-flash-free',
      'models/gemini-3.5-flash-lite is not found for API version v1beta',
      'This model models/gemini-3.5-flash-lite is no longer available.',
      'The model `x` has been decommissioned',
      'Model gemini-3.5-flash-lite is not supported'
    ]) {
      expect(stopFrom({ failureKind: 'providerRejected', failureText })).toBe('gone')
    }
  })
  it('does not take a busy model or a missing file for a model taken away', () => {
    for (const failureText of [
      'The model is overloaded. Please try again later.',
      'The model is temporarily unavailable',
      'File not found: notes.md',
      'The model called a tool that was not found'
    ]) {
      expect(stopFrom({ failureKind: 'providerRejected', failureText })).toBeNull()
    }
    expect(stopFrom({ onFreeBrain: false, failureKind: 'modelUnavailable' })).toBeNull()
  })
})

describe('refusedSend', () => {
  const refused = {
    dispatchState: 'rejected',
    submittedAt: 2,
    rejection: {
      kind: 'providerRejected',
      detail: { text: 'model not found: x', audience: 'person' }
    }
  }
  it('reads why the newest message was refused', () => {
    expect(refusedSend([{ dispatchState: 'accepted', submittedAt: 1 }, refused])).toEqual({
      kind: 'providerRejected',
      text: 'model not found: x'
    })
  })
  it('is null once a later message got through, and for a refusal with no reason', () => {
    expect(refusedSend([refused, { dispatchState: 'accepted', submittedAt: 3 }])).toBeNull()
    expect(refusedSend([{ dispatchState: 'rejected', submittedAt: 1 }])).toBeNull()
    expect(refusedSend([])).toBeNull()
  })
})
