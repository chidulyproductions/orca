import { orcaCommandWords } from './orca-command'

/** An email as a command writes it. Null: the command leaves it to Gmail (an answer goes to whoever
 *  wrote) or, for a changed draft, to what was there. */
export type Email = {
  /** The account it goes from, when it is named. */
  from: string | null
  to: string | null
  cc: string | null
  bcc: string | null
  subject: string | null
  body: string | null
  attached: string | null
}

export type EmailCommand =
  | { does: 'save'; kind: 'new' | 'answer' | 'answer-all' | 'forward'; email: Email }
  | { does: 'change'; ref: string; email: Email }
  | { does: 'send'; ref: string; from: string | null }

const DRAFT_REF = /^gmail:draft:[\w-]+$/
const VALUES = ['--to', '--cc', '--bcc', '--subject', '--body', '--body-file', '--attach']
const ELSE = ['--reply-to', '--forward', '--draft', '--account']
const MANY: ReadonlySet<string> = new Set(['--to', '--cc', '--bcc', '--attach'])
const ALONE: ReadonlySet<string> = new Set(['--reply-all', '--json'])
const KNOWN: ReadonlySet<string> = new Set([...VALUES, ...ELSE])

/** Each flag's values in order. Null when any word isn't one of these flags or its value: a word that
 *  starts with -- is a flag to Orca even where a value is due. */
function flagsOf(words: readonly string[]): Map<string, string[]> | null {
  const out = new Map<string, string[]>()
  for (let i = 0; i < words.length; i++) {
    const flag = words[i] ?? ''
    const before = out.get(flag)
    if (ALONE.has(flag)) {
      out.set(flag, [])
      continue
    }
    const value = words[++i]
    if (!KNOWN.has(flag) || value === undefined || value.startsWith('--')) {
      return null
    }
    if (before && !MANY.has(flag)) {
      return null
    }
    out.set(flag, [...(before ?? []), value])
  }
  return out
}

// How bots give a long text: `… --body-file - <<'EOF'`, the text, `EOF`. In quotes, so the shell
// changes nothing in it. Never behind a pipe: the text would go to the last program, not to Orca.
const LONG_TEXT = /^([^\n|]*?) <<'([A-Za-z_]+)'\n(?:([\s\S]*?)\n)?\2\n*$/

/** The email an approval's whole command would save, change or send with Orca's Gmail. Null for any
 *  other command, and for one that can't be read with certainty: the card shows what is read here. */
export function readEmailCommand(full: string): EmailCommand | null {
  const long = LONG_TEXT.exec(full)
  const [, line, end, text = ''] = long ?? []
  // The shell stops at the first line that is the end word; anything after it is more commands.
  if (long && (text.split('\n').includes(end ?? '') || line?.includes('2>&1'))) {
    return null
  }
  const [noun, verb, ...rest] = orcaCommandWords(line ?? full) ?? []
  if (noun !== 'gmail') {
    return null
  }
  if (verb === 'send') {
    const [ref, ...more] = rest
    const flags = flagsOf(more)
    const plain = flags && [...flags.keys()].every((f) => f === '--account' || f === '--json')
    return !long && plain && ref !== undefined && DRAFT_REF.test(ref)
      ? { does: 'send', ref, from: flags?.get('--account')?.[0] ?? null }
      : null
  }
  const flags = verb === 'draft' ? flagsOf(rest) : null
  if (!flags) {
    return null
  }
  const one = (flag: string): string | null => flags.get(flag)?.join(', ') ?? null
  // Orca takes an empty one for none at all. A line break in the others could pass for a line of
  // Orca's own report.
  if (
    ELSE.some((flag) => one(flag) === '') ||
    [...flags].some(([flag, said]) => flag !== '--body' && said.some((each) => /[\r\n]/.test(each)))
  ) {
    return null
  }
  const fromText = one('--body-file')
  // A file's words aren't in the command.
  if (fromText !== null ? fromText !== '-' || !long || flags.has('--body') : long) {
    return null
  }
  const email: Email = {
    from: one('--account'),
    to: one('--to'),
    cc: one('--cc'),
    bcc: one('--bcc'),
    subject: one('--subject'),
    body: fromText === null ? one('--body') : text,
    attached: one('--attach')
  }
  const ref = one('--draft')
  if (ref !== null) {
    return DRAFT_REF.test(ref) ? { does: 'change', ref, email } : null
  }
  if (flags.has('--forward')) {
    return { does: 'save', kind: 'forward', email }
  }
  const answers = flags.has('--reply-all') ? 'answer-all' : 'answer'
  return { does: 'save', kind: flags.has('--reply-to') ? answers : 'new', email }
}
