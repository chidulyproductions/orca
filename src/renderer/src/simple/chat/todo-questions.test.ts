import { expect, it } from 'vitest'
import type { BotItem } from '../orca'
import { todoAnswer, todoContext, todoQuestions, waitingForChi } from './todo-questions'

const item = (extra: object): BotItem =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; only these fields are read.
  ({
    uid: 'u',
    number: 1,
    title: 'Set list',
    status: 'needs_you',
    snoozedUntil: null,
    question: null,
    ...extra
  }) as BotItem
const reply = (label: string, recommended = false) => ({ label, recommended })
const asked = (decisions: object[]) => ({
  question: { eventId: 'e1', text: 'words', decisions }
})

it('lists what waits for Chi, oldest first, without what is put off', () => {
  const items = [
    item({ number: 3 }),
    item({ number: 1 }),
    item({ number: 2, status: 'working' }),
    item({ number: 4, snoozedUntil: 100 }),
    item({ number: 5, snoozedUntil: 10 })
  ]
  expect(waitingForChi(items, 50).map((i) => i.number)).toEqual([1, 3, 5])
})

it('asks each decision with its quick replies, and always takes his own words', () => {
  const one = item(asked([{ question: 'Which day?', replies: [reply('Fri', true), reply('Sat')] }]))
  expect(todoQuestions(one)).toMatchObject([
    {
      question: 'Which day?',
      multiSelect: false,
      freeTextQuestionId: '0',
      options: [{ id: 'Fri', label: 'Fri (Recommended)' }, { id: 'Sat' }]
    }
  ])
  expect(todoAnswer(one, [{ questionId: '0', optionIds: ['Sat'] }])).toBe('Sat')
  expect(todoAnswer(one, [{ questionId: '0', optionIds: [], other: 'Sunday' }])).toBe(
    'Which day? → Sunday'
  )
})

it('names each question in the answer when there are several', () => {
  const two = item(
    asked([
      { question: 'Which day?', replies: [reply('Fri'), reply('Sat')] },
      { question: 'Which songs?', multi: true, replies: [reply('A'), reply('B')] }
    ])
  )
  const answers = [
    { questionId: '0', optionIds: ['Fri'] },
    { questionId: '1', optionIds: ['B', 'A'], other: 'a waltz' }
  ]
  expect(todoAnswer(two, answers)).toBe('Which day? → Fri\nWhich songs? → A, B, a waltz')
})

it('takes his words where the to-do only says something, or nothing', () => {
  const told = item({ question: { eventId: 'e1', text: 'I need the venue’s address.' } })
  expect(todoQuestions(told)[0]).toMatchObject({
    question: 'I need the venue’s address.',
    options: []
  })
  expect(todoAnswer(told, [{ questionId: '0', optionIds: [], other: '12 Main St' }])).toBe(
    '12 Main St'
  )
  expect(todoQuestions(item({}))[0]?.question).toBe('Set list')
})

it('shows what the bot says before its decisions', () => {
  const says = (text: string, decisions: object[]) =>
    todoContext(item({ question: { eventId: 'e1', text, decisions } }))
  const book = { question: 'Book it?', replies: [reply('Yes')] }
  expect(says('The deposit is $900.\n\nBook it?\n   - Yes', [book])).toBe('The deposit is $900.')
  expect(
    says('Two things.\n\n1. Book it?\n   - Yes\n\n2. When?', [
      book,
      { question: 'When?', replies: [] }
    ])
  ).toBe('Two things.')
  expect(says('Book it?\n   - Yes', [book])).toBeNull()
  expect(says('Just words', [])).toBeNull()
})
