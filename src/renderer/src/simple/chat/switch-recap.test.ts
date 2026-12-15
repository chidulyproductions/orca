import { beforeEach, describe, expect, it } from 'vitest'
import { dropRecap, offerRecap, pendingHandover, queueSwitchRecap } from './switch-recap'

const me = (id: string, text: string) => ({ kind: 'from-me' as const, id, text })
const bot = (id: string, text: string) => ({ kind: 'from-bot' as const, id, text })
const SWAP = { botName: 'Gig Bot', fromBrain: 'Claude', toBrain: 'DeepSeek · free' }
const source = () => ({
  sessionId: 's1',
  items: [me('1', 'List my May gigs'), bot('2', 'You have three.')],
  lastTurnByChi: true
})

describe('queueSwitchRecap', () => {
  beforeEach(() => pendingHandover.clear())

  it('queues a recap of the chat on screen, for the chat the switch will open', () => {
    const stop = offerRecap('bot-1', source)
    expect(queueSwitchRecap('bot-1', SWAP, 5000)).toBe(true)
    const pending = pendingHandover.get('bot-1')
    expect(pending).toMatchObject({ fromSession: 's1', at: 5000 })
    expect(pending?.text).toContain('I’ve switched this bot’s brain from Claude to DeepSeek.')
    expect(pending?.text).toContain('Gig Bot: You have three.')
    stop()
  })

  it('queues nothing for a bot whose chat is not on screen, or one with no talk', () => {
    expect(queueSwitchRecap('bot-2', SWAP, 5000)).toBe(false)
    const stop = offerRecap('bot-3', () => ({ sessionId: 's3', items: [], lastTurnByChi: true }))
    expect(queueSwitchRecap('bot-3', SWAP, 5000)).toBe(false)
    expect(pendingHandover.size).toBe(0)
    stop()
  })

  it('replaces an older recap still waiting, and a failed switch drops it', () => {
    const stop = offerRecap('bot-1', source)
    pendingHandover.set('bot-1', { fromSession: 's0', text: 'old', at: 1 })
    queueSwitchRecap('bot-1', SWAP, 5000)
    expect(pendingHandover.get('bot-1')?.fromSession).toBe('s1')
    dropRecap('bot-1')
    expect(pendingHandover.has('bot-1')).toBe(false)
    stop()
  })

  it('a chat that closed no longer offers its recap, but a newer one for the same bot stays', () => {
    const stopOld = offerRecap('bot-1', source)
    const stopNew = offerRecap('bot-1', () => ({ ...source(), sessionId: 's2' }))
    stopOld()
    queueSwitchRecap('bot-1', SWAP, 5000)
    expect(pendingHandover.get('bot-1')?.fromSession).toBe('s2')
    stopNew()
    pendingHandover.clear()
    expect(queueSwitchRecap('bot-1', SWAP, 5000)).toBe(false)
  })
})
