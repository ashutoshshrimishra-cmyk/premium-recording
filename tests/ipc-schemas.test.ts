import { describe, expect, it } from 'vitest'
import {
  getSourcesInputSchema,
  getSourcesOutputSchema,
  getDisplaysInputSchema,
  getDisplaysOutputSchema,
  pickFolderInputSchema,
  pickFolderOutputSchema,
  getSettingsInputSchema,
  getSettingsOutputSchema,
  setSettingsInputSchema,
  setSettingsOutputSchema,
  recordingStartOutputSchema,
  micCommandSchema,
  micStateSchema,
  panelSetLayoutInputSchema,
  panelLayoutSchema,
  overlayCommandSchema,
  overlayCursorSchema,
  settingsSchema
} from '../src/shared/ipc-schemas'
import { DEFAULT_SHORTCUTS } from '../src/shared/shortcuts'

describe('IPC schemas', () => {
  it('accepts valid get-sources input and output', () => {
    expect(getSourcesInputSchema.safeParse({ kind: 'screen' }).success).toBe(true)
    expect(
      getSourcesOutputSchema.safeParse([
        {
          id: 'screen:0:0',
          name: 'Entire Screen',
          displayId: '123',
          kind: 'screen',
          label: 'Display 1 (1920x1080) - Primary',
          thumbnail: 'data:image/png;base64,AAAA'
        }
      ]).success
    ).toBe(true)
  })

  it('rejects invalid get-sources input and output', () => {
    expect(getSourcesInputSchema.safeParse('invalid').success).toBe(false)
    expect(
      getSourcesOutputSchema.safeParse([
        { id: '', name: 'Screen', displayId: '123', thumbnail: 'not-a-data-url' }
      ]).success
    ).toBe(false)
  })

  it('accepts valid get-displays input and output', () => {
    expect(getDisplaysInputSchema.safeParse(undefined).success).toBe(true)
    expect(
      getDisplaysOutputSchema.safeParse([
        {
          id: '123',
          bounds: { x: 0, y: 0, width: 1920, height: 1080 },
          scaleFactor: 1
        }
      ]).success
    ).toBe(true)
  })

  it('rejects invalid get-displays input and output', () => {
    expect(getDisplaysInputSchema.safeParse('invalid').success).toBe(false)
    expect(
      getDisplaysOutputSchema.safeParse([
        {
          id: '123',
          bounds: { x: 0, y: 0, width: -1, height: 1080 },
          scaleFactor: 0
        }
      ]).success
    ).toBe(false)
  })

  it('accepts valid pick-folder input and output', () => {
    expect(pickFolderInputSchema.safeParse(undefined).success).toBe(true)
    expect(pickFolderOutputSchema.safeParse('/home/user/Videos').success).toBe(true)
    expect(pickFolderOutputSchema.safeParse(null).success).toBe(true)
  })

  it('rejects invalid pick-folder input and output', () => {
    expect(pickFolderInputSchema.safeParse('invalid').success).toBe(false)
    expect(pickFolderOutputSchema.safeParse(42).success).toBe(false)
  })

  it('accepts valid get-settings input and output', () => {
    expect(getSettingsInputSchema.safeParse(undefined).success).toBe(true)
    expect(
      getSettingsOutputSchema.safeParse({
        saveDir: 'Videos/MyRecorder',
        fps: 30,
        resolution: '1080p',
        noiseSuppression: true
      }).success
    ).toBe(true)
  })

  it('rejects invalid get-settings input and output', () => {
    expect(getSettingsInputSchema.safeParse('invalid').success).toBe(false)
    expect(
      getSettingsOutputSchema.safeParse({
        saveDir: '',
        fps: 0,
        resolution: '720p',
        noiseSuppression: 'yes'
      }).success
    ).toBe(false)
  })

  it('accepts valid set-settings input and output', () => {
    const settings = {
      saveDir: '/mnt/recordings',
      fps: 60,
      resolution: '1440p' as const,
      noiseSuppression: false
    }
    expect(setSettingsInputSchema.safeParse(settings).success).toBe(true)
    expect(setSettingsOutputSchema.safeParse(settings).success).toBe(true)
  })

  it('rejects invalid set-settings input and output', () => {
    expect(setSettingsInputSchema.safeParse({ fps: -1 }).success).toBe(false)
    expect(setSettingsOutputSchema.safeParse({ fps: '30' }).success).toBe(false)
  })

  it('keeps old settings valid and accepts an optional microphone id', () => {
    const base = { saveDir: '/tmp', fps: 30, resolution: '1080p', noiseSuppression: true }
    expect(setSettingsInputSchema.safeParse(base).success).toBe(true)
    expect(setSettingsInputSchema.safeParse({ ...base, audioDeviceId: 'default' }).success).toBe(
      true
    )
    expect(setSettingsInputSchema.safeParse({ ...base, audioDeviceId: '' }).success).toBe(false)
  })

  it('requires overlay status in the recording start result', () => {
    const base = { filePath: 'C:\\v\\a.mp4', sessionId: '0123456789abcdef0123' }
    expect(
      recordingStartOutputSchema.safeParse({
        ...base,
        overlay: { canvas: true, toolbar: false, error: 'No display' }
      }).success
    ).toBe(true)
    expect(recordingStartOutputSchema.safeParse(base).success).toBe(false)
  })

  it('validates microphone commands from the panel', () => {
    expect(micCommandSchema.safeParse({ type: 'mute', muted: true }).success).toBe(true)
    expect(micCommandSchema.safeParse({ type: 'denoise', active: false }).success).toBe(true)
    expect(micCommandSchema.safeParse({ type: 'mute' }).success).toBe(false)
    expect(micCommandSchema.safeParse({ type: 'volume', value: 3 }).success).toBe(false)
  })

  it('validates microphone state with a bounded level', () => {
    const state = { muted: false, level: 0.4, denoised: true, bypassed: false, available: true }
    expect(micStateSchema.safeParse(state).success).toBe(true)
    expect(micStateSchema.safeParse({ ...state, level: 1.5 }).success).toBe(false)
    expect(micStateSchema.safeParse({ ...state, muted: 'no' }).success).toBe(false)
  })

  it('validates panel layout requests', () => {
    expect(panelSetLayoutInputSchema.safeParse({ dock: 'left' }).success).toBe(true)
    expect(panelSetLayoutInputSchema.safeParse({ expanded: true }).success).toBe(true)
    expect(panelSetLayoutInputSchema.safeParse({ dock: 'center' }).success).toBe(false)
    expect(panelLayoutSchema.safeParse({ dock: 'right', expanded: false }).success).toBe(true)
  })

  it('validates cursor effect commands and cursor samples', () => {
    const settings = {
      highlight: true,
      ripple: false,
      drawPointer: true,
      highlightColor: 'rgba(255, 214, 10, 0.35)',
      radius: 28
    }
    expect(overlayCommandSchema.safeParse({ type: 'cursorEffect', settings }).success).toBe(true)
    expect(
      overlayCommandSchema.safeParse({
        type: 'cursorEffect',
        settings: { ...settings, radius: 500 }
      }).success
    ).toBe(false)
    expect(overlayCursorSchema.safeParse({ x: 1, y: 2, inside: true }).success).toBe(true)
    expect(overlayCursorSchema.safeParse({ x: 1, y: 2 }).success).toBe(false)
  })
})

