import { expect, it } from 'vitest'
import { fileShown, listedFiles, opensInApp } from './bot-files'

const entry = (name: string, isDirectory = false) => ({ name, isDirectory, isSymlink: false })

it('lists folders first, then files, in the order a person expects', () => {
  const names = listedFiles([
    entry('song 10.md'),
    entry('Song 2.md'),
    entry('notes', true),
    entry('archive', true)
  ]).map((e) => e.name)
  expect(names).toEqual(['archive', 'notes', 'Song 2.md', 'song 10.md'])
})

it('leaves out hidden files and the ones that hold a bot’s rules', () => {
  const listed = listedFiles([
    entry('.env'),
    entry('CLAUDE.md'),
    entry('skills', true),
    entry('a.txt')
  ])
  expect(listed.map((e) => e.name)).toEqual(['a.txt'])
})

it('shows text, notes and pictures, and nothing it can’t draw', () => {
  const text = { content: '# Hi', isBinary: false }
  expect(fileShown('a.md', text)).toEqual({ kind: 'notes', text: '# Hi' })
  expect(fileShown('a.csv', text)).toEqual({ kind: 'text', text: '# Hi', cut: false })
  const picture = { content: 'AAAA', isBinary: true, isImage: true, mimeType: 'image/png' }
  expect(fileShown('a.png', picture)).toEqual({
    kind: 'picture',
    src: 'data:image/png;base64,AAAA'
  })
  // Orca marks a PDF as an image too.
  expect(fileShown('a.pdf', { ...picture, mimeType: 'application/pdf' })).toEqual({ kind: 'other' })
  expect(fileShown('a.zip', { content: '', isBinary: true })).toEqual({ kind: 'other' })
})

it('cuts a very long file, and never draws one as notes', () => {
  const shown = fileShown('a.md', { content: 'x'.repeat(300_000), isBinary: false })
  expect(shown).toEqual({ kind: 'text', text: 'x'.repeat(200_000), cut: true })
})

it('leaves out links: they can lead out of the bot’s folder', () => {
  const link = { name: 'diary.md', isDirectory: false, isSymlink: true }
  expect(listedFiles([link, { ...link, name: 'photos', isDirectory: true }])).toEqual([])
})

it('opens only what shows something, never what could run', () => {
  expect(['a.pdf', 'Set List.DOCX', 'mix.mp3'].every(opensInApp)).toBe(true)
  const risky = ['a.html', 'a.svg', 'a.command', 'a.sh', 'a.pdf.app', 'a.docm', 'pdf', 'a.webloc']
  expect(risky.filter(opensInApp)).toEqual([])
})
