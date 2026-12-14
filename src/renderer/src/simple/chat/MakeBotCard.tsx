import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  botCreateOfferState,
  botRefKey,
  createBot,
  deleteBot,
  proposalCreateParams,
  useBots,
  useNativeChatOffer,
  type Bot,
  type BotCreateOfferRecord
} from '../orca'
import { permissionFor } from '../brains'
import { nextRainbowColor } from '../rainbow'
import { reportSimpleError } from '../report-error'
import { makeBotMode } from './make-bot-mode'
import { claimAutoMake, readMakeBotRun, runMakeBot, subscribeMakeBotRuns } from './make-bot-runs'

type Props = {
  offer: BotCreateOfferRecord
  /** Orca's id for this card's answer: the message it came in. */
  cardId: string
  askedByChi: boolean
  arrivedWhileOpen: boolean
  proposer: Bot
  /** Selects a bot by its ref key. */
  onOpen: (key: string) => void
}

/** Made through Orca's offer path (once per offer, on the proposer's host), on Claude, the default
 *  brain: the proposal's own brain is ignored so a bot is never made on one Chi hasn't set up. */
function makeFromOffer(
  offer: BotCreateOfferRecord,
  proposer: Bot,
  colours: readonly (string | null | undefined)[]
): Promise<Bot> {
  const agent = 'claude'
  return createBot(proposer.hostId, {
    ...proposalCreateParams(offer.proposal, agent, {
      templatePackages: true,
      fromOffer: { botId: proposer.id, offerId: offer.offerId }
    }),
    permissionMode: permissionFor(agent),
    avatarColor: nextRainbowColor(colours)
  })
}

// A constant, not inline JSX text: the apostrophe trips react/no-unescaped-entities.
const DIDNT_WORK = "That didn't work. Try again."

const linkButton = 'font-medium text-foreground hover:underline disabled:opacity-50'

export function MakeBotCard({
  offer,
  cardId,
  askedByChi,
  arrivedWhileOpen,
  proposer,
  onOpen
}: Props): React.JSX.Element | null {
  const bots = useBots()
  // No thanks goes through Orca, so the bot hears it and Advanced shows the same answer.
  const answering = useNativeChatOffer(proposer.id, cardId)
  const key = `${proposer.hostId}:${offer.offerId}`
  const run = useSyncExternalStore(subscribeMakeBotRuns, () => readMakeBotRun(key))
  const [undoing, setUndoing] = useState(false)
  const state = botCreateOfferState(
    offer,
    proposer,
    bots.filter((b) => b.hostId === proposer.hostId)
  )
  const mode = makeBotMode(
    { askedByChi, arrivedWhileOpen, dismissed: answering.dismissed },
    state.kind
  )
  const name = offer.proposal.name.trim()
  const colours = bots.map((b) => b.avatarColor)
  const make = (select: boolean): void => {
    runMakeBot(key, `make ${name}`, () =>
      makeFromOffer(offer, proposer, colours).then((bot) => {
        if (select) {
          onOpen(botRefKey(bot))
        }
      })
    )
  }

  // Chi asked for it: make it at once, from an effect, once per offer in this window. Orca also
  // makes a bot only once per offer, so a second window or a reload can't make a duplicate.
  useEffect(() => {
    if (mode === 'make-now' && claimAutoMake(key)) {
      runMakeBot(key, `make ${name}`, () => makeFromOffer(offer, proposer, colours))
    }
  }, [mode, key, name, offer, proposer, colours])

  const madeKey =
    state.kind === 'created' ? botRefKey({ hostId: proposer.hostId, id: state.botId }) : null
  const undo = (): void => {
    if (state.kind !== 'created' || undoing) {
      return
    }
    setUndoing(true)
    // The folder stays on disk, so nothing Chi made is lost.
    deleteBot({ hostId: proposer.hostId, id: state.botId }, { deleteFolder: false })
      .catch(reportSimpleError(`remove ${name}`))
      .finally(() => setUndoing(false))
  }

  if (mode === 'dismissed') {
    return null
  }

  // Chi asked: a quiet line, no card.
  if (askedByChi && mode !== 'ask') {
    return (
      <div className="text-sm text-muted-foreground" data-simple-make-bot>
        {mode === 'made' && madeKey ? (
          <>
            Made {name} ·{' '}
            <button type="button" className={linkButton} onClick={() => onOpen(madeKey)}>
              Open
            </button>{' '}
            ·{' '}
            <button type="button" className={linkButton} disabled={undoing} onClick={undo}>
              Undo
            </button>
          </>
        ) : mode === 'removed' ? (
          `Removed ${name}`
        ) : mode === 'name-taken' ? (
          `You already have a bot called ${name}`
        ) : run === 'failed' ? (
          <>
            {`Couldn't make ${name}`} ·{' '}
            <button type="button" className={linkButton} onClick={() => make(false)}>
              Try again
            </button>
          </>
        ) : (
          `Making ${name}…`
        )}
      </div>
    )
  }

  return (
    <div className="rounded-2xl border bg-card p-4" data-simple-make-bot>
      <div className="text-[15px] font-medium">
        {proposer.name} suggests a new bot: {name}
      </div>
      {mode === 'ask' && (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            disabled={run === 'making'}
            onClick={() => make(true)}
            className="rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {run === 'making' ? 'Making…' : 'Make it'}
          </button>
          <button
            type="button"
            disabled={run === 'making'}
            onClick={answering.dismiss}
            className="rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-accent disabled:opacity-50"
          >
            No thanks
          </button>
        </div>
      )}
      {mode === 'made' && madeKey && (
        <button
          type="button"
          onClick={() => onOpen(madeKey)}
          className="mt-2 text-sm text-muted-foreground hover:underline"
        >
          Made · open {name}
        </button>
      )}
      {mode === 'name-taken' && (
        <div className="mt-2 text-sm text-muted-foreground">
          You already have a bot called {name}.
        </div>
      )}
      {mode === 'ask' && run === 'failed' && (
        <div className="mt-2 text-sm text-destructive">{DIDNT_WORK}</div>
      )}
    </div>
  )
}
