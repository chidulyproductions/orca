import { parseSections, type Section } from './sections'

/** The kinds of ordinary work a bot does without a card (design §4), as Chi can take them back. */
export const ASK_KINDS = [
  'files',
  'folders',
  'todos',
  'notes',
  'routines',
  'mail',
  'bots',
  'lists'
] as const
export type AskKind = (typeof ASK_KINDS)[number]

/** Chi's two lists for one bot. "Ask first" beats "Never ask" (docs/designs/always-allow.md). */
export type BotRules = {
  ask: AskKind[]
  /** Exact commands, letter for letter. */
  never: string[]
}
const NO_RULES: BotRules = { ask: [], never: [] }

/** A bot's outline (bot-icon.css); the first is what a bot has until Chi picks one. */
export const BOT_SHAPES = ['square', 'circle', 'arch', 'drop', 'leaf', 'diamond'] as const
export type BotShape = (typeof BOT_SHAPES)[number]

export type SimplePrefs = {
  version: 1
  pinned: string[]
  hidden: string[]
  advanced: boolean
  /** The list of bots shows only their faces. */
  narrow: boolean
  /** Routine cards Chi has seen or answered (`<automationId>@<hash>`, see routineCardId). */
  seenRoutines: string[]
  /** Bots whose existing routines were marked seen the first time the window read them. */
  routineBaselines: string[]
  profileName: string | null
  /** By bot (`botRefKey`). */
  botRules: Record<string, BotRules>
  /** By bot (`botRefKey`). */
  botShapes: Record<string, BotShape>
  sections: Section[]
}

export const PREFS_KEY = 'simple-shell:prefs:v1'
export const DEFAULT_PREFS: SimplePrefs = {
  version: 1,
  pinned: [],
  hidden: [],
  advanced: false,
  narrow: false,
  seenRoutines: [],
  routineBaselines: [],
  profileName: null,
  botRules: {},
  botShapes: {},
  sections: []
}

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []

const nameOrNull = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : null

const field = (v: object, key: string): unknown => (key in v ? Reflect.get(v, key) : undefined)

function parseBotRules(v: unknown): Record<string, BotRules> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    return {}
  }
  return Object.fromEntries(
    Object.entries(v).flatMap(([key, rules]: [string, unknown]) => {
      if (typeof rules !== 'object' || rules === null) {
        return []
      }
      const saved = field(rules, 'ask')
      const asked = strings(saved)
      // A list that can't be read asks for everything: damage may only add cards.
      const ask = ASK_KINDS.filter((kind) => !Array.isArray(saved) || asked.includes(kind))
      return [[key, { ask, never: strings(field(rules, 'never')) }]]
    })
  )
}

function parseBotShapes(v: unknown): Record<string, BotShape> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    return {}
  }
  return Object.fromEntries(
    Object.entries(v).flatMap(([key, saved]: [string, unknown]) => {
      const shape = BOT_SHAPES.find((known) => known === saved)
      return shape ? [[key, shape]] : []
    })
  )
}

export function parseSimplePrefs(raw: string | null): SimplePrefs {
  if (!raw) {
    return DEFAULT_PREFS
  }
  try {
    const v: unknown = JSON.parse(raw)
    if (typeof v !== 'object' || v === null || field(v, 'version') !== 1) {
      return DEFAULT_PREFS
    }
    const pinned = strings(field(v, 'pinned'))
    return {
      version: 1,
      pinned,
      // The toggles keep the lists disjoint; hand-edited or older data may not, and pinned wins.
      hidden: strings(field(v, 'hidden')).filter((k) => !pinned.includes(k)),
      advanced: field(v, 'advanced') === true,
      narrow: field(v, 'narrow') === true,
      seenRoutines: strings(field(v, 'seenRoutines')),
      routineBaselines: strings(field(v, 'routineBaselines')),
      profileName: nameOrNull(field(v, 'profileName')),
      botRules: parseBotRules(field(v, 'botRules')),
      botShapes: parseBotShapes(field(v, 'botShapes')),
      sections: parseSections(field(v, 'sections'))
    }
  } catch {
    return DEFAULT_PREFS
  }
}

const without = (list: string[], key: string) => list.filter((k) => k !== key)

export function togglePinned(p: SimplePrefs, key: string): SimplePrefs {
  return p.pinned.includes(key)
    ? { ...p, pinned: without(p.pinned, key) }
    : { ...p, pinned: [...p.pinned, key], hidden: without(p.hidden, key) }
}

export function toggleHidden(p: SimplePrefs, key: string): SimplePrefs {
  return p.hidden.includes(key)
    ? { ...p, hidden: without(p.hidden, key) }
    : { ...p, hidden: [...p.hidden, key], pinned: without(p.pinned, key) }
}

export function toggleAdvanced(p: SimplePrefs): SimplePrefs {
  return { ...p, advanced: !p.advanced }
}

export const setNarrow = (p: SimplePrefs, narrow: boolean): SimplePrefs => ({ ...p, narrow })

export const shapeFor = (p: Pick<SimplePrefs, 'botShapes'>, key: string): BotShape =>
  Object.hasOwn(p.botShapes, key) ? (p.botShapes[key] ?? BOT_SHAPES[0]) : BOT_SHAPES[0]

export const setBotShape = (p: SimplePrefs, key: string, shape: BotShape): SimplePrefs => ({
  ...p,
  botShapes: { ...p.botShapes, [key]: shape }
})

export const rulesFor = (p: Pick<SimplePrefs, 'botRules'>, key: string): BotRules =>
  Object.hasOwn(p.botRules, key) ? (p.botRules[key] ?? NO_RULES) : NO_RULES

const withRules = (p: SimplePrefs, key: string, rules: Partial<BotRules>): SimplePrefs => ({
  ...p,
  botRules: { ...p.botRules, [key]: { ...rulesFor(p, key), ...rules } }
})

export function setAskFirst(p: SimplePrefs, key: string, kind: AskKind, ask: boolean): SimplePrefs {
  const kept = rulesFor(p, key).ask.filter((other) => other !== kind)
  return withRules(p, key, { ask: ask ? [...kept, kind] : kept })
}

export function allowAlways(p: SimplePrefs, key: string, command: string): SimplePrefs {
  return withRules(p, key, { never: [...without(rulesFor(p, key).never, command), command] })
}

export function forgetAlways(p: SimplePrefs, key: string, command: string): SimplePrefs {
  return withRules(p, key, { never: without(rulesFor(p, key).never, command) })
}

/** Apply an update to what is saved right now, not to a copy this window loaded earlier,
 *  so two windows never overwrite each other's pins or hides. */
export function applyPrefsUpdate(
  savedRaw: string | null,
  update: (p: SimplePrefs) => SimplePrefs
): SimplePrefs {
  return update(parseSimplePrefs(savedRaw))
}
