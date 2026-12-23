// @vitest-environment happy-dom
import { render } from '@testing-library/react'
import { useContext } from 'react'
import { expect, it } from 'vitest'
import { NativeChatVisualOwnerContext } from '../orca'
import { OnBotsComputer, type BotPlace } from './OnBotsComputer'

it('names the server a bot lives on, so its cards are answered there', () => {
  const seen: unknown[] = []
  function Card(): null {
    seen.push(useContext(NativeChatVisualOwnerContext)?.target)
    return null
  }
  const bot: BotPlace = {
    hostId: 'runtime:home',
    folderWorkspaceId: 'w1'
  }
  render(
    <OnBotsComputer bot={bot} sessionId="s1">
      <Card />
    </OnBotsComputer>
  )
  expect(seen).toEqual([{ kind: 'environment', environmentId: 'home' }])
})
