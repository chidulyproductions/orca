/* oxlint-disable typescript/consistent-type-assertions -- SAFETY: test fixtures deliberately build partial NativeChatMessage shapes; only role, blocks, command, from, sentAs and failure are read by simplifyChat. */
import { describe, expect, it } from 'vitest'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import { simplifyChat } from './simplify-chat'

let n = 0
const msg = (
  role: NativeChatMessage['role'],
  blocks: NativeChatMessage['blocks'],
  extra: Partial<NativeChatMessage> = {}
): NativeChatMessage =>
  ({
    id: `m${n++}`,
    role,
    blocks,
    timestamp: null,
    source: 'transcript',
    ...extra
  }) as NativeChatMessage
const text = (t: string) => ({ type: 'text' as const, text: t })

describe('simplifyChat', () => {
  it('keeps my messages and the bot’s words, drops everything else', () => {
    const items = simplifyChat(
      [
        msg('user', [text('Add the gig')]),
        msg('reasoning', [text('thinking…')]),
        msg('assistant', [text('On it.'), { type: 'tool-call' } as never]),
        msg('tool', [{ type: 'tool-result' } as never]),
        msg('system', [text('Context compacted')]),
        msg('assistant', [text('Done. It’s on your calendar.')])
      ],
      'ready'
    )
    expect(items.map((i) => ('text' in i ? [i.kind, i.text] : [i.kind]))).toEqual([
      ['from-me', 'Add the gig'],
      ['from-bot', 'On it.\n\nDone. It’s on your calendar.']
    ])
  })

  it('hides slash commands, agent-to-agent mail, special deliveries and failure lines', () => {
    const items = simplifyChat(
      [
        msg('user', [text('/compact')], { command: { name: 'compact' } }),
        msg('user', [text('from another bot')], { from: {} as never }),
        msg('user', [text('queued note')], { sentAs: 'queued' as never }),
        msg('assistant', [{ ...text('API error 500'), failure: {} as never }])
      ],
      'ready'
    )
    expect(items).toEqual([])
  })

  it('adds a working line while busy and a stuck line on error', () => {
    expect(simplifyChat([], 'working')).toEqual([{ kind: 'working' }])
    expect(simplifyChat([], 'error')).toEqual([{ kind: 'stuck' }])
  })

  it('drops bot messages that have no words', () => {
    expect(simplifyChat([msg('assistant', [{ type: 'tool-call' } as never])], 'ready')).toEqual([])
  })
})
