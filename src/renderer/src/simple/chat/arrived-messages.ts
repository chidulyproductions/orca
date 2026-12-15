import { agentJournalSubmissionKey } from '../orca'

/** The chat without messages that may never have arrived: Orca keeps drawing those as if sent. The
 *  words are back in the box, and a real row replaces this one if the host did get it. */
export function arrivedMessages<M extends { id: string }>(
  messages: readonly M[],
  pending: readonly { clientMessageId: string; phase: 'sending' | 'recorded' | 'unconfirmed' }[]
): readonly M[] {
  const unsure = new Set(
    pending
      .filter((p) => p.phase === 'unconfirmed')
      .map((p) => agentJournalSubmissionKey(p.clientMessageId))
  )
  return unsure.size === 0 ? messages : messages.filter((m) => !unsure.has(m.id))
}
