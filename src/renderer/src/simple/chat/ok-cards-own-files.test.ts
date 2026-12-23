import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { okCardOf } from './ok-cards'

const HOME = '/Users/chi/.orca/bots/gig-bot'
const ASK = [
  { id: 'allow', label: 'Allow', intent: 'allow_once' },
  { id: 'always', label: 'Allow for this session', intent: 'allow_always' },
  { id: 'deny', label: 'Deny', intent: 'reject_once' }
]
const prompt = (body: Record<string, unknown>): StructuredPromptItem =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only itemId and body.
  ({ itemId: 'p1', body: { kind: 'approval', options: ASK, ...body } }) as StructuredPromptItem
/** Claude's approval for a file write, as seen live: its tool, the file's name, its input. */
const write = (path: string, extra: Record<string, unknown> = {}): StructuredPromptItem =>
  prompt({
    title: 'Allow Write?',
    toolName: 'Write',
    description: path.split('/').at(-1),
    detail: JSON.stringify({ file_path: path, content: '# Gig Bot\n' }, null, 2),
    ...extra
  })
const card = (
  item: StructuredPromptItem,
  home: string | null = HOME
): ReturnType<typeof okCardOf> => okCardOf(item, [], undefined, undefined, home)

describe('a bot saving a file in its own folder', () => {
  it('may be answered for Chi, and is worded like any other file card', () => {
    // No claim that the file is the bot's own: a link could make that untrue (own-file-links.ts).
    expect(card(write(`${HOME}/SOUL.md`))).toMatchObject({
      text: 'Wants to save “SOUL.md”',
      detail: `File: ${HOME}/SOUL.md`,
      ownFile: { file: 'SOUL.md' },
      allowOnceId: 'allow'
    })
    expect(card(write(`${HOME}/MEMORY.md`))).toMatchObject({
      ownFile: { file: 'MEMORY.md' },
      allowOnceId: 'allow'
    })
    expect(card(write(`${HOME}/songs.txt`))).toMatchObject({
      ownFile: { file: 'songs.txt' },
      allowOnceId: 'allow'
    })
    expect(card(write(`${HOME}/memory/may-gigs.md`, { toolName: 'Edit' }))).toMatchObject({
      ownFile: { file: 'memory/may-gigs.md' },
      allowOnceId: 'allow'
    })
  })

  it('keeps OK and Dismiss on the card, for when the answer does not go', () => {
    expect(card(write(`${HOME}/SOUL.md`)).buttons.map((b) => b.label)).toEqual(['OK', 'Dismiss'])
  })

  it('is an ordinary card for its rules and settings, and for any file out of its home', () => {
    for (const path of [
      `${HOME}/AGENTS.md`,
      `${HOME}/CLAUDE.md`,
      `${HOME}/bot.json`,
      `${HOME}/notes`,
      `${HOME}/memory/CLAUDE.md`,
      `${HOME}/memory/../AGENTS.md`,
      '/Users/chi/.orca/bots/chief-of-staff/SOUL.md',
      '/Users/chi/Documents/SOUL.md'
    ]) {
      const made = card(write(path))
      expect(made.ownFile, path).toBeUndefined()
      expect(made.allowOnceId, path).toBeUndefined()
    }
  })

  it('is an ordinary card when the window does not know the bot’s home', () => {
    for (const home of [null, undefined]) {
      const made = okCardOf(write(`${HOME}/SOUL.md`), [], undefined, undefined, home)
      expect(made.ownFile).toBeUndefined()
      expect(made.allowOnceId).toBeUndefined()
    }
  })

  it('is an ordinary card, Chi’s to press, whenever Orca gives any reason for asking', () => {
    for (const extra of [
      { decisionReason: 'Path is outside allowed working directories' },
      { decisionReason: 'This command requires approval' },
      { decisionReason: 'Blocked by a hook' },
      { blockedPath: `${HOME}/SOUL.md` },
      { personOnly: true },
      { matchedAskRule: { source: 'userSettings', toolName: 'Write' } },
      { subject: { kind: 'plan', text: 'x' } },
      { subject: { kind: 'something-newer' } }
    ]) {
      const made = card(write(`${HOME}/SOUL.md`, extra))
      expect(made.allowOnceId, JSON.stringify(extra)).toBeUndefined()
      expect(made.ownFile, JSON.stringify(extra)).toBeUndefined()
    }
  })

  it('is an ordinary card when the approval has no allow-once', () => {
    const made = card(
      write(`${HOME}/SOUL.md`, {
        options: [
          { id: 'always', label: 'Allow for this session', intent: 'allow_always' },
          { id: 'deny', label: 'Deny', intent: 'reject_once' }
        ]
      })
    )
    expect(made.ownFile).toBeUndefined()
    expect(made.allowOnceId).toBeUndefined()
  })

  it('never reads a file write out of a command or an OpenCode approval', () => {
    const bash = prompt({
      title: 'Allow Bash?',
      toolName: 'Bash',
      detail: JSON.stringify({ command: 'rm x', file_path: `${HOME}/SOUL.md` })
    })
    expect(card(bash).ownFile).toBeUndefined()
    expect(card(bash).allowOnceId).toBeUndefined()
    // OpenCode names no tool: its title is the path, which is good enough to word a card only.
    const openCode = prompt({ title: `${HOME}/SOUL.md`, detail: null })
    const running = [{ name: 'write', input: { filePath: `${HOME}/SOUL.md` } }]
    const made = okCardOf(openCode, running, undefined, undefined, HOME)
    expect(made.ownFile).toBeUndefined()
    expect(made.allowOnceId).toBeUndefined()
  })
})
