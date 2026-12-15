import { useMemo } from 'react'
import { computerName, computersFor, type Computer } from './computers'
import {
  LOCAL_EXECUTION_HOST_ID,
  botCreateHosts,
  botTarget,
  selectExecutionHostDisplayLabel,
  useAppStore,
  useNativeChatHostOutage,
  useRuntimeStatusByEnvironmentId,
  type Bot
} from './orca'

/** The computers a new bot can live on. One entry means there is nothing to choose. */
export function useComputers(): Computer[] {
  const runtimeEnvironments = useAppStore((s) => s.runtimeEnvironments)
  const sshTargetLabels = useAppStore((s) => s.sshTargetLabels)
  const overrides = useAppStore((s) => s.settings?.hostSettingOverrides)
  const runtimeStatusByEnvironmentId = useRuntimeStatusByEnvironmentId()
  return useMemo(
    () =>
      computersFor(
        botCreateHosts({
          runtimeEnvironments,
          runtimeStatusByEnvironmentId,
          sshTargetLabels,
          settings: { hostSettingOverrides: overrides }
        })
      ),
    [runtimeEnvironments, runtimeStatusByEnvironmentId, sshTargetLabels, overrides]
  )
}

/** The name of the server a bot lives on; null for a bot on this Mac. */
export function useServerName(bot: Pick<Bot, 'hostId'>): string | null {
  return useAppStore((s) =>
    bot.hostId === LOCAL_EXECUTION_HOST_ID
      ? null
      : computerName(selectExecutionHostDisplayLabel(s, bot.hostId))
  )
}

export type Offline = {
  kind: 'reconnecting' | 'offline' | 'stopped'
  environmentId: string
  canReconnect: boolean
}

/** Set while a bot's server can't be reached (Orca leaves out blips under 2 s); null otherwise. */
export function useOffline(bot: Pick<Bot, 'hostId'>): Offline | null {
  return useNativeChatHostOutage(botTarget(bot))
}

/** This Mac's own device id on the server a bot lives on: what that server stamps on messages Chi
 *  types here. Null for a bot on this Mac, and while the id isn't known. */
export function useMyDeviceId(bot: Pick<Bot, 'hostId'>): string | null {
  const target = botTarget(bot)
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  return useAppStore((s) =>
    environmentId === null
      ? null
      : (s.pairedDeviceIdByEnvironmentId.resolve().get(environmentId) ?? null)
  )
}
