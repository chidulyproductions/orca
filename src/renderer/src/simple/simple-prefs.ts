export type SimplePrefs = {
  version: 1
  pinned: string[]
  hidden: string[]
  advanced: boolean
  /** Routine cards Chi has seen or answered (`<automationId>@<hash>`, see routineCardId). */
  seenRoutines: string[]
  /** Bots whose existing routines were marked seen the first time the window read them. */
  routineBaselines: string[]
  profileName: string | null
}

export const PREFS_KEY = 'simple-shell:prefs:v1'
export const DEFAULT_PREFS: SimplePrefs = {
  version: 1,
  pinned: [],
  hidden: [],
  advanced: false,
  seenRoutines: [],
  routineBaselines: [],
  profileName: null
}

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []

const nameOrNull = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : null

const field = (v: object, key: string): unknown => (key in v ? Reflect.get(v, key) : undefined)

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
      seenRoutines: strings(field(v, 'seenRoutines')),
      routineBaselines: strings(field(v, 'routineBaselines')),
      profileName: nameOrNull(field(v, 'profileName'))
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

/** Apply an update to what is saved right now, not to a copy this window loaded earlier,
 *  so two windows never overwrite each other's pins or hides. */
export function applyPrefsUpdate(
  savedRaw: string | null,
  update: (p: SimplePrefs) => SimplePrefs
): SimplePrefs {
  return update(parseSimplePrefs(savedRaw))
}
