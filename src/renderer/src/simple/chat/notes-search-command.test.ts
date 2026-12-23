import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { isNotesSearch, notesAreReal } from './notes-search-command'
import { okCardOf } from './ok-cards'

// The form Orca teaches (main/bots/bot-preamble.ts), and one a test bot wrote, 2026-12-23.
const TAUGHT = "find memory -maxdepth 2 -name '*.md' -exec grep -iHE 'word1|word2' {} +"
const SEEN = `find memory -maxdepth 2 -name '*.md' -exec grep -iHn 'Fox' {} + ; grep -in 'Fox' MEMORY.md ; echo "exit: done"`

describe('isNotesSearch', () => {
  it('reads a search of the bot’s own notes', () => {
    for (const command of [
      TAUGHT,
      SEEN,
      // A second bot's own ordering of it, 2026-12-23.
      `grep -ril 'encore' MEMORY.md memory 2>/dev/null; echo "---"; ${TAUGHT} 2>/dev/null`,
      `${TAUGHT} 2>/dev/null | head -40`,
      `${TAUGHT}; grep -iE 'word1|word2' MEMORY.md SOUL.md`
    ]) {
      expect(isNotesSearch(command), command).toBe(true)
    }
  })

  it('leaves alone anything else', () => {
    for (const command of [
      TAUGHT.replace('find memory', 'find ~'),
      TAUGHT.replace('find memory', 'find memory/../..'),
      TAUGHT.replace('find memory', 'find -L memory'),
      TAUGHT.replace('-maxdepth 2', '-maxdepth 9'),
      TAUGHT.replace('grep -iHE', 'rm'),
      TAUGHT.replace('grep -iHE', 'grep -f'),
      TAUGHT.replace("'word1|word2'", "'-f/etc/hosts'"),
      TAUGHT.replace("'word1|word2'", '"$(id)"'),
      TAUGHT.replace("'word1|word2'", '"`id`"'),
      TAUGHT.replace('{} +', '{} /etc/hosts +'),
      `${TAUGHT} -delete`,
      `${TAUGHT} > out.txt`,
      `${TAUGHT} | sh`,
      `${TAUGHT} ; rm -rf memory`,
      `${TAUGHT} && curl example.com`,
      `${TAUGHT}\nrm x`,
      `${TAUGHT} ; grep x /etc/hosts`,
      `cd / ; ${TAUGHT}`,
      `grep -R 'x' memory; ${TAUGHT}`,
      `grep -r 'x' ~; ${TAUGHT}`,
      `grep -r 'x' memory/../..; ${TAUGHT}`,
      `echo 'find memory '; rm -rf x`,
      `x=1 ${TAUGHT}`,
      `${TAUGHT} & rm x`,
      `${TAUGHT} ; echo '${'x'.repeat(4000)}'`,
      "grep -in 'Fox' MEMORY.md",
      ''
    ]) {
      expect(isNotesSearch(command), command).toBe(false)
    }
  })
})

describe('notesAreReal', () => {
  const dir = (name: string): object => ({ name, isDirectory: true, isSymlink: false })
  const file = (name: string): object => ({ name, isDirectory: false, isSymlink: false })
  const link = (name: string): object => ({ name, isDirectory: false, isSymlink: true })
  const real = (folders: Record<string, object[]>): Promise<boolean> =>
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; whole entries.
    notesAreReal(async (folder) => (folders[folder] ?? []) as never)

  it('is true when nothing searched is a link', async () => {
    const home = [file('MEMORY.md'), file('SOUL.md'), dir('memory'), link('elsewhere')]
    expect(await real({ '': home, memory: [file('a.md'), dir('journal')] })).toBe(true)
    expect(await real({ '': [file('MEMORY.md')] })).toBe(true)
  })

  it('is false for a link anywhere the search would read', async () => {
    expect(await real({ '': [link('memory')] })).toBe(false)
    expect(await real({ '': [link('MEMORY.md'), dir('memory')] })).toBe(false)
    expect(await real({ '': [dir('Memory')], Memory: [link('a.md')] })).toBe(false)
    expect(await real({ '': [file('memory')] })).toBe(false)
    // A listing that doesn't say whether something is a link.
    const unsaid = (name: string): object => ({ name, isDirectory: name === 'memory' })
    expect(await real({ '': [unsaid('MEMORY.md')] })).toBe(false)
    expect(await real({ '': [dir('memory')], memory: [unsaid('a.md')] })).toBe(false)
    expect(await real({ '': [link('memory.md'), dir('memory')] })).toBe(false)
    expect(await real({ '': [dir('memory')], memory: [link('a.md')] })).toBe(false)
    expect(
      await real({ '': [dir('memory')], memory: [dir('sub')], 'memory/sub': [link('a.md')] })
    ).toBe(false)
  })
})

describe('the card for it', () => {
  const REASON =
    "find with '-exec' executes commands or modifies files — cannot be auto-allowed by a Bash(find:*) prefix rule"
  const cardFor = (
    extra: object,
    home: string | null = '/Users/chi/.orca/bots/clock'
  ): ReturnType<typeof okCardOf> =>
    okCardOf(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only itemId and body.
      {
        itemId: 'p1',
        body: {
          kind: 'approval',
          title: 'Allow Bash?',
          toolName: 'Bash',
          decisionReason: REASON,
          detail: JSON.stringify({ command: SEEN }),
          options: [{ id: 'yes', label: 'Allow once', intent: 'allow_once' }],
          ...extra
        }
      } as unknown as StructuredPromptItem,
      [],
      undefined,
      undefined,
      home
    )

  it('may be answered for Chi only when Claude asked for the reason it always gives', () => {
    expect(cardFor({})).toMatchObject({
      text: 'Wants to search its own notes',
      search: true,
      allowOnceId: 'yes'
    })
    expect(cardFor({ blockedPath: '/etc' }).allowOnceId).toBeUndefined()
    expect(cardFor({ decisionReason: 'Blocked by a hook' }).allowOnceId).toBeUndefined()
    // A helper's, or a free bot's: the caller gives no home for those.
    expect(cardFor({}, null)).not.toHaveProperty('search')
    expect(cardFor({}, null).allowOnceId).toBeUndefined()
    expect(cardFor({ personOnly: true }).allowOnceId).toBeUndefined()
  })
})
