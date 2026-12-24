import { expect, it, vi } from 'vitest'
import { findInChat, snippetOf, type SearchCall } from './chat-search'

/** A chat of messages, oldest first, answering as Orca's own find does. */
function chat(rows: { role: 'user' | 'assistant'; text: string; from?: 'routine' }[]): SearchCall {
  return vi.fn(async (method: string, params: Record<string, unknown>) => {
    if (method === 'agentSession.item') {
      const row = rows[Number(params.itemId)]
      return {
        item: {
          itemId: params.itemId,
          sequence: Number(params.itemId) + 1,
          revision: 1,
          turnScope: { kind: 'thread' },
          body: {
            kind: 'message',
            role: row.role,
            state: 'completed',
            blocks: [{ type: 'text', text: row.text }],
            ...(row.from ? { origin: 'card-answer' } : {})
          }
        }
      }
    }
    const query = String(params.query).toLowerCase()
    const hits = rows.flatMap((row, at) =>
      Array.from({ length: row.text.toLowerCase().split(query).length - 1 }, (_, n) => [at, n])
    )
    const index = Number(params.index ?? 0)
    const hit = hits[index]
    return {
      totalMatches: hits.length,
      match: hit
        ? { itemId: String(hit[0]), sequence: hit[0] + 1, occurrence: hit[1], index }
        : null
    }
  })
}

it('finds the newest message that holds the words, whoever said it', async () => {
  const call = chat([
    { role: 'user', text: 'The florist is Rosa' },
    { role: 'assistant', text: 'Noted: Rosa does the flowers.' },
    { role: 'user', text: 'Thanks' }
  ])
  expect(await findInChat(call, 's', 'rosa')).toBe('Noted: Rosa does the flowers.')
  expect(await findInChat(call, 's', 'florist')).toBe('The florist is Rosa')
  expect(await findInChat(call, 's', 'photographer')).toBeNull()
})

it('passes over what the chat never shows, however often it says the words', async () => {
  const hidden = { role: 'user', text: 'rosa rosa rosa', from: 'routine' } as const
  const call = chat([{ role: 'user', text: 'Call Rosa' }, hidden, hidden])
  expect(await findInChat(call, 's', 'rosa')).toBe('Call Rosa')
  expect(await findInChat(chat([hidden]), 's', 'rosa')).toBeNull()
})

it('stops looking after a few hidden ones', async () => {
  const hidden = { role: 'user', text: 'rosa', from: 'routine' } as const
  const call = chat([{ role: 'user', text: 'rosa' }, ...Array.from({ length: 200 }, () => hidden)])
  expect(await findInChat(call, 's', 'rosa')).toBeNull()
  expect(vi.mocked(call).mock.calls.length).toBeLessThan(100)
})

it('passes over words that are only in a link’s address, and stops when nobody waits', async () => {
  const link = { role: 'assistant', text: '[the menu](https://rosa.example/menu)' } as const
  expect(await findInChat(chat([link]), 's', 'rosa')).toBeNull()
  expect(await findInChat(chat([link]), 's', 'menu')).toBe('the menu')
  const call = chat([link])
  expect(await findInChat(call, 's', 'menu', () => true)).toBeNull()
  expect(call).toHaveBeenCalledTimes(1)
})

it('cuts a long message down to the words around the match, on one line', () => {
  const text = `${'before '.repeat(30)}\n**the florist** ${'after '.repeat(30)}`
  const cut = snippetOf(text, 'florist')
  expect(cut).toContain('the florist')
  expect(cut).not.toContain('\n')
  expect(cut).not.toContain('**')
  expect(cut.startsWith('…')).toBe(true)
  expect(cut.length).toBeLessThan(140)
  expect(snippetOf('Short one', 'one')).toBe('Short one')
})
