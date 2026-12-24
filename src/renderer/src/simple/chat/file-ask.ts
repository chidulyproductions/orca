/** What the card for a file approval says: the headline, the full path, whether that is
 *  in the bot's own folder, and why Claude's own program asked when it gave a reason. `detail`
 *  goes under "Show details"; `text` and `warning` are always in view, so they are only ever this
 *  file's own words, around a quoted name taken from what will really be written: Claude's
 *  description and reasons are text the bot can shape. */
export type FileAsk = { text: string; detail: string | null; warning: string | null }

type Asked = {
  toolName?: string | undefined
  description?: string | undefined
  detail?: string | null | undefined
  decisionReason?: string | undefined
  blockedPath?: string | undefined
}

// Claude's own file tools, by exact name, the one key each writes to, and the word for what it
// does (Chi's wording, 2026-12-21): only Claude's approvals name a tool, and no second key may
// stand in for the path.
const TOOLS: ReadonlyMap<string, { key: string; verb: string }> = new Map([
  ['Write', { key: 'file_path', verb: 'save' }],
  ['Edit', { key: 'file_path', verb: 'edit' }],
  ['MultiEdit', { key: 'file_path', verb: 'edit' }],
  ['NotebookEdit', { key: 'notebook_path', verb: 'edit' }]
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

// Anything that could break a line, hide, reorder or pad what is shown is spelled out instead:
// controls and odd spaces, letters that draw as nothing, marks that change how a sign is drawn,
// a pile of accents, and a backslash that would make a name look already spelled out.
const UNSEEN =
  /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]|(?! )\p{Zs}|\p{Mn}{3,}|\\(?=u\{)| {2,}|^ | $/gu
const spell = (found: string): string =>
  [...found].map((each) => `\\u{${(each.codePointAt(0) ?? 0).toString(16)}}`).join('')
export const plain = (value: string): string =>
  value.replace(UNSEEN, (found) =>
    found.length > 1 && found.startsWith(' ') ? `\\u{20}×${found.length}` : spell(found)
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

// A whole path with nothing in it to work out: no ".", "..", doubled or trailing slash.
const tidy = (path: string): boolean =>
  path.startsWith('/') &&
  path
    .slice(1)
    .split('/')
    .every((step) => step !== '' && step !== '.' && step !== '..')

// The window's own word, for when Claude gives none (seen live 2026-12-21: no reason for a file in
// the temp folder). "Is not" only when that is sure from the text alone.
const ELSEWHERE = 'This file is not in this bot’s own folder.'
const UNCLEAR = 'The window can’t tell whether this file is in this bot’s own folder.'

/** Where the path is, read exactly as written and never tidied: null inside the bot's folder,
 *  else what to say. A link can still lead out of the folder: Claude's own warning is for that,
 *  when it gives one. */
function placeOf(path: string, folder: string): string | null {
  if (!tidy(path)) {
    return UNCLEAR
  }
  if (path.startsWith(`${folder}/`)) {
    return null
  }
  return fold(path).startsWith(`${fold(folder)}/`) ? UNCLEAR : ELSEWHERE
}

// A home that is not a Mac or Linux path is treated as unknown, as own-files.ts does.
const folderOf = (home: string | null | undefined): string =>
  home?.startsWith('/') ? home.replace(/\/+$/, '') : ''

/** The file as the headline names it, worked out here and never taken from Claude's description:
 *  from the bot's folder when it is plainly in it, else the whole path as written ("~" for Chi's
 *  home, which holds the bots' folders). In quotes, so a name can't read as the window's words. */
function nameOf(path: string, folder: string): string {
  if (!path) {
    return 'a file'
  }
  const mine = folder.includes('/.orca/') ? folder.slice(0, folder.indexOf('/.orca/')) : ''
  const shown =
    folder !== '' && placeOf(path, folder) === null
      ? path.slice(folder.length + 1)
      : mine !== '' && tidy(path) && path.startsWith(`${mine}/`)
        ? `~${path.slice(mine.length)}`
        : path
  const spelled = plain(clip(shown, 30, 60)).replace(/[“”]/g, spell)
  // Clipped again: a name made of hidden characters grows when spelled out.
  return `“${clip(spelled, 100, 130)}”`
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

// The same words for OpenCode's file tools, by the names it gives them.
const FREE_VERBS: ReadonlyMap<string, string> = new Map([
  ['write', 'save'],
  ['edit', 'edit'],
  ['multiedit', 'edit']
])

/** The same card for a bot on a free brain. `path`: the approval's own; `toolNames`: the running
 *  tool calls it fits. OpenCode gives no reasons, so the only warning is the window's. Null when
 *  any of them is not a file tool. */
export function freeFileAsk(
  toolNames: readonly string[],
  path: string,
  home?: string | null
): FileAsk | null {
  const verbs = new Set(toolNames.map((name) => FREE_VERBS.get(name.toLowerCase())))
  if (verbs.size === 0 || verbs.has(undefined) || !path) {
    return null
  }
  const verb = verbs.size === 1 ? [...verbs].join('') : 'save or edit'
  const folder = folderOf(home)
  return {
    text: `Wants to ${verb} ${nameOf(path, folder)}`,
    detail: line('File', path, 250, 120),
    warning: folder ? placeOf(path, folder) : null
  }
}

/** Null unless the approval is for one of Claude's file tools. `home`: the bot's own folder, when
 *  the window knows it. */
export function readFileAsk(body: Asked, home?: string | null): FileAsk | null {
  const tool = TOOLS.get(body.toolName ?? '')
  if (tool === undefined) {
    return null
  }
  const path = pathOf(body.detail, tool.key)
  const reason = text(body.decisionReason)
  const flagged = typeof body.blockedPath === 'string' ? body.blockedPath : ''
  const said = text(body.description)
  const lines = [
    // With no path to show, what Claude called it is still worth having, marked as Claude's.
    path
      ? line('File', path, 250, 120)
      : said
        ? line('Claude’s name for it', said, 250, 120)
        : null,
    reason ? line('Claude’s reason for asking', reason, 700, 250) : null,
    flagged && flagged !== path ? line('Path Claude flagged', flagged, 250, 120) : null
  ].filter((shown) => shown !== null)
  const folder = folderOf(home)
  const elsewhere = path && folder ? placeOf(path, folder) : null
  const claude = warningOf(reason, flagged !== '')
  return {
    text: `Wants to ${tool.verb} ${nameOf(path, folder)}`,
    detail: lines.length > 0 ? lines.join('\n') : null,
    // Claude's outside warning says the same thing; any other line of Claude's is said as well.
    warning:
      reason === OUTSIDE
        ? claude
        : [elsewhere, claude].filter((said) => said !== null).join(' ') || null
  }
}
