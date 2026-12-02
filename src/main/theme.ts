import { nativeTheme, type BrowserWindow } from 'electron'
import { IPC_CHANNELS } from '../shared/ipc-channels'
import { DEFAULT_THEME, themeBackground, type Theme, type ThemedWindow } from '../shared/theme'

let current: Theme = DEFAULT_THEME
const windows = new Map<BrowserWindow, ThemedWindow>()

export function getTheme(): Theme {
  return current
}

/**
 * Registers a window that follows the theme: its native background and page change when the
 * theme does. The transparent annotation canvas is not registered, because it is recorded.
 */
export function registerThemedWindow(win: BrowserWindow, kind: ThemedWindow): void {
  windows.set(win, kind)
  win.once('closed', () => windows.delete(win))
}

/**
 * Sets the theme and applies it to every registered window. Returns false when it did not change.
 * The native theme follows the app theme (not Windows), so the title bar, scrollbars, form
 * controls and menus match. It is set on every call, because the first call at startup applies the
 * stored theme even when it equals the default.
 */
export function applyTheme(theme: Theme): boolean {
  nativeTheme.themeSource = theme
  if (theme === current) return false
  current = theme
  for (const [win, kind] of windows) {
    if (win.isDestroyed()) continue
    win.setBackgroundColor(themeBackground(theme, kind))
    win.webContents.send(IPC_CHANNELS.themeChanged, theme)
  }
  return true
}
