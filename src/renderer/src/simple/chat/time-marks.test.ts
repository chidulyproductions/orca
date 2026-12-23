import { describe, expect, it } from 'vitest'
import { chatMarks, timeLabel } from './time-marks'

const at = (day: number, hour: number, minute = 0): number =>
  new Date(2026, 11, day, hour, minute).getTime()
const time = (ms: number): string => new Date(ms).toLocaleTimeString([], { timeStyle: 'short' })

describe('timeLabel', () => {
  it('says the day the way people do', () => {
    const now = at(23, 15)
    expect(timeLabel(at(23, 0, 5), now)).toBe(`Today ${time(at(23, 0, 5))}`)
    expect(timeLabel(at(22, 23, 59), now)).toBe(`Yesterday ${time(at(22, 23, 59))}`)
    const weekday = new Date(at(18, 9)).toLocaleDateString([], { weekday: 'long' })
    expect(timeLabel(at(18, 9), now)).toBe(`${weekday} ${time(at(18, 9))}`)
    expect(timeLabel(at(10, 9), now)).not.toContain('2026')
    expect(timeLabel(new Date(2025, 5, 1, 9).getTime(), now)).toContain('2025')
  })
})

describe('chatMarks', () => {
  const message = (id: string, timestamp: number | null) => ({ id, timestamp })

  it('marks the start, a new day and an hour’s silence', () => {
    const messages = [
      message('a', at(22, 23, 50)),
      message('b', at(23, 0, 10)),
      message('c', at(23, 0, 40)),
      message('d', at(23, 1, 40)),
      message('e', null)
    ]
    const items = messages.map(({ id }) => ({ kind: 'from-bot', id }))
    expect([...chatMarks(items, messages, { from: null, to: 0 }).times.keys()]).toEqual([
      'a',
      'b',
      'd'
    ])
  })

  it('counts the silence from the last words in a bubble, not its first', () => {
    const messages = [message('a', at(23, 14)), message('b', at(23, 15, 11))]
    const items = [
      { kind: 'from-bot', id: 'a', until: at(23, 15, 10) },
      { kind: 'from-me', id: 'b' }
    ]
    expect([...chatMarks(items, messages, { from: null, to: 0 }).times.keys()]).toEqual(['a'])
  })

  it('finds the time of a row that is part of a message, and skips rows without one', () => {
    const items = [
      { kind: 'working' },
      { kind: 'notes', id: 'x:1:0:notes:0' },
      { kind: 'z', id: 'q' }
    ]
    const { times } = chatMarks(items, [message('x:1', at(23, 9))], {
      from: null,
      to: 0
    })
    expect([...times]).toEqual([['x:1:0:notes:0', at(23, 9)]])
  })

  it('puts “New” above the first thing that came after Chi left, never above his own words', () => {
    const messages = [
      message('a', at(23, 9)),
      message('mine', at(23, 11)),
      message('b', at(23, 12)),
      message('c', at(23, 13))
    ]
    const items = messages.map(({ id }) => ({ kind: id === 'mine' ? 'from-me' : 'from-bot', id }))
    const newFrom = (from: number | null, to = at(23, 20)): string | null =>
      chatMarks(items, messages, { from, to }).newFrom
    expect(newFrom(at(23, 10))).toBe('b')
    expect(newFrom(at(23, 14))).toBeNull()
    expect(newFrom(null)).toBeNull()
    // Answers that came while the chat was open were seen as they came.
    expect(newFrom(at(23, 10), at(23, 11, 30))).toBeNull()
  })
})
