import { useEffect, useState } from 'react'
import type { AskRules } from '../use-ask-rules'

const WHY = {
  blocked:
    'This bot could act without asking you, because of settings made outside this window. Messages are off. Click its name to move it to Claude.',
  failed: 'Couldn’t check that this bot asks before it acts. Messages are off until that works.',
  checking: 'Still checking that this bot asks before it acts. Messages are off until then.'
}

// Longer than writing the rules takes, so an ordinary check shows nothing.
const SLOW_AFTER_MS = 4_000

/** Why nothing can be sent to a bot that may not ask first. */
export function AskRulesLine({
  state,
  retry
}: {
  state: AskRules
  retry: () => void
}): React.JSX.Element | null {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (state !== 'checking') {
      return
    }
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [state])
  if (state === 'ready' || (state === 'checking' && !slow)) {
    return null
  }
  return (
    <div className="shrink-0 px-6">
      <div
        className="mx-auto mb-2 flex max-w-[720px] items-center gap-3 rounded-2xl border bg-card px-4 py-2 text-sm"
        role="alert"
        data-simple-ask-rules={state}
      >
        <span className="flex-1">{WHY[state]}</span>
        <button
          type="button"
          onClick={retry}
          className="rounded-full border px-3 py-1 text-sm font-medium hover:bg-accent"
        >
          Check again
        </button>
      </div>
    </div>
  )
}
