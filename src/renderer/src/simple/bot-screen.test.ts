import { expect, it } from 'vitest'
import { pageName, pageToShow, showsOwnFiles } from './bot-screen'

const page = (id: string, createdAt: number) => ({ id, createdAt })

it('shows the newest page until Chi picks one, and again once that one is closed', () => {
  const pages = [page('a', 1), page('b', 3), page('c', 2)]
  expect(pageToShow(pages, null)?.id).toBe('b')
  expect(pageToShow(pages, 'c')?.id).toBe('c')
  expect(pageToShow(pages, 'gone')?.id).toBe('b')
  expect(pageToShow([], null)).toBeNull()
})

it('knows a page made of files on this Mac from a site', () => {
  const at = (url: string) => showsOwnFiles([{ url: 'https://example.com/' }, { url }])
  for (const url of [
    'file:///Users/chi/.orca/bots/gig/report.html',
    'http://localhost:8000/',
    'http://localtest.me:8000/',
    'http://127.0.0.1.nip.io:3000/',
    'http://127.0.0.1:8000/x',
    'http://[::1]:3000/',
    'http://studio.local/',
    'http://imac/',
    'data:text/html,hi',
    'orca-preview://x/y'
  ]) {
    expect(at(url), url).toBe(true)
  }
  for (const url of ['https://example.org/a', 'http://sub.example.co.uk/', 'about:blank', '']) {
    expect(at(url), url).toBe(false)
  }
})

it('names a page by its title, or its site while it has none', () => {
  expect(pageName({ title: 'Example Domain', url: 'https://example.com/' })).toBe('Example Domain')
  expect(pageName({ title: '', url: 'https://example.com/a' })).toBe('example.com')
  expect(pageName({ title: 'https://example.com/', url: 'https://example.com/' })).toBe(
    'example.com'
  )
  expect(pageName({ title: '', url: 'about:blank' })).toBe('New page')
})
