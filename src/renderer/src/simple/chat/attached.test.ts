import { beforeEach, expect, it, vi } from 'vitest'
import {
  attachPaths,
  attachPicture,
  attachedTo,
  detach,
  forgetAttachedForTests,
  takeAttached,
  messageWith,
  putBack,
  readAttached
} from './attached'

const convert = vi.hoisted(() => vi.fn())
vi.mock('../orca', async (original) => ({
  ...(await original<object>()),
  attachConvertingImages: convert
}))

beforeEach(() => {
  forgetAttachedForTests()
  convert.mockImplementation(
    async (picked: { path: string }[], { attach }: { attach: (p: object[]) => Promise<void> }) =>
      attach(picked.map((p) => ({ ...p, path: p.path.replace('.heic', '.jpg') })))
  )
})

const paths = (key: string): string[] => attachedTo(key).files.map((f) => f.path)

it('keeps each bot’s files apart, once each, until they are taken off', async () => {
  await attachPaths('a', ['/x/set list.pdf', '/x/room.png'])
  await attachPaths('a', ['/x/room.png'])
  await attachPaths('b', ['/x/other.txt'])
  expect(paths('a')).toEqual(['/x/set list.pdf', '/x/room.png'])
  detach('a', '/x/room.png')
  expect(paths('a')).toEqual(['/x/set list.pdf'])
  expect(paths('b')).toEqual(['/x/other.txt'])
})

it('turns a phone’s photo into one the bot can see', async () => {
  await attachPaths('a', ['/x/IMG_1.heic'])
  expect(attachedTo('a').files).toEqual([{ path: '/x/IMG_1.jpg', picture: true }])
})

it('is busy while a picture is being saved, and says when that failed', async () => {
  let save: (path: string | null) => void = () => undefined
  const done = attachPicture('a', () => new Promise((resolve) => (save = resolve)))
  expect(attachedTo('a').busy).toBe(true)
  save('/tmp/orca-paste-1.png')
  await done
  expect(attachedTo('a')).toMatchObject({ busy: false, problem: null })
  expect(paths('a')).toEqual(['/tmp/orca-paste-1.png'])
  await attachPicture('a', async () => null)
  expect(attachedTo('a').problem).toMatch(/couldn’t/i)
  await attachPicture('a', async () => {
    throw new Error('disk')
  })
  expect(attachedTo('a')).toMatchObject({ busy: false })
})

it('sends pictures as pictures, and names other files at the end of the message', () => {
  const files = [
    { path: '/x/set list.pdf', picture: false },
    { path: '/x/room.png', picture: true }
  ]
  expect(messageWith('Look at these', files)).toEqual({
    text: 'Look at these\n\n@"/x/set list.pdf"',
    pictures: [{ path: '/x/room.png', previewUri: '/x/room.png' }]
  })
  expect(messageWith('', files).text).toBe('@"/x/set list.pdf"')
  // A brain that can't look at pictures gets their names.
  expect(messageWith('See', files, false)).toEqual({
    text: 'See\n\n@"/x/set list.pdf" @/x/room.png',
    pictures: []
  })
  expect(messageWith('Hi', [])).toEqual({ text: 'Hi', pictures: [] })
})

it('puts back what a message that didn’t go had with it, before what was added since', async () => {
  await attachPaths('a', ['/x/1.txt'])
  const sent = takeAttached('a')
  expect(paths('a')).toEqual([])
  await attachPaths('a', ['/x/2.txt'])
  putBack('a', sent)
  expect(paths('a')).toEqual(['/x/1.txt', '/x/2.txt'])
})

it('takes a sent message apart into the words and every file', () => {
  const names = ['/x/Makefile', '/x/My folder', '/x/set list.pdf', '/x/it\'s "5".txt', '/x/a`b`.md']
  const files = names.map((path) => ({ path, picture: false }))
  for (const said of ['Look `here', '']) {
    expect(readAttached(messageWith(said, files).text)).toEqual({ text: said, paths: names })
  }
  expect(readAttached('Mail bob@x.co')).toEqual({ text: 'Mail bob@x.co', paths: [] })
})
