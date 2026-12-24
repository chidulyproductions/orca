import { describe, expect, it } from 'vitest'
import { answersOf, pickOption, typeOther } from './question-picks'

const option = (id: string) => ({ id, label: id })
const one = {
  id: 'q1',
  question: 'Which day?',
  multiSelect: false,
  options: [option('fri'), option('sat')],
  freeTextQuestionId: 'q1'
}
const many = {
  ...one,
  id: 'q2',
  question: 'Which songs?',
  multiSelect: true,
  freeTextQuestionId: 'q2'
}

const said = (...given: Parameters<typeof answersOf>) => answersOf(...given)?.answers

describe('answering a question', () => {
  it('keeps one answer where one is asked for: the last press or his words', () => {
    let picks = pickOption({}, one, 'fri')
    picks = pickOption(picks, one, 'sat')
    expect(said([one], picks)).toEqual([{ questionId: 'q1', optionIds: ['sat'] }])
    picks = typeOther(picks, one, 'Sunday')
    expect(said([one], picks)).toEqual([{ questionId: 'q1', optionIds: [], other: 'Sunday' }])
    picks = pickOption(picks, one, 'fri')
    expect(said([one], picks)).toEqual([{ questionId: 'q1', optionIds: ['fri'] }])
  })
  it('takes several where several are asked for, with his words beside them', () => {
    let picks = pickOption(pickOption({}, many, 'fri'), many, 'sat')
    picks = typeOther(picks, many, 'and a slow one')
    expect(said([many], picks)).toEqual([
      { questionId: 'q2', optionIds: ['fri', 'sat'], other: 'and a slow one' }
    ])
    expect(said([many], pickOption(picks, many, 'fri'))?.[0]?.optionIds).toEqual(['sat'])
  })
  it('has no answer until every question has one', () => {
    const picks = pickOption({}, one, 'fri')
    expect(answersOf([one, many], picks)).toBeNull()
    expect(said([one, many], pickOption(picks, many, 'sat'))).toHaveLength(2)
    expect(answersOf([one], typeOther({}, one, '   '))).toBeNull()
  })
  it('says how many a bot that can do without would not get', () => {
    // As Claude asks them.
    const both = [one, many].map((q) => ({ ...q, skippable: true as const }))
    const picks = pickOption({}, one, 'fri')
    expect(answersOf(both, {})).toBeNull()
    expect(answersOf(both, picks)?.skips).toBe(1)
    expect(answersOf(both, pickOption(picks, many, 'sat'))?.skips).toBe(0)
  })
  it('starts a form field with the words it came with, and sends a blank only where one is taken', () => {
    const field = { id: 'f', question: 'Branch?', multiSelect: false, options: [] }
    const typed = { ...field, freeTextQuestionId: 'f' }
    const main = { ...typed, freeTextInput: { initialValue: 'main' } }
    expect(said([main], {})).toEqual([{ questionId: 'f', optionIds: [], other: 'main' }])
    expect(said([typed], typeOther({}, typed, ' 2026-12-24 '))?.[0]?.other).toBe('2026-12-24')
    expect(said([typed], {})).toBeUndefined()
    const blank = { ...typed, freeTextInput: { allowEmpty: true } }
    expect(answersOf([blank], {})).toEqual({
      answers: [{ questionId: 'f', optionIds: [], other: '' }],
      skips: 0
    })
  })
})
