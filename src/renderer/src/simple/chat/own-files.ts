import { READ_LATER } from '../../../../shared/simple/opencode-ask'

/** `file`: the path inside the bot's home, such as `memory/gigs.md`. */
export type OwnFileWrite = { path: string; file: string }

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
// Control characters and a backslash never belong in a file's name; a backslash is a path
// separator to some tools.
// oxlint-disable-next-line no-control-regex -- the control range is the point
const UNSAFE_IN_NAME = /[\u0000-\u001f\u007f\\]/

// What a bot is told or allowed: files and folders some brain reads as instructions or settings, wherever under
// its folder they sit, and Orca's own record of the bot.
const RULES_NAMES: ReadonlySet<string> = new Set([
  'claude.md',
  'claude.local.md',
  'agents.md',
  'agents.override.md',
  'gemini.md',
  'opencode.json',
  ...READ_LATER,
  'bot.json',
  'skill.md',
  // Folders whose files a brain loads by itself: Orca links everything in `skills/` into Claude's
  // own at each start, and a skill can say which tools it may use without asking.
  'skills',
  'commands',
  'hooks'
])

/** A folder or file name that is one plain step down: not empty, not `.` or `..`, not hidden, and
 *  not a name that holds rules. */
export const plainName = (name: string): boolean =>
  name !== '' &&
  !name.startsWith('.') &&
  !UNSAFE_IN_NAME.test(name) &&
  !RULES_NAMES.has(name.normalize('NFKD').toLowerCase())

// Only endings that are words, lists or a page to look at. Anything a program reads as code or
// settings by its name (package.json, conftest.py, a build script) would run later behind an OK for
// something harmless, like "npm test". Such names can't all be listed, so what isn't here asks.
const PLAIN_ENDING =
  /[^.]\.(?:md|markdown|txt|rtf|csv|tsv|html?|css|svg|ics|vcf|srt|vtt|lrc|log|m3u8?|cue)$/i
// Words by their ending, but a build tool runs or obeys them.
const TOOL_FILES: ReadonlySet<string> = new Set([
  'cmakelists.txt',
  'requirements.txt',
  'constraints.txt'
])
const isPlainFile = (file: string): boolean =>
  PLAIN_ENDING.test(file) &&
  !TOOL_FILES.has((file.split('/').at(-1) ?? '').normalize('NFKD').toLowerCase())

/** The file in the bot's own folder a Claude approval would create or change, or null when it is
 *  anything else or the window can't be sure (design §4, "Ordinary work without asking"). Read from
 *  facts only: the tool Orca names and its input, which Orca stores as JSON in `detail` (cut short,
 *  it no longer parses, so nothing is assumed). `home`: the bot's own folder on its computer.
 *  The path is compared as written and never tidied, so `..`, `.` and `//` all fail. A link is
 *  not seen here: own-file-links.ts checks the disk before the window answers. */
export function readOwnFileWrite(
  toolName: string | undefined,
  detail: string | null,
  home: string | null | undefined
): OwnFileWrite | null {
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
  return isPlainFile(file) && file.split('/').every(plainName) ? { path, file } : null
}
