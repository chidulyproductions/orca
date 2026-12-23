import { useEffect, useMemo, useState } from 'react'
import { OpenCodeAskBlocked, ensureOpenCodeAsks } from './ensure-opencode-asks'
import { useBotHome, type Bot } from './orca'

export type AskRules = 'checking' | 'ready' | 'blocked' | 'failed'

const isOpenCode = (agent: string | null): boolean => agent === 'opencode' || agent === 'opencode2'

/** Whether this bot is known to ask before it acts, checked each time its chat opens: OpenCode
 *  ignores Orca's own 'ask' setting, and its rules file can be missing or overruled by now.
 *  Nothing may be sent until this says 'ready'. `chatAgent`: what the open chat itself runs on,
 *  which is still the old one just after a switch. `reachable`: the bot's computer answers. */
export function useAskRules(
  bot: Bot,
  chatAgent: string | null,
  reachable: boolean
): { state: AskRules; retry: () => void } {
  const home = useBotHome(bot)
  // In any other mode Orca itself answers yes to what OpenCode asks.
  const answersItself = isOpenCode(bot.agent) && bot.permissionMode !== 'ask'
  const needed = isOpenCode(bot.agent) || isOpenCode(chatAgent)
  const [attempt, setAttempt] = useState(0)
  // A new object for each check to make, so an answer only ever counts for the check it came from.
  const check = useMemo(
    () => (needed && home && reachable ? { home, attempt } : null),
    [needed, home, reachable, attempt]
  )
  const [found, setFound] = useState<{ check: object; state: AskRules } | null>(null)
  useEffect(() => {
    if (!check) {
      return
    }
    ensureOpenCodeAsks(check.home).then(
      () => setFound({ check, state: 'ready' }),
      (error: unknown) => {
        console.error('[simple] ask-first rules', error)
        setFound({ check, state: error instanceof OpenCodeAskBlocked ? 'blocked' : 'failed' })
      }
    )
  }, [check])
  const retry = (): void => setAttempt((n) => n + 1)
  if (!needed) {
    return { state: 'ready', retry }
  }
  if (answersItself) {
    return { state: 'blocked', retry }
  }
  return { state: check && found?.check === check ? found.state : 'checking', retry }
}
