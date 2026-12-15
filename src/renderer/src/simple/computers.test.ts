import { describe, expect, it } from 'vitest'
import { computerName, computersFor, offlineText } from './computers'

const MAC = { hostId: 'local', label: 'Local Mac' } as const
const SERVER = { hostId: 'runtime:e1', label: 'Home server', environmentId: 'e1' } as const

describe('computerName', () => {
  it('keeps a name Chi gave it', () => {
    expect(computerName('Home server')).toBe('Home server')
  })
  it('never shows a bare address', () => {
    expect(computerName('100.92.148.82')).toBe('your server')
    expect(computerName('fd7a:115c:a1e0::7329:9453')).toBe('your server')
    expect(computerName('  ')).toBe('your server')
  })
})

describe('computersFor', () => {
  it('lists this Mac first, then the servers', () => {
    expect(computersFor([SERVER, MAC])).toEqual([
      { hostId: 'local', name: 'This Mac', problem: null },
      { hostId: 'runtime:e1', name: 'Home server', problem: null }
    ])
  })
  it('keeps a server that can’t take a bot now, with the reason', () => {
    const [, offline] = computersFor([MAC, { ...SERVER, blocked: 'offline' }])
    expect(offline?.problem).toBe('Can’t be reached right now')
    const [, old] = computersFor([MAC, { ...SERVER, blocked: 'no-bots' }])
    expect(old?.problem).toBe('Can’t run bots yet')
  })
  it('leaves out a computer that has no Orca server', () => {
    expect(computersFor([MAC, { ...SERVER, blocked: 'needs-server' }])).toHaveLength(1)
  })
})

describe('offlineText', () => {
  it('says what still works while the Mac can’t reach the server', () => {
    expect(offlineText('offline', 'Home server')).toBe('Can’t reach Home server.')
    expect(offlineText('reconnecting', 'Home server')).toBe('Reconnecting to Home server…')
  })
})
