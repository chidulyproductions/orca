import { beforeEach, expect, it, vi } from 'vitest'
import { attachPaths, attachedTo, forgetAttachedForTests } from './attached'
import { draftOf, forgetDraftsForTests, type Unsent } from './drafts'
import { sendWithFiles, type SendMessage } from './send-message'

vi.mock('../orca', async (original) => ({
  ...(await original<object>()),
  attachConvertingImages: async (picked: object[], { attach }: { attach: (p: object[]) => void }) =>
    attach(picked)
}))

beforeEach(() => {
  forgetAttachedForTests()
  forgetDraftsForTests()
})

const paths = (): string[] => attachedTo('a').files.map((file) => file.path)

it('sends the files once, and brings them back with the words when the message didn’t go', async () => {
  await attachPaths('a', ['/x/list.pdf', '/x/room.png'])
  let unsent: (why: Unsent) => void = () => undefined
  const send = vi.fn<SendMessage>((_text, onUnsent) => {
    unsent = onUnsent
    return true
  })
  expect(sendWithFiles('a', 'Look', { send, seesPictures: true })).toBe(true)
  expect(send.mock.calls[0]?.[0]).toBe('Look\n\n@/x/list.pdf')
  expect(send.mock.calls[0]?.[2]).toEqual([{ path: '/x/room.png', previewUri: '/x/room.png' }])
  expect(paths()).toEqual([])
  unsent('returned')
  expect(paths()).toEqual(['/x/list.pdf', '/x/room.png'])
  // His own words, without the names the window added.
  expect(draftOf('a').text).toBe('Look')
})

it('keeps the files in the box when Orca won’t take the message', async () => {
  await attachPaths('a', ['/x/list.pdf'])
  expect(sendWithFiles('a', 'Look', { send: () => false, seesPictures: true })).toBe(false)
  expect(paths()).toEqual(['/x/list.pdf'])
})

it('says so when files sent without words didn’t go', async () => {
  await attachPaths('a', ['/x/room.png'])
  let unsent: (why: Unsent) => void = () => undefined
  sendWithFiles('a', '', {
    send: (_text, onUnsent) => {
      unsent = onUnsent
      return true
    },
    seesPictures: true
  })
  unsent('unconfirmed')
  expect(paths()).toEqual(['/x/room.png'])
  expect(attachedTo('a').problem).toMatch(/may not have arrived/)
})
