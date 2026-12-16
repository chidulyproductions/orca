/** What Orca says of a bot-create offer (`botCreateOfferState(...).kind`). */
export type OfferStateKind = 'open' | 'created' | 'deleted' | 'nameTaken'

/** `make-now`: create it with no press. `ask`: the Make it / No thanks card. `dismissed`: Chi said
 *  No thanks, so nothing shows. The rest are lines. */
export type MakeBotMode = 'make-now' | 'ask' | 'dismissed' | 'made' | 'removed' | 'name-taken'

/** The safety rule: no bot is ever made without Chi asking. Only an offer from a turn Chi's own
 *  message started (`offerTurnReader`), still open, that arrived while this chat was open and up to date, is
 *  made at once; an old unanswered offer in the history, or one from a routine, another bot or a relayed
 *  message, asks. At most one bot is made per turn of Chi's: only its first offer (`firstInTurn`)
 *  can be made at once, and any later one in the same turn asks. */
export function makeBotMode(
  item: {
    askedByChi: boolean
    arrivedWhileOpen: boolean
    caughtUp: boolean
    firstInTurn: boolean
    dismissed: boolean
  },
  state: OfferStateKind
): MakeBotMode {
  switch (state) {
    case 'open':
      if (item.dismissed) {
        return 'dismissed'
      }
      return item.askedByChi && item.arrivedWhileOpen && item.caughtUp && item.firstInTurn
        ? 'make-now'
        : 'ask'
    case 'created':
      return 'made'
    case 'deleted':
      return 'removed'
    case 'nameTaken':
      return 'name-taken'
  }
}

/** Undo deletes a live bot (its routines, workspace and record) in one click, so it is offered
 *  only on a line that arrived while this chat was open: never on an old line in a chat reopened
 *  later, where the bot may have been in use for weeks. */
export function canUndoMade(input: { mode: MakeBotMode; arrivedWhileOpen: boolean }): boolean {
  return input.mode === 'made' && input.arrivedWhileOpen
}

/** The ids of rows that arrived after the history first loaded. `ids`: the chat's rows in order
 *  (undefined for a row with no id); `loaded`: the ids present then, null until then. Only rows
 *  below the last loaded one count, so older history paged in above it is never taken for new. */
export function arrivedSince(
  ids: readonly (string | undefined)[],
  loaded: ReadonlySet<string> | null
): ReadonlySet<string> {
  if (loaded === null) {
    return new Set()
  }
  const lastLoaded = ids.findLastIndex((id) => id !== undefined && loaded.has(id))
  // Loaded rows we can't find: we can't tell old from new, so nothing counts as new.
  if (lastLoaded === -1 && loaded.size > 0) {
    return new Set()
  }
  return new Set(
    ids.slice(lastLoaded + 1).flatMap((id) => (id !== undefined && !loaded.has(id) ? [id] : []))
  )
}

/** Whether a make-bot offer arrived while this chat was open. It doesn't rest on when Orca's
 *  history reaches the list: all three must hold.
 *  - `rowArrived`: its row came after the history the chat first loaded (`arrivedSince`).
 *  - `offeredAt >= openedAt`: the host made the offer after this chat opened, so an old offer in the
 *    history is old however late it shows up (both clocks are this Mac's for the local host).
 *  - `sentHere`: Chi sent a message from this open chat, so a reload or a switch mid-turn asks. */
export function arrivedWhileOpen(input: {
  rowArrived: boolean
  offeredAt: number
  openedAt: number
  sentHere: boolean
}): boolean {
  return input.rowArrived && input.sentHere && input.offeredAt >= input.openedAt
}
