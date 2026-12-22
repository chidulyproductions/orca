/** What Claude's approval for a file says beyond the file's name: the full path, and why Claude's
 *  own program asked when it gave a reason. `detail` goes under "Show details"; `warning` is
 *  always in view, so it is only ever this file's own words: Claude's reasons quote the path,
 *  which the bot writes. */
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

/** The path the tool would write. Empty when the input was cut short and no longer parses. */
function pathOf(detail: string | null | undefined, key: string): string {
  let input: unknown
  try {
    input = JSON.parse(detail ?? '')
  } catch {
    return ''
  }
  const value: unknown = typeof input === 'object' && input !== null ? Reflect.get(input, key) : ''
  return typeof value === 'string' ? value : ''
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

/** Null unless the approval is for one of Claude's file tools. */
export function readFileAsk(body: Asked): FileAsk | null {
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
  return {
    detail: lines.length > 0 ? lines.join('\n') : null,
    warning: warningOf(reason, flagged !== '')
  }
}
