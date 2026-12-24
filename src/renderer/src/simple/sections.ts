import type { SimplePrefs } from './simple-prefs'

/** A heading in the list and the bots under it (`botRefKey`). */
export type Section = { id: string; name: string; bots: string[] }

const isSaved = (v: unknown): v is { id: string; name: string; bots?: unknown } =>
  typeof v === 'object' &&
  v !== null &&
  'id' in v &&
  typeof v.id === 'string' &&
  v.id !== '' &&
  'name' in v &&
  typeof v.name === 'string' &&
  v.name.trim() !== '' &&
  'bots' in v

export function parseSections(v: unknown): Section[] {
  const ids = new Set<string>()
  const placed = new Set<string>()
  return (Array.isArray(v) ? v : []).filter(isSaved).flatMap(({ id, name, bots }) => {
    if (ids.has(id)) {
      return []
    }
    ids.add(id)
    const own = (Array.isArray(bots) ? bots : []).filter((key: unknown): key is string => {
      const free = typeof key === 'string' && !placed.has(key)
      if (free) {
        placed.add(key)
      }
      return free
    })
    return [{ id, name, bots: own }]
  })
}

export function moveToSection(p: SimplePrefs, key: string, id: string | null): SimplePrefs {
  const sections = p.sections.map((section) => {
    const others = section.bots.filter((other) => other !== key)
    return { ...section, bots: section.id === id ? [...others, key] : others }
  })
  return id === null
    ? { ...p, sections }
    : {
        ...p,
        sections,
        // Pinned or hidden it would stand elsewhere, and the move would seem to do nothing.
        pinned: p.pinned.filter((other) => other !== key),
        hidden: p.hidden.filter((other) => other !== key)
      }
}

export const newSection = (p: SimplePrefs, key: string, id: string): SimplePrefs =>
  moveToSection({ ...p, sections: [...p.sections, { id, name: 'New section', bots: [] }] }, key, id)

export const renameSection = (p: SimplePrefs, id: string, name: string): SimplePrefs => ({
  ...p,
  sections: p.sections.map((section) =>
    section.id === id && name.trim() ? { ...section, name: name.trim() } : section
  )
})

/** The heading only: its bots go back above the headings. */
export const removeSection = (p: SimplePrefs, id: string): SimplePrefs => ({
  ...p,
  sections: p.sections.filter((section) => section.id !== id)
})
