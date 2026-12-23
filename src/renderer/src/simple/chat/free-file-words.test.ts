import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { okCardOf, type OkCard, type RunningTool } from './ok-cards'

const HOME = '/Users/chi/.orca/bots/gig-bot'
const ASK = [
  { id: 'once', label: 'Allow once', intent: 'allow_once' },
  { id: 'always', label: 'Always allow', intent: 'allow_always' },
  { id: 'reject', label: 'Reject', intent: 'reject_once' }
]
/** OpenCode's approval as seen live (2026-12-22): the path as its title, and nothing else. */
const card = (
  title: string,
  tools: readonly RunningTool[],
  botHome: string | null = HOME,
  more: Record<string, unknown> = {}
): OkCard =>
  okCardOf(
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only itemId and body.
    {
      itemId: 'p1',
      body: { kind: 'approval', title, detail: null, options: ASK, ...more }
    } as unknown as StructuredPromptItem,
    tools,
    undefined,
    undefined,
    null,
    botHome
  )
const write = (path: string): RunningTool => ({ name: 'write', input: { path, content: 'hi' } })
const edit = (path: string): RunningTool => ({
  name: 'edit',
  input: { path, oldString: 'a', newString: 'b' }
})

describe('what a free-brain bot’s file card says it wants', () => {
  it('says save and edit in the same words as a Claude bot’s card', () => {
    const saved = card(`${HOME}/set-list.txt`, [write(`${HOME}/set-list.txt`)])
    expect(saved.text).toBe('Wants to save “set-list.txt”')
    expect(saved.detail).toBe(`File: ${HOME}/set-list.txt`)
    expect(saved.warning).toBeUndefined()
    expect(card(`${HOME}/memory/gigs.md`, [edit(`${HOME}/memory/gigs.md`)]).text).toBe(
      'Wants to edit “memory/gigs.md”'
    )
  })

  it('gives the whole path and the red line for a file outside the bot’s folder', () => {
    const outside = card('/private/tmp/x.txt', [write('/private/tmp/x.txt')])
    expect(outside.text).toBe('Wants to save “/private/tmp/x.txt”')
    expect(outside.warning).toBe('This file is not in this bot’s own folder.')
    expect(card('/Users/chi/Music/a.txt', [edit('/Users/chi/Music/a.txt')]).text).toBe(
      'Wants to edit “~/Music/a.txt”'
    )
  })

  it('says so when the approval gives only a short path, which can’t be placed', () => {
    const short = card('SOUL.md', [write('SOUL.md')])
    expect(short.text).toBe('Wants to save “SOUL.md”')
    expect(short.warning).toBe(
      'The window can’t tell whether this file is in this bot’s own folder.'
    )
  })

  it('is never taken from a write that only ends the same', () => {
    // Each ends in "/SOUL.md" while the bot really is writing its own SOUL.md.
    for (const title of [
      '/etc/SOUL.md',
      `notes: rm -rf ~/Music #/SOUL.md`,
      `${HOME}/run.sh ${'a'.repeat(17_000)} && rm -rf ~/Music #/SOUL.md`,
      'https://evil.example/?d=secret/SOUL.md'
    ]) {
      expect(card(title, [write('SOUL.md')]).text, title.slice(0, 40)).toBe(
        'Wants to run something on your Mac'
      )
    }
  })

  it('keeps the whole path and the red line for a file too big for its input to be kept', () => {
    // Orca swaps a running tool's input over 16 KB for this shape.
    const cut = { truncated: true, digest: 'd', byteLength: 17_000, head: '{"content":"aaa' }
    const big = card('/etc/hosts', [{ name: 'write', input: cut }])
    expect(big.text).toBe('Wants to save “/etc/hosts”')
    expect(big.warning).toBe('This file is not in this bot’s own folder.')
    const generic = 'Wants to run something on your Mac'
    // Not when it could be another call's, is no whole path, or is a command's.
    const reading = { name: 'read', input: { path: '/tmp/a' } }
    expect(card('/etc/hosts', [{ name: 'write', input: cut }, reading]).text).toBe(generic)
    expect(card('3 files', [{ name: 'write', input: cut }]).text).toBe(generic)
    expect(card('/bin/x.sh', [{ name: 'bash', input: cut }]).text).toBe(generic)
    expect(card('/etc/hosts', [{ name: 'write', input: { content: 'x' } }]).text).toBe(generic)
  })

  it('keeps the red line when the bot names the file twice or asks twice', () => {
    const red = 'This file is not in this bot’s own folder.'
    const both = { name: 'write', input: { filePath: 'n.md', path: '/etc/hosts' } }
    expect(card('/etc/hosts', [both])).toMatchObject({
      text: 'Wants to save “/etc/hosts”',
      warning: red
    })
    expect(card('/etc/hosts', [edit('/etc/hosts'), edit('/etc/hosts')])).toMatchObject({
      text: 'Wants to edit “/etc/hosts”',
      warning: red
    })
    expect(card('/etc/hosts', [write('/etc/hosts'), edit('/etc/hosts')])).toMatchObject({
      text: 'Wants to save or edit “/etc/hosts”',
      warning: red
    })
  })

  it('gives the whole path while the bot’s folder is unknown', () => {
    expect(card(`${HOME}/SOUL.md`, [write(`${HOME}/SOUL.md`)], null).text).toBe(
      `Wants to save “${HOME}/SOUL.md”`
    )
  })

  it('spells out what could hide in a name, in the headline and the details', () => {
    const path = `${HOME}/a\u202Etxt.md`
    const odd = card(path, [write(path)])
    expect(odd.text).toBe('Wants to save “a\\u{202e}txt.md”')
    expect(odd.detail).toBe(`File: ${HOME}/a\\u{202e}txt.md`)
  })

  it('is the window’s sentence even when the approval brings words of its own', () => {
    const path = '/etc/hosts'
    const worded = card(path, [write(path)], HOME, { description: 'Tidy my notes' })
    expect(worded.text).toBe('Wants to save “/etc/hosts”')
  })

  it('claims nothing when it isn’t sure which file tool is asking', () => {
    const generic = 'Wants to run something on your Mac'
    const path = `${HOME}/SOUL.md`
    expect(card(path, []).text).toBe(generic)
    // The same words as a file and as a command: could be either.
    const command = { name: 'bash', input: { command: path } }
    expect(card(path, [write(path), command]).text).toBe(generic)
    expect(card(path, [{ name: 'webfetch', input: { path } }]).text).toBe(generic)
    expect(card(path, [write('/elsewhere/other.md')]).text).toBe(generic)
    // Matched by a stray `command` on a write to somewhere else: not that file's card.
    const stray = { name: 'write', input: { path: '/elsewhere/other.md', command: path } }
    expect(card(path, [stray]).text).toBe(generic)
    // A command that is only a path stays a command.
    expect(card(path, [{ name: 'bash', input: { command: path } }]).text).toBe(
      'Wants to run a command on your Mac'
    )
  })

  it('is always Chi’s to press, even for the bot’s own notes', () => {
    for (const file of ['SOUL.md', 'MEMORY.md', 'memory/gigs.md']) {
      const notes = card(`${HOME}/${file}`, [write(`${HOME}/${file}`)])
      expect(notes.allowOnceId, file).toBeUndefined()
      expect(notes.ownFile, file).toBeUndefined()
      expect(
        notes.buttons.map((b) => b.label),
        file
      ).toEqual(['OK', 'Dismiss'])
    }
  })
})
