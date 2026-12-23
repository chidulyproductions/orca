import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { ASK_KINDS } from '../simple-prefs'
import { alwaysFor, askKindOf, byChisRules } from './bot-rules'
import { okCardOf, type OkCard } from './ok-cards'

const HOME = '/Users/chi/.orca/bots/gig-bot'
const ask = (command: string, extra: object = {}): StructuredPromptItem =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; only itemId and body are read.
  ({
    itemId: 'p1',
    body: {
      kind: 'approval',
      title: 'Allow Bash?',
      toolName: 'Bash',
      detail: JSON.stringify({ command }),
      options: [
        { id: 'yes', label: 'Allow', intent: 'allow_once' },
        { id: 'session', label: 'Allow for this session', intent: 'allow_always' },
        { id: 'no', label: 'Deny', intent: 'reject_once' }
      ],
      ...extra
    }
  }) as unknown as StructuredPromptItem
const cardOf = (prompt: StructuredPromptItem): OkCard =>
  okCardOf(prompt, [], undefined, undefined, HOME)
const always = (command: string, extra: object = {}, home: string | null = HOME): unknown => {
  const prompt = ask(command, extra)
  return alwaysFor(prompt, cardOf(prompt), home)
}

describe('alwaysFor', () => {
  const PLAIN = { decisionReason: 'This command requires approval' }

  it('offers a look that Claude asked about for an ordinary reason, for the once-only option', () => {
    const command = 'orca skills get orca-cli | head -20'
    expect(always(command, PLAIN)).toEqual({ command, optionId: 'yes' })
    const reason = 'Contains shell syntax (;) that cannot be statically analyzed'
    expect(always('date; pwd', { decisionReason: reason })).not.toBeNull()
    expect(always(`open ${HOME}`, { ...PLAIN, blockedPath: HOME })).not.toBeNull()
  })

  it('offers nothing on any other card', () => {
    expect(always('rm gigs.txt && pwd', PLAIN)).toBeNull()
    // No reason given: a hook or a rule of Chi's own can ask that way.
    expect(always('pwd')).toBeNull()
    // Not the bot's own ask, not on Claude, or its folder isn't known.
    expect(always('pwd', PLAIN, null)).toBeNull()
    for (const extra of [
      { decisionReason: 'Blocked by a hook' },
      { personOnly: true },
      { matchedAskRule: { source: 'userSettings' } },
      { blockedPath: '/etc' },
      { blockedPath: `${HOME}-2/x` },
      { blockedPath: `${HOME}/../x` },
      { toolName: 'WebFetch' },
      { toolName: undefined },
      { options: [{ id: 'no', label: 'Deny', intent: 'reject_once' }] }
    ]) {
      expect(always('pwd', { ...PLAIN, ...extra }), JSON.stringify(extra)).toBeNull()
    }
    // Ordinary work has its own list; a card for it is there because Chi wants it.
    expect(always('orca bot item list', PLAIN)).toBeNull()
    expect(always('orca bot list', PLAIN)).toBeNull()
  })
})

describe('askKindOf', () => {
  it('names every kind of ordinary work that goes by itself', () => {
    const base: OkCard = { id: 'p', text: 'x', detail: null, buttons: [] }
    const routine = { does: 'create', bot: 'b', name: 'n', prompt: 'p' } as const
    const cards: OkCard[] = [
      { ...base, ownFile: { file: 'a.md' } },
      { ...base, ownFolders: { folders: ['a'] } },
      { ...base, todo: { does: 'list' } },
      { ...base, search: true },
      { ...base, routine },
      { ...base, mail: { kind: 'reply', messageId: 'm', from: null, body: 'b' } },
      { ...base, offer: { name: 'n', purpose: 'p' } },
      { ...base, look: 'bots' }
    ]
    expect(cards.map(askKindOf)).toEqual([...ASK_KINDS])
    expect(askKindOf(base)).toBeNull()
    expect(askKindOf({ ...base, routine: { does: 'help' } })).toBeNull()
  })
})

describe('byChisRules', () => {
  const look: OkCard = { id: 'p', text: 'x', detail: null, buttons: [], look: 'bots' }
  const plain: OkCard = { id: 'p', text: 'x', detail: null, buttons: [] }
  const allow = { command: 'ls && pwd', optionId: 'yes' }

  it('lets “Ask first” beat everything', () => {
    expect(byChisRules(look, { ask: [], never: [] }, 'yes', null)).toBe('yes')
    expect(byChisRules(look, { ask: ['lists'], never: ['ls && pwd'] }, 'yes', allow)).toBeNull()
    expect(byChisRules(look, { ask: ['files'], never: [] }, 'yes', null)).toBe('yes')
  })

  it('answers only a command that is on the list letter for letter', () => {
    expect(byChisRules(plain, { ask: [], never: ['ls && pwd'] }, null, allow)).toBe('yes')
    expect(byChisRules(plain, { ask: [], never: ['ls  && pwd', 'ls'] }, null, allow)).toBeNull()
    // On the list, but no longer something that may be allowed for good.
    expect(byChisRules(plain, { ask: [], never: ['ls && pwd'] }, null, null)).toBeNull()
  })
})
