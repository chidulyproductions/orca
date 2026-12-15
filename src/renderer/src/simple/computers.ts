import { LOCAL_EXECUTION_HOST_ID, type BotCreateHost, type ExecutionHostId } from './orca'

export type Computer = {
  hostId: ExecutionHostId
  name: string
  /** Why a bot can't be made there now; null when it can. */
  problem: string | null
}

// An unnamed server is listed by its address, which says nothing to Chi.
const ADDRESS = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[\da-f]*:[\da-f:]*:[\da-f:.]*)$/i

export function computerName(label: string): string {
  const name = label.trim()
  return !name || ADDRESS.test(name) ? 'your server' : name
}

/** Where a new bot can live: this Mac first, then each paired server. */
export function computersFor(
  hosts: readonly Pick<BotCreateHost, 'hostId' | 'label' | 'blocked'>[]
): Computer[] {
  const here = hosts.filter((h) => h.hostId === LOCAL_EXECUTION_HOST_ID)
  const servers = hosts.filter(
    (h) => h.hostId !== LOCAL_EXECUTION_HOST_ID && h.blocked !== 'needs-server'
  )
  return [
    ...here.map((h) => ({ hostId: h.hostId, name: 'This Mac', problem: null })),
    ...servers.map((h) => ({
      hostId: h.hostId,
      name: computerName(h.label),
      problem:
        h.blocked === 'offline'
          ? 'Can’t be reached right now'
          : h.blocked
            ? 'Can’t run bots yet'
            : null
    }))
  ]
}

export function offlineText(kind: 'reconnecting' | 'offline' | 'stopped', name: string): string {
  return kind === 'reconnecting' ? `Reconnecting to ${name}…` : `Can’t reach ${name}.`
}
