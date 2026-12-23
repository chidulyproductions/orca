import { useMemo } from 'react'
import { LOCAL_EXECUTION_HOST_ID, type Bot } from './orca'
import type { ThisWindow } from './chat/turn-by-chi'
import { useMyDeviceId } from './use-computers'

/** Where this bot's chat lives, and so which stamp on a message means "typed in this window". */
export function useThisWindow(bot: Bot): ThisWindow {
  const myDeviceId = useMyDeviceId(bot)
  return useMemo(
    () =>
      bot.hostId === LOCAL_EXECUTION_HOST_ID ? { on: 'this-mac' } : { on: 'server', myDeviceId },
    [bot.hostId, myDeviceId]
  )
}
