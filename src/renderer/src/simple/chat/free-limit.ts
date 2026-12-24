const LIMIT_WORDS = /\b429\b|rate.?limit|quota|resource_exhausted|too many requests|per.?day/i
// OpenCode says "model not found: …", Google "models/… is not found" and "… is no longer available".
// Only the model's own name may stand between: "the model called a tool that was not found" is not it.
const GONE_WORDS =
  /\bmodel_not_found\b|\bmodels?(?:[\s/:]+[`'"]?[\w./:-]+[`'"]?)?\s+(?:(?:is|was|has been|has)\s+)?(?:not found|does not exist|not supported|no longer (?:available|supported|offered)|retired|withdrawn|discontinued|shut down|decommissioned|disabled)\b/i

/** Why a free brain can't go on: out of today's messages, or its model was taken away. */
export type FreeStop = 'limit' | 'gone'

type Failure = { kind: string; text: string }

/** Why a free brain has stopped, from Orca's own signals or the provider's own words (design §4);
 *  null when it hasn't. The first of `failures` that says so counts. */
export function freeBrainStop(s: {
  onFreeBrain: boolean
  failures: readonly (Failure | null)[]
  usageLimit: boolean
}): FreeStop | null {
  if (!s.onFreeBrain) {
    return null
  }
  // `providerRetrying` is Orca retrying on its own, so nothing in its text means the end yet.
  const failures = s.failures.filter((f) => f !== null)
  if (failures.some((f) => f.kind === 'providerRetrying')) {
    return null
  }
  const why = failures.map(stopIn).find((stop) => stop !== null)
  return why ?? (s.usageLimit ? 'limit' : null)
}

function stopIn({ kind, text }: Failure): FreeStop | null {
  if (kind === 'modelUnavailable' || GONE_WORDS.test(text)) {
    return 'gone'
  }
  return kind === 'usageLimitReached' || LIMIT_WORDS.test(text) ? 'limit' : null
}

/** Why the newest message was refused, or null when it wasn't. A refused message starts no answer,
 *  so the chat holds no failed one to read. */
export function refusedSend(
  submissions: readonly {
    dispatchState: string
    submittedAt: number
    rejection?: { kind?: unknown; detail?: unknown }
  }[]
): Failure | null {
  const newest = submissions.reduce<(typeof submissions)[number] | null>(
    (last, s) => (last === null || s.submittedAt >= last.submittedAt ? s : last),
    null
  )
  if (newest?.dispatchState !== 'rejected' || typeof newest.rejection?.kind !== 'string') {
    return null
  }
  const { kind, detail } = newest.rejection
  const text = typeof detail === 'object' && detail !== null && 'text' in detail ? detail.text : ''
  return { kind, text: typeof text === 'string' ? text : '' }
}
