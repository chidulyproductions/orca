import { beforeEach, expect, it } from 'vitest'
import { answering, forgetAnsweringForTests, readReply, setAnswering, withReply } from './reply'

beforeEach(forgetAnsweringForTests)

it('puts what is answered above the words, and takes the two apart again', () => {
  const sent = withReply('Yes, that one', 'Shall I book\nthe *late* slot?')
  expect(sent).toBe('> Shall I book the *late* slot?\n\nYes, that one')
  expect(readReply(sent)).toEqual({ quote: 'Shall I book the *late* slot?', text: 'Yes, that one' })
})

it('keeps a long message short, and whole letters whole', () => {
  const { quote } = readReply(withReply('Ok', '🎵'.repeat(500)))
  expect(quote).toBe(`${'🎵'.repeat(200)}…`)
})

it('never lets the answered words name a file: they would go to the bot as one of Chi’s', () => {
  expect(withReply('Ok', 'See @/x/list.pdf and @"/y z/a.pdf", or mail a@b.com')).toBe(
    '> See /x/list.pdf and "/y z/a.pdf", or mail a@b.com\n\nOk'
  )
})

it.each([
  ['see @notes.md', 'see notes.md'],
  ['@@/etc/passwd and @@"/x y"', '/etc/passwd and "/x y"'],
  ['mail a@@b/c', 'mail ab/c'],
  ['ask [Bot: Gig \\[A\\]](bot:abc) or [Bot: B](bot-chat:b/1)', 'ask Gig \\[A\\] or B'],
  ['odd](@bot:abc) one', 'odd] (bot:abc) one']
])('takes the meaning Orca gives a sign out of %s', (message, quote) => {
  expect(withReply('Ok', message)).toBe(`> ${quote}\n\nOk`)
})

it('leaves every other message as it is', () => {
  for (const text of ['Hello', '> two\n> lines\n\nmine', 'a\n\n> b\n\nc', '']) {
    expect(readReply(text)).toEqual({ quote: null, text })
  }
})

it('can stand over files alone', () => {
  expect(withReply('', 'Which photo?')).toBe('> Which photo?')
  expect(readReply('> Which photo?')).toEqual({ quote: 'Which photo?', text: '' })
})

it('answers one message at a time, in each chat its own', () => {
  setAnswering('a', 'first')
  setAnswering('a', 'second')
  expect([answering('a'), answering('b')]).toEqual(['second', null])
  setAnswering('a', null)
  expect(answering('a')).toBeNull()
})
