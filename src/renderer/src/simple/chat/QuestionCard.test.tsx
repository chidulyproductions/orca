// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { QuestionCard } from './QuestionCard'

afterEach(cleanup)

const day = {
  id: 'q1',
  question: 'Which day?',
  multiSelect: false,
  options: [
    { id: 'fri', label: 'Friday (Recommended)', description: 'The band is free' },
    { id: 'sat', label: 'Saturday' }
  ],
  freeTextQuestionId: 'q1'
}
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })

it('sends the pressed answer once Answer is pressed, not before', () => {
  const onAnswer = vi.fn()
  render(<QuestionCard cardId="c1" questions={[day]} held={false} onAnswer={onAnswer} />)
  expect(button('Answer').disabled).toBe(true)
  fireEvent.click(screen.getByRole('radio', { name: /Saturday/ }))
  expect(onAnswer).not.toHaveBeenCalled()
  fireEvent.click(button('Answer'))
  expect(onAnswer).toHaveBeenCalledWith([{ questionId: 'q1', optionIds: ['sat'] }])
})

it('keeps a half-made answer while another chat is open, and takes his own words with Enter', () => {
  const onAnswer = vi.fn()
  const card = <QuestionCard cardId="c2" questions={[day]} held={false} onAnswer={onAnswer} />
  const first = render(card)
  const box = () => screen.getByLabelText<HTMLInputElement>('Your own answer to: Which day?')
  fireEvent.change(box(), { target: { value: 'Sunday' } })
  first.unmount()
  render(card)
  expect(box().value).toBe('Sunday')
  fireEvent.keyDown(box(), { key: 'Enter' })
  expect(onAnswer).toHaveBeenCalledWith([{ questionId: 'q1', optionIds: [], other: 'Sunday' }])
})

it('never leaves a question out on Enter; the button does, and says so', () => {
  const onAnswer = vi.fn()
  const both = [day, { ...day, id: 'q2', question: 'Which hour?', freeTextQuestionId: 'q2' }].map(
    (question) => ({ ...question, skippable: true as const })
  )
  render(<QuestionCard cardId="c3" questions={both} held={false} onAnswer={onAnswer} />)
  const box = screen.getByLabelText('Your own answer to: Which day?')
  fireEvent.change(box, { target: { value: 'Sunday' } })
  fireEvent.keyDown(box, { key: 'Enter' })
  expect(onAnswer).not.toHaveBeenCalled()
  fireEvent.click(button('Answer, skip the rest'))
  expect(onAnswer).toHaveBeenCalledTimes(1)
})
