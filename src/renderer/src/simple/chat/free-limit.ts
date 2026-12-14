const LIMIT_WORDS = /\b429\b|rate.?limit|quota|resource_exhausted|too many requests|per.?day/i

/** A free brain out of today's requests (design §4): Orca's usage-limit signals, or the provider's
 *  own words when a free API refuses with a rate limit. `providerRetrying` is Orca retrying on its
 *  own, so even a "429" in its text is not a limit yet. */
export function freeLimitHit(s: {
  onFreeBrain: boolean
  failureKind: string | null
  failureText: string
  usageLimit: boolean
}): boolean {
  if (!s.onFreeBrain || s.failureKind === 'providerRetrying') {
    return false
  }
  return s.usageLimit || s.failureKind === 'usageLimitReached' || LIMIT_WORDS.test(s.failureText)
}
