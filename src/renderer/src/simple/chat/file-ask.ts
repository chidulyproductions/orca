/** What Claude's approval for a file says beyond the file's name: the full path, whether that is
 *  in the bot's own folder, and why Claude's own program asked when it gave a reason. `detail`
 *  goes under "Show details"; `warning` is always in view, so it is only ever this file's own
 *  words: Claude's reasons quote the path, which the bot writes. */
export type FileAsk = { detail: string | null; warning: string | null }

type Asked = {
  toolName?: string | undefined
  detail?: string | null | undefined
  decisionReason?: string | undefined
  blockedPath?: string | undefined
}

// Claude's own file tools, by exact name, and the one key each writes to: only Claude's approvals
// name a tool, and no second key may stand in for the path.
const PATH_KEY: ReadonlyMap<string, string> = new Map([
  ['Write', 'file_path'],
  ['Edit', 'file_path'],
  ['MultiEdit', 'file_path'],
  ['NotebookEdit', 'notebook_path']
])

// Claude's reasons, as its program words them (seen live 2026-12-21; the sensitive-file one read
// from Claude 2.1.278). Anything else is pointed to, not repeated.
const OUTSIDE = 'Path is outside allowed working directories'
const SENSITIVE = ['Claude requested permissions to ', ' which is a sensitive file.'] as const

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

// Long text keeps both ends: a file's name is at the end, and so is a reason's point.
function clip(value: string, head: number, tail: number): string {
  const points = [...value]
  const more = points.length - head - tail
  return more > 0
    ? `${points.slice(0, head).join('')}…(${more} more)…${points.slice(-tail).join('')}`
    : value
}

// Anything that could break a line, hide, reorder or pad what is shown is spelled out instead.
const UNSEEN = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]|(?! )\p{Zs}| {2,}|^ | $/gu
const plain = (value: string): string =>
  value.replace(UNSEEN, (found) =>
    found.length > 1 && found.startsWith(' ')
      ? `\\u{20}×${found.length}`
      : `\\u{${(found.codePointAt(0) ?? 0).toString(16)}}`
  )
const line = (label: string, value: string, head: number, tail: number): string =>
  `${label}: ${plain(clip(value, head, tail))}`

// Orca cuts a long input short (any file over about 3,900 characters), and then it no longer
// parses. Orca writes it indented, one key a line, so when the tool's path is the very first key
// its whole value is still there to read. Anything else first, or a cut inside it: unknown.
function pathAtFront(detail: string, key: string): string {
  if (!detail.startsWith(`{\n  "${key}": "`)) {
    return ''
  }
  // oxlint-disable-next-line no-control-regex -- JSON text never holds a raw control character
  const literal = /^"(?:[^"\\\u0000-\u001f]|\\.)*"/.exec(detail.slice(key.length + 8))
  try {
    const value: unknown = literal ? JSON.parse(literal[0]) : ''
    return typeof value === 'string' ? value : ''
  } catch {
    return ''
  }
}

/** The path the tool would write. Empty when it can't be read for certain. */
function pathOf(detail: string | null | undefined, key: string): string {
  let input: unknown
  try {
    input = JSON.parse(detail ?? '')
  } catch {
    return pathAtFront(detail ?? '', key)
  }
  const value: unknown = typeof input === 'object' && input !== null ? Reflect.get(input, key) : ''
  return typeof value === 'string' ? value : ''
}

// Two names a Mac's disk treats as one (it ignores case and how accents are composed).
const fold = (value: string): string => value.normalize('NFKD').toLowerCase()

// The window's own word, for when Claude gives none (seen live 2026-12-21: no reason for a file in
// the temp folder). "Is not" only when that is sure from the text alone.
const ELSEWHERE = 'This file is not in this bot’s own folder.'
const UNCLEAR = 'The window can’t tell whether this file is in this bot’s own folder.'

/** Where the path is, read exactly as written and never tidied: null inside the bot's folder,
 *  else what to say. A link can still lead out of the folder: Claude's own warning is for that,
 *  when it gives one. */
function placeOf(path: string, folder: string): string | null {
  const clean =
    path.startsWith('/') &&
    path
      .slice(1)
      .split('/')
      .every((step) => step !== '' && step !== '.' && step !== '..')
  if (!clean) {
    return UNCLEAR
  }
  if (path.startsWith(`${folder}/`)) {
    return null
  }
  return fold(path).startsWith(`${fold(folder)}/`) ? UNCLEAR : ELSEWHERE
}

function warningOf(reason: string, flagged: boolean): string | null {
  if (reason === OUTSIDE) {
    return 'Claude warns: this is outside the folders this bot works in'
  }
  if (reason.startsWith(SENSITIVE[0]) && reason.endsWith(SENSITIVE[1])) {
    return 'Claude warns: this is a sensitive file'
  }
  if (reason) {
    return 'Claude gave a reason for asking. It is under “Show details”.'
  }
  return flagged ? 'Claude flagged this file’s path' : null
}

/** Null unless the approval is for one of Claude's file tools. `home`: the bot's own folder, when
 *  the window knows it. */
export function readFileAsk(body: Asked, home?: string | null): FileAsk | null {
  const key = PATH_KEY.get(body.toolName ?? '')
  if (key === undefined) {
    return null
  }
  const path = pathOf(body.detail, key)
  const reason = text(body.decisionReason)
  const flagged = typeof body.blockedPath === 'string' ? body.blockedPath : ''
  const lines = [
    path ? line('File', path, 250, 120) : null,
    reason ? line('Claude’s reason for asking', reason, 700, 250) : null,
    flagged && flagged !== path ? line('Path Claude flagged', flagged, 250, 120) : null
  ].filter((shown) => shown !== null)
  // A home that is not a Mac or Linux path is treated as unknown, as own-notes.ts does.
  const folder = home?.startsWith('/') ? home.replace(/\/+$/, '') : ''
  const elsewhere = path && folder ? placeOf(path, folder) : null
  const claude = warningOf(reason, flagged !== '')
  return {
    detail: lines.length > 0 ? lines.join('\n') : null,
    // Claude's outside warning says the same thing; any other line of Claude's is said as well.
    warning:
      reason === OUTSIDE
        ? claude
        : [elsewhere, claude].filter((said) => said !== null).join(' ') || null
  }
}
