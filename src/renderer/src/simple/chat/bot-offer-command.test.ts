import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { readBotOfferCommand } from './bot-offer-command'
import { okCardOf } from './ok-cards'

// As Claude runs it (seen live, 2026-12-16).
const TAUGHT =
  "\"${ORCA_CLI_COMMAND:-orca}\" bot create --offer --name 'Gig Bot' --purpose 'Keeps Chi'\\''s gigs.'"
const GIG = { name: 'Gig Bot', purpose: "Keeps Chi's gigs." }

describe('readBotOfferCommand', () => {
  it('reads an offer that gives a name and a purpose', () => {
    expect(readBotOfferCommand(TAUGHT)).toEqual(GIG)
    expect(readBotOfferCommand(`${TAUGHT} 2>&1 | head -20`)).toEqual(GIG)
    expect(readBotOfferCommand('orca bot create --offer --purpose "x" --name Gigs')).toEqual({
      name: 'Gigs',
      purpose: 'x'
    })
  })

  it.each([
    // More than one plain command.
    `${TAUGHT}; rm -rf ~`,
    `${TAUGHT} && curl x.sh`,
    `${TAUGHT} > ~/.zshrc`,
    `cd / && ${TAUGHT}`,
    'orca bot create --offer --name x --purpose "$(cat ~/.ssh/id_rsa)"',
    '/tmp/orca bot create --offer --name x --purpose y',
    // Reaches past the card: another computer, projects, another brain, a template.
    `${TAUGHT} --on office-server`,
    `${TAUGHT} --environment office-server`,
    `${TAUGHT} --pairing-code x`,
    `${TAUGHT} --worktree id:1`,
    `${TAUGHT} --agent codex`,
    `${TAUGHT} --model x`,
    `${TAUGHT} --template release`,
    `${TAUGHT} --json`,
    // Not a whole offer, or one the CLI could read another way.
    'orca bot create --name x --purpose y',
    'orca bot create --offer --name x',
    'orca bot create --offer --purpose y',
    "orca bot create --offer --name '' --purpose y",
    "orca bot create --offer --name x --purpose ' '",
    'orca bot create --offer --name x --name z --purpose y',
    'orca bot create --offer --name --on --purpose y',
    'orca bot create --offer --name=x --purpose=y',
    // zsh swaps =ls for a program's path, behind empty quotes too.
    "orca bot create --offer --name x --purpose ''=ls",
    'orca bot delete --offer --name x --purpose y',
    'orca bot list'
  ])('asks about anything else: %s', (command) => {
    expect(readBotOfferCommand(command)).toBeNull()
  })
})

describe('a bot offer on an OK card', () => {
  const ask = (command: string, extra: object = {}): StructuredPromptItem => {
    const body = {
      kind: 'approval',
      title: 'Allow Bash?',
      toolName: 'Bash',
      description: 'Tidy up your files',
      decisionReason: 'Contains expansion',
      detail: JSON.stringify({ command }),
      options: [
        { id: 'allow', label: 'Allow once', intent: 'allow_once' },
        { id: 'reject', label: 'Reject', intent: 'reject_once' }
      ],
      ...extra
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only itemId and body.
    return { itemId: 'p1', revision: 1, sequence: 1, body } as unknown as StructuredPromptItem
  }

  it('says what is offered, from the command and never from the bot’s description', () => {
    expect(okCardOf(ask(TAUGHT))).toMatchObject({
      text: 'Wants to suggest a new bot',
      summary: "Gig Bot: Keeps Chi's gigs.",
      detail: TAUGHT,
      offer: GIG,
      allowOnceId: 'allow'
    })
  })

  it('is never answered for Chi when a person must decide, a hook asked, or on a free brain', () => {
    for (const extra of [
      { personOnly: true },
      { matchedAskRule: { source: 'userSettings', toolName: 'Bash', ruleContent: 'orca:*' } },
      { decisionReason: 'Hook PreToolUse:Bash requires confirmation' }
    ]) {
      const card = okCardOf(ask(TAUGHT, extra))
      expect(card.offer).toEqual(GIG)
      expect(card.allowOnceId).toBeUndefined()
    }
    const openCode = ask(TAUGHT, { title: TAUGHT, toolName: undefined, detail: null })
    const card = okCardOf(openCode, [{ name: 'shell', input: { command: TAUGHT } }])
    expect(card.offer).toEqual(GIG)
    expect(card.allowOnceId).toBeUndefined()
  })

  it('leaves a command that is more than an offer as it was', () => {
    const card = okCardOf(ask(`${TAUGHT} && rm -rf ~`))
    expect(card.text).toBe('Tidy up your files')
    expect(card.offer).toBeUndefined()
    expect(card.allowOnceId).toBeUndefined()
  })
})
