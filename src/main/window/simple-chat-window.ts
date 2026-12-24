import type {
  BrowserWindow,
  HandlerDetails,
  WebContents,
  WindowOpenHandlerResponse
} from 'electron'
import { isWindowlessLaunch } from './activation/foreground-activation-policy'
import { SIMPLE_CHAT_WINDOW, SIMPLE_MAIN_WINDOW } from '../../shared/simple/chat-window'

// Fork (simple shell): a bot's chat in a window of its own. The page in it is empty; the main window
// draws the chat into it, so there is still one place that sends, answers and remembers.

// Each with the main window that draws in it.
const chatWindows = new WeakMap<BrowserWindow, BrowserWindow>()

/** For code that wants a window with an Orca page in it: this one has none, nor a preload. */
export const isSimpleChatWindow = (window: BrowserWindow): boolean => chatWindows.has(window)

/** The window whose page runs this one: itself, but for a chat's own window. */
export const ownerOfSimpleChatWindow = (window: BrowserWindow | null): BrowserWindow | null =>
  window && (chatWindows.get(window) ?? window)

/** Null for anything but an empty page under our own name, which the usual policy then decides. */
export function openSimpleChatWindow(
  { url, frameName }: Pick<HandlerDetails, 'url' | 'frameName'>,
  mainWindow: Pick<BrowserWindow, 'show'>
): WindowOpenHandlerResponse | null {
  if (url === 'about:blank' && frameName === SIMPLE_MAIN_WINDOW) {
    if (!isWindowlessLaunch()) {
      mainWindow.show()
    }
    return { action: 'deny' }
  }
  if (url !== 'about:blank' || !frameName.startsWith(SIMPLE_CHAT_WINDOW)) {
    return null
  }
  return {
    action: 'allow',
    overrideBrowserWindowOptions: {
      width: 520,
      height: 720,
      minWidth: 360,
      minHeight: 320,
      show: !isWindowlessLaunch(),
      titleBarStyle: 'default',
      transparent: false,
      webPreferences: {
        // The page needs nothing of Orca's: all code runs in the main window.
        preload: undefined,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: false
      }
    }
  }
}

/** Keeps a chat window to what the main window drew in it, and never lets it outlive that one. */
export function watchSimpleChatWindows(
  mainWindow: BrowserWindow,
  installPolicy: (contents: WebContents) => void
): void {
  mainWindow.webContents.on('did-create-window', (child, { frameName }) => {
    if (!frameName.startsWith(SIMPLE_CHAT_WINDOW)) {
      return
    }
    chatWindows.set(child, mainWindow)
    installPolicy(child.webContents)
    const close = (): void => {
      if (!child.isDestroyed()) {
        child.destroy()
      }
    }
    // ⌘R would leave it empty; closed, its chat is back in the main window. The empty page's own
    // arrival counts as a navigation too, so this starts once that is over.
    child.webContents.once('did-finish-load', () => {
      child.webContents.on('did-start-navigation', (details) => {
        if (details.isMainFrame && !details.isSameDocument) {
          close()
        }
      })
    })
    mainWindow.once('closed', close)
    mainWindow.webContents.once('render-process-gone', close)
    child.once('closed', () => {
      mainWindow.off('closed', close)
      if (!mainWindow.isDestroyed()) {
        mainWindow.webContents.off('render-process-gone', close)
      }
    })
  })
}
