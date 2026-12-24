export type SkillDraft = { name: string; when: string; how: string }
/** `mayAct`: it names tools the bot may use without asking while it follows the skill. */
export type BotSkill = {
  folder: string
  title: string
  when: string
  mayAct: boolean
  text: string
  /** Its three fields, when they say all there is in the file: saving them again loses nothing. */
  said: SkillDraft | null
}

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim()

export const skillFolder = (name: string): string =>
  name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '')

/** Chi's words as a skill file (skills/<folder>/SKILL.md); null while something is missing. The top
 *  part is read by the brains, so each of his fields stays one quoted line there. */
export function newSkill(draft: SkillDraft): { folder: string; text: string } | null {
  const folder = skillFolder(draft.name)
  // Three dashes would end the top part early.
  const when = oneLine(draft.when).replace(/-{3,}/g, '—')
  const how = draft.how.trim()
  if (!folder || !when || !how) {
    return null
  }
  const text = `---\nname: ${folder}\ndescription: ${JSON.stringify(when)}\n---\n\n# ${oneLine(draft.name)}\n\n${how}\n`
  return { folder, text }
}

const unquoted = (value: string): string => {
  try {
    const parsed: unknown = JSON.parse(value)
    return typeof parsed === 'string' ? parsed : value
  } catch {
    return value.replace(/^'(.*)'$/, '$1')
  }
}

/** Whether the top part gives the bot tools or `hooks` (commands that run by themselves). The brains
 *  read it as YAML, where a key can be hidden in many ways, so only plain lines are taken for what
 *  they say: `key: value`, a comment, or an indented line that carries one on. Any other counts. */
const mayActBy = (fields: string): boolean => {
  const lines = fields.split(/\r?\n|\r|\u2028|\u2029|\u0085/)
  const first = lines.findIndex((line) => line.trim() !== '' && !line.startsWith('#'))
  return lines.some((line, index) => {
    if (line.trim() === '' || line.startsWith('#') || (/^[ \t]/.test(line) && index > first)) {
      return false
    }
    const key = /^([\w-]+)[ \t]*:(?:[ \t]|$)/.exec(line)?.[1]
    return key === undefined || /^(?:allowed[-_]?tools|hooks)$/i.test(key)
  })
}

export function readSkill(folder: string, text: string): BotSkill {
  const all = text.replace(/^\uFEFF/, '')
  // As Claude Code finds it (2.1.278).
  const top = /^---\s*\n([\s\S]*?)---\s*\n?/.exec(all)
  const fields = top?.[1] ?? ''
  const body = top ? all.slice(top[0].length) : all
  // The value, and the indented lines that carry it on.
  const said = /^description:[ \t]*(?:[>|][+-]?)?[ \t]*(.*(?:\r?\n[ \t]+.*)*)/m.exec(fields)?.[1]
  const title = oneLine(/^# (.+)$/m.exec(body)?.[1] ?? folder.replace(/-/g, ' '))
  const when = unquoted(oneLine(said ?? ''))
  const draft = { name: title, when, how: body.replace(/^\s*# .*/, '').trim() }
  const again = newSkill(draft)
  // \uFFFD stands for what couldn't be read as text: saving would make that loss real.
  const whole =
    !text.includes('\uFFFD') && again?.folder === folder && again.text.trimEnd() === text.trimEnd()
  return { folder, title, when, mayAct: mayActBy(fields), text, said: whole ? draft : null }
}
