import { keep } from '../keep'

// One answer without a press per request, for as long as the window is open: the request's id (with
// its chat) and the card that used it. Shared by the open chat and the background watcher, so a bot
// can't answer the same request over and over, each answer waking the bot that asked. A routine
// counts the same way, by its turn: one message from Chi sets up one routine, a second one asks.
// Kept over a reload and a restart, or each would give a bot one more answer.
const KEY = 'simple-shell:answered:v1'
export const MOST_KEPT = 1000

function read(): Map<string, string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return new Map(
      Array.isArray(saved)
        ? saved.filter(
            (each: unknown): each is [string, string] =>
              Array.isArray(each) && typeof each[0] === 'string' && typeof each[1] === 'string'
          )
        : []
    )
  } catch {
    return new Map()
  }
}

const answeredRequests = read()

export function mayAnswerRequest(sessionId: string, messageId: string, cardKey: string): boolean {
  const used = answeredRequests.get(`${sessionId}:${messageId}`)
  return used === undefined || used === cardKey
}

export function noteRequestAnswered(sessionId: string, messageId: string, cardKey: string): void {
  answeredRequests.set(`${sessionId}:${messageId}`, cardKey)
  for (const oldest of [...answeredRequests.keys()].slice(0, -MOST_KEPT)) {
    answeredRequests.delete(oldest)
  }
  keep(KEY, JSON.stringify([...answeredRequests]))
}
