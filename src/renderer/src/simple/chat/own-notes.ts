/** Which of its own notes a bot saves: who it is (SOUL.md), or what it remembers. */
export type OwnNotes = 'description' | 'memory'
/** `file`: the path inside the bot's home, such as `memory/gigs.md`. */
export type OwnNotesWrite = { notes: OwnNotes; path: string; file: string }

// Claude's own file tools, by their exact names. OpenCode's approval names no tool, so it never
// reads as one of these.
const WRITE_TOOLS: ReadonlySet<string> = new Set(['Write', 'Edit'])
// Everything those two tools take. Any other key is something this window doesn't know the meaning
// of (a second place to write, say), so the approval is left for Chi.
const KNOWN_KEYS: ReadonlySet<string> = new Set([
  'file_path',
  'content',
  'old_string',
  'new_string',
  'replace_all'
])
const MEMORY_FOLDER = 'memory'
// Control characters and a backslash never belong in a note's name; a backslash is a path
// separator to some tools.
// oxlint-disable-next-line no-control-regex -- the control range is the point
const UNSAFE_IN_NAME = /[\u0000-\u001f\u007f\\]/

// Claude reads a file by one of these names as instructions, wherever under its folder it sits.
const RULES_NAMES: ReadonlySet<string> = new Set(['claude.md', 'claude.local.md', 'agents.md'])

/** A folder or file name that is one plain step down: not empty, not `.` or `..`, not hidden, and
 *  not a name Claude takes rules from. */
const plainName = (name: string): boolean =>
  name !== '' &&
  !name.startsWith('.') &&
  !UNSAFE_IN_NAME.test(name) &&
  !RULES_NAMES.has(name.normalize('NFKD').toLowerCase())

function notesAt(relative: string): OwnNotes | null {
  if (relative === 'SOUL.md') {
    return 'description'
  }
  if (relative === 'MEMORY.md') {
    return 'memory'
  }
  const [folder, ...rest] = relative.split('/')
  const file = rest.at(-1)
  // AGENTS.md, CLAUDE.md and bot.json sit beside these and hold the bot's rules: never matched.
  return folder === MEMORY_FOLDER &&
    file !== undefined &&
    file.endsWith('.md') &&
    rest.every(plainName)
    ? 'memory'
    : null
}

/** The bot's own notes file a Claude approval would create or change, or null when it is anything
 *  else or the window can't be sure (design §4, "Saving its own notes without asking"). Read from
 *  facts only: the tool Orca names and its input, which Orca stores as JSON in `detail` (cut short,
 *  it no longer parses, so nothing is assumed). `home`: the bot's own folder on its computer.
 *  The path is compared as written and never tidied, so `..`, `.` and `//` all fail. A link is
 *  not seen here: notes-links.ts checks the disk before the window answers. */
export function readOwnNotesWrite(
  toolName: string | undefined,
  detail: string | null,
  home: string | null | undefined
): OwnNotesWrite | null {
  if (toolName === undefined || !WRITE_TOOLS.has(toolName) || !detail || !home) {
    return null
  }
  const root = home.replace(/\/+$/, '')
  if (!root.startsWith('/')) {
    return null
  }
  let input: unknown
  try {
    input = JSON.parse(detail)
  } catch {
    return null
  }
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return null
  }
  if (!Object.keys(input).every((key) => KNOWN_KEYS.has(key))) {
    return null
  }
  const path: unknown = Reflect.get(input, 'file_path')
  if (typeof path !== 'string' || !path.startsWith(`${root}/`)) {
    return null
  }
  const file = path.slice(root.length + 1)
  const notes = notesAt(file)
  return notes ? { notes, path, file } : null
}
