import { useMemo } from 'react'
import {
  NativeChatBotBlockCardSurface,
  NativeChatViewTabContext,
  folderWorkspaceKey,
  isNewestGoogleSetupCard,
  useAppStore,
  useGoogleSetupRun,
  type Bot
} from '../orca'
import { OpenAdvancedButton } from './OpenAdvancedButton'
import type { GoogleCard } from './simplify-chat'

const PICK_MY_BROWSER =
  'Here, pick “Guide me in my browser”. The other two use Orca’s own browser, which works only in the Advanced window.'
const IN_ADVANCED =
  'This setup uses Orca’s own browser, which works only in the Advanced window. Open it there to go on.'

type SetupCard = Extract<GoogleCard, { kind: 'googleSetup' }>['value']

/** Orca's own card for connecting Google, as it is in Advanced: the same buttons, the same answers.
 *  Chi does every sign-in himself. */
export function ConnectGoogleCard({
  card,
  cardId,
  line,
  bot,
  sessionId,
  mayAct
}: {
  card: GoogleCard
  /** Orca's id for this card's answer: the message it came in. */
  cardId: string
  line: string
  bot: Bot
  sessionId: string
  /** The chat is up to date, and the bot can be reached and asks before it acts. */
  mayAct: boolean
}): React.JSX.Element {
  // Orca keeps a card's state (a sign-in under way, a choice half made) with the chat's tab. Without
  // it, looking at another bot would drop a sign-in Chi is in the middle of.
  const worktreeId = folderWorkspaceKey(bot.folderWorkspaceId)
  const tabId = useAppStore(
    (state) =>
      state.unifiedTabsByWorktree[worktreeId]?.find((tab) => tab.entityId === sessionId)?.id ?? null
  )
  const tab = useMemo(() => (tabId === null ? null : { tabId, worktreeId }), [tabId, worktreeId])
  return (
    <div data-simple-connect-google>
      {/* Its buttons tell the bot to go on, so they wait like every other card's. */}
      <div inert={!mayAct} className={mayAct ? undefined : 'opacity-50'}>
        <NativeChatViewTabContext.Provider value={tab}>
          <NativeChatBotBlockCardSurface
            card={card}
            context={{ messageId: cardId, timestamp: null, fallback: line }}
          />
        </NativeChatViewTabContext.Provider>
      </div>
      {card.kind === 'googleSetup' && <WhichBrowser bot={bot} card={card.value} />}
    </div>
  )
}

/** Orca's own browser draws only in the Advanced window; a setup that needs it would stand still
 *  here without a word. */
function WhichBrowser({ bot, card }: { bot: Bot; card: SetupCard }): React.JSX.Element | null {
  const run = useGoogleSetupRun(bot, card.runId)
  if (run?.id !== card.runId || run.state !== 'running') {
    return null
  }
  if (card.card === 'path') {
    return run.mode === 'unchosen' ? (
      <div className="mt-2 text-xs text-muted-foreground">{PICK_MY_BROWSER}</div>
    ) : null
  }
  const needsAdvanced = run.mode === 'do-it-for-me' || run.mode === 'guide-here'
  return card.card === 'progress' && needsAdvanced && isNewestGoogleSetupCard(run, card) ? (
    <div className="mt-2 text-xs text-muted-foreground">
      <div>{IN_ADVANCED}</div>
      <OpenAdvancedButton />
    </div>
  ) : null
}
