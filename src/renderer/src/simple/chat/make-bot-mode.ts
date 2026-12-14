/** What Orca says of a bot-create offer (`botCreateOfferState(...).kind`). */
export type OfferStateKind = 'open' | 'created' | 'deleted' | 'nameTaken'

/** `make-now`: create it with no press. `ask`: the Make it / No thanks card. `dismissed`: Chi said
 *  No thanks, so nothing shows. The rest are lines. */
export type MakeBotMode = 'make-now' | 'ask' | 'dismissed' | 'made' | 'removed' | 'name-taken'

/** The safety rule: no bot is ever made without Chi asking. Only an offer from a turn Chi's own
 *  message started, still open, that arrived while this chat was open, is made at once; an old
 *  unanswered offer in the history, or one from a routine, another bot or a relayed message, asks. */
export function makeBotMode(
  item: { askedByChi: boolean; arrivedWhileOpen: boolean; dismissed: boolean },
  state: OfferStateKind
): MakeBotMode {
  switch (state) {
    case 'open':
      if (item.dismissed) {
        return 'dismissed'
      }
      return item.askedByChi && item.arrivedWhileOpen ? 'make-now' : 'ask'
    case 'created':
      return 'made'
    case 'deleted':
      return 'removed'
    case 'nameTaken':
      return 'name-taken'
  }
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
  return new Set(
    ids.slice(lastLoaded + 1).flatMap((id) => (id !== undefined && !loaded.has(id) ? [id] : []))
  )
}
