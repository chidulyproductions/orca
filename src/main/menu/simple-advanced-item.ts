import { BrowserWindow } from 'electron'
import { ownerOfSimpleChatWindow } from '../window/simple-chat-window'

/** Fork-only: flips the simple shell without adding a preload channel. */
export const simpleAdvancedItem: Electron.MenuItemConstructorOptions = {
  label: 'Advanced (Orca)',
  click: (_menuItem, window) => {
    // Same narrowing as Reload: the clicked window when it is a BrowserWindow, else focus.
    const target = ownerOfSimpleChatWindow(
      window instanceof BrowserWindow ? window : BrowserWindow.getFocusedWindow()
    )
    // Why caught: a window mid-reload or closing rejects; the next click simply retries.
    void target?.webContents
      .executeJavaScript("window.dispatchEvent(new Event('simple-shell:toggle-advanced'))")
      .catch(() => {})
  }
}
