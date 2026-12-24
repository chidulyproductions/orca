// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => {
  localStorage.clear()
  vi.resetModules()
})
// A fresh copy is what a reload or a restart leaves: only what was saved.
const opened = () => import('./answered-requests')

it('remembers over a reload that a request was answered, and by which card', async () => {
  const before = await opened()
  before.noteRequestAnswered('s1', 'm1', 'card-1')
  vi.resetModules()
  const after = await opened()
  expect(after.mayAnswerRequest('s1', 'm1', 'card-2')).toBe(false)
  expect(after.mayAnswerRequest('s1', 'm1', 'card-1')).toBe(true)
  expect(after.mayAnswerRequest('s2', 'm1', 'card-2')).toBe(true)
})

it('forgets only the oldest, once there are very many', async () => {
  const { MOST_KEPT, mayAnswerRequest, noteRequestAnswered } = await opened()
  for (let n = 0; n <= MOST_KEPT; n++) {
    noteRequestAnswered('s1', `m${n}`, 'card')
  }
  expect(mayAnswerRequest('s1', 'm0', 'other')).toBe(true)
  expect(mayAnswerRequest('s1', 'm1', 'other')).toBe(false)
  expect(mayAnswerRequest('s1', `m${MOST_KEPT}`, 'other')).toBe(false)
})

it('still counts an answer that can’t be saved, and stops nothing', async () => {
  const { mayAnswerRequest, noteRequestAnswered } = await opened()
  const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('QuotaExceededError')
  })
  const said = vi.spyOn(console, 'warn').mockImplementation(() => {})
  expect(() => noteRequestAnswered('s1', 'm1', 'card-1')).not.toThrow()
  expect(mayAnswerRequest('s1', 'm1', 'card-2')).toBe(false)
  full.mockRestore()
  said.mockRestore()
})

it('starts empty from anything unreadable', async () => {
  localStorage.setItem('simple-shell:answered:v1', '{"not":"a list"')
  const { mayAnswerRequest } = await opened()
  expect(mayAnswerRequest('s1', 'm1', 'card')).toBe(true)
})
