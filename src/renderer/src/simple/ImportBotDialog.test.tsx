// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ImportBotDialog, forgetImport } from './ImportBotDialog'

afterEach(() => {
  cleanup()
  forgetImport()
})
const shown = (onMake = vi.fn()) =>
  render(<ImportBotDialog taken={['Gig Bot']} onClose={vi.fn()} onMake={onMake} />)
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const go = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Bring it over' })

it('needs the old bot’s words and a name no other bot has', () => {
  const onMake = vi.fn()
  shown(onMake)
  expect(go().disabled).toBe(true)
  type('What your old bot answers', 'Who I am: Sage')
  type('Name of the new bot', ' gig bot ')
  expect(go().disabled).toBe(true)
  expect(screen.getByText('You already have a bot with that name.')).toBeTruthy()
  type('Name of the new bot', 'Sage')
  fireEvent.click(go())
  expect(onMake).toHaveBeenCalledWith('Sage', 'Who I am: Sage')
})

it('keeps what was pasted when it is closed and opened again', () => {
  const first = shown()
  type('What your old bot answers', 'Who I am: Sage')
  first.unmount()
  shown()
  expect(screen.getByLabelText<HTMLTextAreaElement>('What your old bot answers').value).toBe(
    'Who I am: Sage'
  )
})
