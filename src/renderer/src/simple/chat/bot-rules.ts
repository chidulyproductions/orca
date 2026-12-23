import type { StructuredPromptItem } from '../orca'
import type { AskKind, BotRules } from '../simple-prefs'
import { mayAlwaysAllow } from './always-allow'
import { approvalCommand, isOrdinaryAsk, type OkCard } from './ok-cards'

/** An exact command that may be allowed for good, and the option that allows it now. */
export type AlwaysAllow = { command: string; optionId: string }

/** Which kind of ordinary work a card is for: what "Ask first" on the bot's card can turn back into
 *  a card. Null for everything that asks anyway. */
export function askKindOf(card: OkCard): AskKind | null {
  if (card.routine) {
    // The two lookups before a routine set nothing up.
    return card.routine.does === 'create' ? 'routines' : null
  }
  const kinds: readonly [unknown, AskKind][] = [
    [card.ownFile, 'files'],
    [card.ownFolders, 'folders'],
    [card.todo, 'todos'],
    [card.search, 'notes'],
    [card.mail, 'mail'],
    [card.offer, 'bots'],
    [card.look, 'lists']
  ]
  return kinds.find(([has]) => has !== undefined)?.[1] ?? null
}

/** What "Always allow" on this card would remember. Null
 *  when "Always allow" isn't offered. `home`: the bot's own folder, when the bot is on Claude and
 *  the approval is its own; null otherwise, and then nothing is offered. */
export function alwaysFor(
  prompt: StructuredPromptItem,
  card: OkCard,
  home: string | null
): AlwaysAllow | null {
  const { body } = prompt
  if (body.kind !== 'approval' || askKindOf(card) !== null || !isOrdinaryAsk(body)) {
    return null
  }
  const place = body.blockedPath
  const root = home?.replace(/\/+$/, '')
  if (place !== undefined && (place.includes('/../') || !`${place}/`.startsWith(`${root}/`))) {
    return null
  }
  const command = approvalCommand(prompt)
  const optionId = body.options.find((option) => option.intent === 'allow_once')?.id
  return command !== null && optionId !== undefined && mayAlwaysAllow(command, home)
    ? { command, optionId }
    : null
}

/** Whether Chi wants a card for this kind of work after all. */
export function asksFirst(card: OkCard, rules: BotRules): boolean {
  const kind = askKindOf(card)
  return kind !== null && rules.ask.includes(kind)
}

/** What the window answers a card with once Chi's own two lists are read: "Ask first" beats
 *  everything, then what goes by itself (`flowsWith`), then "Never ask". */
export function byChisRules(
  card: OkCard,
  rules: BotRules,
  flowsWith: string | null,
  always: AlwaysAllow | null
): string | null {
  if (asksFirst(card, rules)) {
    return null
  }
  return flowsWith ?? (always && rules.never.includes(always.command) ? always.optionId : null)
}
