import { expect, it } from 'vitest'
import { botRefKey, type Bot } from '../orca'
import {
  botsMatching,
  mentionAt,
  mentionable,
  namedBots,
  plainMentions,
  withoutMentions
} from './mentions'

const bots = [
  { id: 'g1', name: 'Gig Bot' },
  { id: 'g2', name: 'Gig Bot Two' },
  { id: 'w', name: 'Wedding [Music]' }
]

it('sees an @ being typed at the start of a word, spaces in the name included', () => {
  expect(mentionAt('Ask @gig b', 10)).toEqual({ start: 4, query: 'gig b' })
  expect(mentionAt('@', 1)).toEqual({ start: 0, query: '' })
  expect(mentionAt('mail me@x', 9)).toBeNull()
  expect(mentionAt('@gig\nnew line', 13)).toBeNull()
})

it('finds bots by the start of any word of their name', () => {
  expect(botsMatching(bots, 'gig').map((b) => b.id)).toEqual(['g1', 'g2'])
  expect(botsMatching(bots, 'MUS').map((b) => b.id)).toEqual(['w'])
  expect(botsMatching(bots, 'gig bot t').map((b) => b.id)).toEqual(['g2'])
  expect(botsMatching(bots.toReversed(), 'gig bot')[0]?.id).toBe('g1')
  expect(botsMatching(bots, 'gig bot please')).toEqual([])
})

it('names the bot for Orca, and shows its plain name again', () => {
  const sent = namedBots('Ask @gig bot two, then @Wedding [Music] and @Gig Bot.', bots, bots)
  expect(sent).toBe(
    'Ask [Bot: Gig Bot Two](bot:g2), then [Bot: Wedding \\[Music\\]](bot:w) and [Bot: Gig Bot](bot:g1).'
  )
  expect(plainMentions(sent)).toBe('Ask @Gig Bot Two, then @Wedding [Music] and @Gig Bot.')
})

it('leaves alone what names no bot for certain', () => {
  const text = 'a@Gig Bot, @Gig Botany, @nobody, @Gig Bot/list.md, @gig bot.com, @Gig Bot Two-old'
  expect(namedBots(text, bots, bots)).toBe(text)
  // The longer name can't be linked (paused, or two of them), and is not the shorter one.
  expect(namedBots('Ask @Gig Bot Two', bots.slice(0, 1), bots)).toBe('Ask @Gig Bot Two')
})

it('offers the others on the same computer, and neither of two with one name', () => {
  const bot = (id: string, name: string, more: object = {}): Bot =>
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture; mentionable reads only these fields.
    ({ id, name, hostId: 'local', ...more }) as Bot
  const self = bot('a', 'Me')
  const list = [
    self,
    bot('b', 'Gig'),
    bot('c', 'Twin'),
    bot('d', 'twin'),
    bot('e', 'Far', { hostId: 'ssh:x' }),
    bot('f', 'Paused', { paused: true })
  ]
  expect(mentionable(list, botRefKey(self)).map((b) => b.id)).toEqual(['b'])
})

it('takes the names out of what Chi said', () => {
  const nine = [{ id: 'n', name: 'Nine' }]
  const sent = namedBots('Ask @Nine to call', nine, nine)
  expect(withoutMentions(sent)).toBe('Ask   to call')
})
