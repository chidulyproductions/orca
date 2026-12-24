// @vitest-environment happy-dom
import type * as Drafts from './drafts'
import { beforeEach, expect, it, vi } from 'vitest'

/** The box as a freshly started window finds it. */
const afterRestart = async (): Promise<typeof Drafts> => {
  vi.resetModules()
  return import('./drafts')
}

beforeEach(() => localStorage.clear())

it('finds unsent words again after a restart, each bot its own', async () => {
  const before = await afterRestart()
  before.setDraft('local\u0000a', 'half a thou')
  before.giveBack('local\u0000b', 'Are you there?', 'unconfirmed')
  const after = await afterRestart()
  expect(after.draftOf('local\u0000a')).toEqual({ text: 'half a thou', unsent: null })
  expect(after.draftOf('local\u0000b')).toEqual({ text: 'Are you there?', unsent: 'unconfirmed' })
})

it('keeps nothing once the box is empty', async () => {
  const before = await afterRestart()
  before.setDraft('a', 'sent now')
  before.setDraft('a', '')
  expect((await afterRestart()).draftOf('a').text).toBe('')
  expect(localStorage.length).toBe(0)
})

it('keeps the words in the box when they can’t be saved, and no older ones in their place', async () => {
  const { setDraft, draftOf } = await afterRestart()
  setDraft('a', 'short')
  setDraft('a', 'x'.repeat(200_000))
  expect(draftOf('a').text).toHaveLength(200_000)
  expect((await afterRestart()).draftOf('a').text).toBe('')
})

it('leaves out what it can’t read', async () => {
  localStorage.setItem('simple-shell:draft:v1:a', '{"text":')
  localStorage.setItem('simple-shell:draft:v1:b', '{"text":5}')
  localStorage.setItem('simple-shell:draft:v1:c', '{"text":"hi","unsent":"toString"}')
  const { draftOf } = await afterRestart()
  expect([draftOf('a').text, draftOf('b').text]).toEqual(['', ''])
  expect(draftOf('c')).toEqual({ text: 'hi', unsent: null })
})