describe('settings backward compatibility', () => {
  const v12 = { saveDir: 'C:\\Videos', fps: 30, resolution: '1080p', noiseSuppression: true }

  it('loads settings saved by version 1.2 and fills defaults', () => {
    const result = settingsSchema.parse(v12)
    expect(result.countdownSeconds).toBe(3)
    expect(result.openFolderAfterSave).toBe(false)
    expect(result.cursorEffect).toBe(true)
    expect(result.annotationStartsActive).toBe(true)
    expect(result.shortcuts).toEqual(DEFAULT_SHORTCUTS)
  })

  it('loads settings without a theme as dark and accepts only dark or light', () => {
    expect(settingsSchema.parse(v12).theme).toBe('dark')
    expect(settingsSchema.parse({ ...v12, theme: 'light' }).theme).toBe('light')
    expect(settingsSchema.safeParse({ ...v12, theme: 'blue' }).success).toBe(false)
    expect(settingsSchema.safeParse({ ...v12, theme: 'Light' }).success).toBe(false)
    expect(setSettingsInputSchema.safeParse({ ...v12, theme: 'auto' }).success).toBe(false)
  })

  it('keeps partial shortcut overrides and fills the rest', () => {
    const result = settingsSchema.parse({ ...v12, shortcuts: { startStop: 'Alt+F9' } })
    expect(result.shortcuts.startStop).toBe('Alt+F9')
    expect(result.shortcuts.screenshot).toBe(DEFAULT_SHORTCUTS.screenshot)
  })

  it('rejects a countdown that is not offered', () => {
    expect(settingsSchema.safeParse({ ...v12, countdownSeconds: 7 }).success).toBe(false)
  })

  it('round trips through the set-settings schema', () => {
    const once = setSettingsInputSchema.parse(v12)
    expect(setSettingsInputSchema.parse(once)).toEqual(once)
  })
})

describe('recovery schemas', () => {
  it('accepts valid payloads and rejects empty paths', async () => {
    const s = await import('../src/shared/ipc-schemas')
    expect(s.recoveryPathInputSchema.parse({ partPath: 'C:\\v\\a.mp4.part' })).toEqual({
      partPath: 'C:\\v\\a.mp4.part'
    })
    // Relative paths never match a file in the save folder, so they are rejected up front.
    expect(() => s.recoveryPathInputSchema.parse({ partPath: 'a.mp4.part' })).toThrow()
    expect(() => s.recoveryPathInputSchema.parse({ partPath: '' })).toThrow()
    expect(() => s.recoveryPathInputSchema.parse({})).toThrow()
    expect(s.recoveryListOutputSchema.parse([])).toEqual([])
    expect(() => s.recoveryListOutputSchema.parse([{ partPath: 'x' }])).toThrow()
    expect(s.recoveryRecoverOutputSchema.parse({ filePath: 'a.mp4' })).toEqual({
      filePath: 'a.mp4'
    })
  })
})
