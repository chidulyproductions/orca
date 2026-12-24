// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { BotIcon } from './BotIcon'
import type { BotLook } from './bot-look'

afterEach(cleanup)

const parts = (look: BotLook, picture: string | null): string[] => {
  const { container } = render(<BotIcon color="#ef4444" look={look} picture={picture} />)
  const found = ['eyes', 'mini', 'dot'].filter((p) => container.querySelector(`[data-simple-${p}]`))
  cleanup()
  return found
}

it('still says what a bot with a picture is doing, with motion turned off too', () => {
  const png = 'data:image/png;base64,PNG'
  expect(parts('idle', png)).toEqual([])
  for (const look of ['thinking', 'working', 'done'] as const) {
    expect(parts(look, png)).toEqual(['eyes', 'mini'])
  }
  for (const look of ['waiting', 'stuck'] as const) {
    expect(parts(look, png)).toEqual(['dot'])
    expect(parts(look, null)).toEqual(['eyes', 'dot'])
  }
})
