import { describe, expect, it } from 'vitest'
import type { StructuredPromptItem } from '../orca'
import { okCardOf } from './ok-cards'

const prompt = (body: Record<string, unknown>): StructuredPromptItem =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; okCardOf reads only itemId and body.
  ({ itemId: 'p1', revision: 1, sequence: 1, body }) as unknown as StructuredPromptItem

const ASK = [
  { id: 'allow-once', label: 'Allow once', intent: 'allow_once' },
  { id: 'allow-always', label: 'Allow always', intent: 'allow_always' },
  { id: 'reject-once', label: 'Reject', intent: 'reject_once' }
]

const FALLBACK_TEXT = "This bot asked something the simple window can't show yet."

describe('okCardOf', () => {
  it('turns an approval into plain words with OK and Change, never "Allow always"', () => {
    const card = okCardOf(
      prompt({
        kind: 'approval',
        title: 'rm -rf ~/x',
        description: 'Delete the x folder',
        options: ASK
      })
    )
    expect(card).toEqual({
      id: 'p1',
      text: 'Delete the x folder',
      detail: 'rm -rf ~/x',
      buttons: [
        { optionId: 'allow-once', label: 'OK', primary: true },
        { optionId: 'reject-once', label: 'Change', primary: false }
      ]
    })
  })

  it('falls back to a plain sentence when the approval only has a raw command', () => {
    const card = okCardOf(prompt({ kind: 'approval', title: 'mkdir -p a && cd a', options: ASK }))
    expect(card.text).toBe('Wants to run something on your Mac')
    expect(card.detail).toBe('mkdir -p a && cd a')
  })

  it('uses displayName before the raw title', () => {
    const card = okCardOf(
      prompt({ kind: 'approval', title: 'x', displayName: 'Send an email', options: ASK })
    )
    expect(card.text).toBe('Send an email')
  })

  it('shows a question with its own option labels, first one primary', () => {
    const card = okCardOf(
      prompt({
        kind: 'question',
        question: 'Which folder?',
        options: [
          { id: 'a', label: 'Gigs' },
          { id: 'b', label: 'Taxes' }
        ]
      })
    )
    expect(card).toEqual({
      id: 'p1',
      text: 'Which folder?',
      detail: null,
      buttons: [
        { optionId: 'a', label: 'Gigs', primary: true },
        { optionId: 'b', label: 'Taxes', primary: false }
      ]
    })
  })

  it('keeps an approval without the usual intents answerable with its own labels', () => {
    const card = okCardOf(
      prompt({ kind: 'approval', title: 't', options: [{ id: 'go', label: 'Proceed' }] })
    )
    expect(card.buttons).toEqual([{ optionId: 'go', label: 'Proceed', primary: true }])
  })

  it('never drops a prompt with no options: it becomes an open-Advanced card', () => {
    expect(okCardOf(prompt({ kind: 'approval', title: 't', options: [] }))).toEqual({
      id: 'p1',
      text: FALLBACK_TEXT,
      detail: 't',
      buttons: [],
      openAdvanced: true
    })
  })

  it('never drops a grouped-questions prompt: it becomes an open-Advanced card', () => {
    const card = okCardOf(
      prompt({
        kind: 'question',
        question: 'A few things',
        options: [{ id: 'a', label: 'A' }],
        questions: [{ id: 'q1', question: 'One?' }]
      })
    )
    expect(card).toEqual({
      id: 'p1',
      text: FALLBACK_TEXT,
      detail: 'A few things',
      buttons: [],
      openAdvanced: true
    })
  })
})
