import { describe, expect, it, vi } from 'vitest'
import { openSimpleChatWindow } from './simple-chat-window'

vi.mock('./activation/foreground-activation-policy', () => ({ isWindowlessLaunch: () => false }))
vi.mock('electron', () => ({ app: {}, BaseWindow: {}, BrowserWindow: {} }))

const show = vi.fn()
const main = { show }

describe('a bot’s chat in a window of its own', () => {
  it('opens only as an empty page under our own name', () => {
    expect(
      openSimpleChatWindow({ url: 'about:blank', frameName: 'simple-chat:b1' }, main)?.action
    ).toBe('allow')
    expect(
      openSimpleChatWindow({ url: 'https://x.test/', frameName: 'simple-chat:b1' }, main)
    ).toBeNull()
    expect(openSimpleChatWindow({ url: 'about:blank', frameName: '' }, main)).toBeNull()
    expect(openSimpleChatWindow({ url: 'about:blank', frameName: 'other' }, main)).toBeNull()
  })

  it('brings the main window to the front without opening another', () => {
    expect(openSimpleChatWindow({ url: 'about:blank', frameName: 'simple-main' }, main)).toEqual({
      action: 'deny'
    })
    expect(show).toHaveBeenCalledTimes(1)
  })

  it('gives the page none of Orca’s powers', () => {
    const opened = openSimpleChatWindow({ url: 'about:blank', frameName: 'simple-chat:b1' }, main)
    const options = opened?.action === 'allow' ? opened.overrideBrowserWindowOptions : undefined
    expect(options?.webPreferences).toEqual({
      preload: undefined,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false
    })
  })
})
