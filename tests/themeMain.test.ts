import { beforeEach, describe, expect, it, vi } from 'vitest'

const nativeTheme = vi.hoisted(() => ({ themeSource: 'system' as string }))
vi.mock('electron', () => ({ nativeTheme }))

import { applyTheme, getTheme, registerThemedWindow } from '../src/main/theme'

function fakeWindow(): {
  win: Parameters<typeof registerThemedWindow>[0]
  setBackgroundColor: ReturnType<typeof vi.fn>
  send: ReturnType<typeof vi.fn>
} {
  const setBackgroundColor = vi.fn()
  const send = vi.fn()
  const win = {
    isDestroyed: () => false,
    once: vi.fn(),
    setBackgroundColor,
    webContents: { send }
  } as unknown as Parameters<typeof registerThemedWindow>[0]
  return { win, setBackgroundColor, send }
}

describe('applyTheme', () => {
  beforeEach(() => {
    applyTheme('dark')
    nativeTheme.themeSource = 'system'
  })

  it('makes the native theme follow the app theme, even when the app theme did not change', () => {
    // The stored theme at startup equals the default, so nothing "changes" yet it must be applied.
    expect(applyTheme('dark')).toBe(false)
    expect(nativeTheme.themeSource).toBe('dark')

    expect(applyTheme('light')).toBe(true)
    expect(nativeTheme.themeSource).toBe('light')
    expect(getTheme()).toBe('light')
  })

  it('repaints and notifies every registered window when the theme changes', () => {
    const { win, setBackgroundColor, send } = fakeWindow()
    registerThemedWindow(win, 'panel')

    applyTheme('light')
    expect(setBackgroundColor).toHaveBeenCalledWith('#ffffff')
    expect(send).toHaveBeenCalledWith('theme-changed', 'light')

    setBackgroundColor.mockClear()
    send.mockClear()
    applyTheme('light')
    expect(setBackgroundColor).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })
})
