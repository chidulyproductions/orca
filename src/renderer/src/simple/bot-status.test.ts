import { describe, expect, it } from 'vitest'
import { summaryPreview, summaryStuck } from './bot-status'
import {
  AGENT_SESSION_RESTART_CONTINUATION_MESSAGE,
  AGENT_SESSION_RESTART_WORK_CONTINUATION_MESSAGE
} from './orca'

describe('summaryStuck', () => {
  it('is false with no summary or a clean one', () => {
    expect(summaryStuck(undefined)).toBe(false)
    expect(summaryStuck({ turnOutcome: 'success' })).toBe(false)
    expect(summaryStuck({})).toBe(false)
  })
  it('is true when the last turn failed', () => {
    expect(summaryStuck({ turnOutcome: 'failure' })).toBe(true)
  })
  it('is true when a free brain hit its limit', () => {
    expect(summaryStuck({ usageLimitContinue: {} })).toBe(true)
  })
  it('ignores cancelled turns, which are Chi pressing stop', () => {
    expect(summaryStuck({ turnOutcome: 'cancellation' })).toBe(false)
  })
})

describe('summaryPreview', () => {
  it('prefers the bot reply', () => {
    expect(summaryPreview({ lastAssistantMessage: 'All done.', latestPrompt: 'do it' })).toBe(
      'All done.'
    )
  })
  it('falls back to "You: <prompt>" when there is no reply yet', () => {
    expect(summaryPreview({ latestPrompt: 'do it' })).toBe('You: do it')
    expect(summaryPreview({ lastAssistantMessage: '  ', latestPrompt: 'do it' })).toBe('You: do it')
  })
  it('collapses whitespace to one line', () => {
    expect(summaryPreview({ lastAssistantMessage: 'a\n\nb   c' })).toBe('a b c')
  })
  it('never shows a brain-switch recap as something Chi said', () => {
    expect(
      summaryPreview({
        latestPrompt:
          'I’ve switched this bot’s brain from Claude to DeepSeek. Here’s where we were: Me: hi'
      })
    ).toBe('Switched to a new brain')
    expect(
      summaryPreview({
        latestPrompt: 'I’m moving this over from DeepSeek, which ran out for today. Here’s where'
      })
    ).toBe('Switched to a new brain')
  })
  it('never shows Orca’s restart note as something Chi said, cut short or not', () => {
    for (const latestPrompt of [
      AGENT_SESSION_RESTART_WORK_CONTINUATION_MESSAGE,
      AGENT_SESSION_RESTART_CONTINUATION_MESSAGE.slice(0, 80)
    ]) {
      expect(summaryPreview({ latestPrompt })).toBe('Picking up after a restart')
    }
    const asked = `${AGENT_SESSION_RESTART_CONTINUATION_MESSAGE} What does this mean?`
    expect(summaryPreview({ latestPrompt: asked })).toMatch(/^You: /)
  })
  it('is null with nothing to show', () => {
    expect(summaryPreview(undefined)).toBeNull()
    expect(summaryPreview({ latestPrompt: '' })).toBeNull()
  })
  it('shows plain words, not markdown', () => {
    expect(summaryPreview({ lastAssistantMessage: 'I added **apples** and __pears__.' })).toBe(
      'I added apples and pears.'
    )
    expect(summaryPreview({ lastAssistantMessage: 'Saved `harness-note.txt`.' })).toBe(
      'Saved harness-note.txt.'
    )
    expect(
      summaryPreview({
        lastAssistantMessage: 'Your checklist:\n- Confirm load-in\n* Pack cables\n1. Soundcheck'
      })
    ).toBe('Your checklist: Confirm load-in Pack cables Soundcheck')
    expect(
      summaryPreview({
        lastAssistantMessage: 'See [the venue page](https://example.com/v) for times.'
      })
    ).toBe('See the venue page for times.')
  })
  it('drops list dashes from a reply Orca has already flattened to one line', () => {
    // Orca's status summary collapses newlines, so the markers arrive mid-line (seen live).
    expect(summaryPreview({ lastAssistantMessage: '**Fruit list** - apples - pears' })).toBe(
      'Fruit list · apples · pears'
    )
    expect(summaryPreview({ lastAssistantMessage: '- one * two + three' })).toBe(
      'one · two · three'
    )
  })
  it('never shows mail from another bot as something Chi said', () => {
    // Orca's summary flattens the mail envelope onto one line (seen live, 2026-12-14).
    const mail =
      '──── From: ORCA_SESSION_ID:ACC27845-C92D-4D45-ADF5-D288CC718295 (orca_session_id:acc27845-c92d-4d45-adf5-d288cc718295) (question) ──── Subject: What is 2 plus 2? Reply with just the number. [Payload: {"botRequest":{"from":"Harness Test Sender"}}] [Reply: orca-dev orchestration reply --id msg_1 --body \'...\'] ────────'
    expect(summaryPreview({ latestPrompt: mail })).toBe(
      'From another bot: What is 2 plus 2? Reply with just the number.'
    )
    // Cut short by the summary, mid-note (seen live).
    expect(
      summaryPreview({
        latestPrompt: '──── From: X (x) (question) ──── Subject: What is 3 plus 3? [Payload:'
      })
    ).toBe('From another bot: What is 3 plus 3?')
    // Several mails in one notice (seen live).
    expect(
      summaryPreview({
        latestPrompt:
          '[Orca: 2 messages, oldest first; a later message from the same sender may supersede an earlier one.] ──── From: ORCA_SESSION_ID:90CD (orca_session_id:90cd) (status) ──── Subject: Waiting [Payload: {}] ──── From: ORCA_SESSION_ID:90CD (orca_session_id:90cd) (question) ──── Subject: 6'
      })
    ).toBe('From another bot: Waiting')
    expect(summaryPreview({ latestPrompt: '──── From: X (x) (status) ──── Subject:' })).toBe(
      'From another bot'
    )
  })
  it('never shows Orca’s NO_REPLY marker as the bot’s last words', () => {
    expect(summaryPreview({ lastAssistantMessage: 'NO_REPLY', latestPrompt: 'do it' })).toBe(
      'You: do it'
    )
    expect(summaryPreview({ lastAssistantMessage: 'NO_REPLY' })).toBeNull()
  })
  it('never shows Orca’s kickoff prompt as something Chi said', () => {
    expect(summaryPreview({ latestPrompt: 'Getting set up' })).toBeNull()
    expect(
      summaryPreview({ latestPrompt: 'Orca: you were just created. Start your first-run setup.' })
    ).toBeNull()
  })
})
