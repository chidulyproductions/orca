import { useSyncExternalStore, type RefObject } from 'react'

const LONGEST = 200

// Outside the chat view, as the drafts are: an answer half written waits while Chi looks elsewhere.
const answers = new Map<string, string>()
const listeners = new Set<() => void>()

/** The message Chi is answering in this bot's box; null when he is just writing. */
export const answering = (key: string): string | null => answers.get(key) ?? null

export function setAnswering(key: string, message: string | null): void {
  if (message === null) {
    answers.delete(key)
  } else {
    answers.set(key, message)
  }
  for (const listener of listeners) {
    listener()
  }
}

export function startAnswer(
  key: string,
  message: string,
  box: RefObject<HTMLTextAreaElement | null>
): void {
  setAnswering(key, message)
  box.current?.focus()
}

export function useAnswering(key: string): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => answering(key)
  )
}

/** One short line of a message, with no sign left that does something: a file named with an @ would
 *  go along as if Chi attached it, and a bot's link would call that bot in. */
export function quoteOf(message: string): string {
  const line = message
    .replace(/\s+/g, ' ')
    .replace(/(?<!\w)@+|@{2,}|@(?=["']|[^\s@]*[\\/])/g, '')
    .replace(/\[Bot: ((?:\\.|[^\]\\])+)\]\([^)]*\)/g, '$1')
    .replace(/\]\((?=bot)/g, '] (')
    .trim()
  const letters = [...line]
  return letters.length > LONGEST ? `${letters.slice(0, LONGEST).join('')}…` : line
}

/** What the bot is sent. turn-by-chi.ts leaves the quoted line out of what Chi asked for. */
export const withReply = (words: string, message: string): string =>
  [`> ${quoteOf(message)}`, words].filter((part) => part.trim()).join('\n\n')

const REPLY = /^> ([^\n]+)(?:\n\n([^\n][\s\S]*))?$/

/** A sent message taken apart again, to show it. */
export function readReply(text: string): { quote: string | null; text: string } {
  const [, quote, words] = REPLY.exec(text) ?? []
  return quote === undefined ? { quote: null, text } : { quote, text: words ?? '' }
}

export function forgetAnsweringForTests(): void {
  answers.clear()
}
