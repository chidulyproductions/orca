import { describe, expect, it } from 'vitest'
import { summaryPreview, summaryStuck } from './bot-status'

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
  it('never shows Orca’s kickoff prompt as something Chi said', () => {
    expect(summaryPreview({ latestPrompt: 'Getting set up' })).toBeNull()
    expect(
      summaryPreview({ latestPrompt: 'Orca: you were just created. Start your first-run setup.' })
    ).toBeNull()
  })
})
