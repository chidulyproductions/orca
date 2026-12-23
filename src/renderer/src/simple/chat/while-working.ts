import type { useStructuredAgentSession } from '../orca'
import { reportSimpleError } from '../report-error'
import { waitingMessages, type WaitingMessage } from './waiting-messages'

type Session = Pick<
  ReturnType<typeof useStructuredAgentSession>,
  'canStop' | 'stop' | 'queuedMessages'
>

/** What Chi can do while the bot is busy: stop it, or see to the messages waiting for it. */
export type WhileWorking = {
  /** Chi's messages the bot hasn't been given yet, after everything in the chat. */
  waiting: WaitingMessage[]
  /** Gives a waiting message to the bot now, in the middle of its work; or takes it back. */
  sendNow: (id: string) => void
  /** The bot's brain can't take a message mid-work, so `sendNow` stops the work first. */
  sendingStops: boolean
  remove: (id: string) => void
  /** Stops what the bot is doing now; null when it is doing nothing. */
  stop: { press: () => void; stopping: boolean } | null
}

export function whileWorking({ canStop, stop, queuedMessages }: Session): WhileWorking {
  return {
    waiting: waitingMessages(queuedMessages.cards, (id) => queuedMessages.pending(id) !== null),
    sendNow: (id) => {
      queuedMessages.steer(id).catch(reportSimpleError('send your message'))
    },
    sendingStops: queuedMessages.steerInterrupts === true,
    remove: (id) => {
      queuedMessages.remove(id).catch(reportSimpleError('take back your message'))
    },
    stop: canStop
      ? {
          stopping: queuedMessages.stopping,
          press: () => {
            stop().catch(reportSimpleError('stop the bot'))
          }
        }
      : null
  }
}
