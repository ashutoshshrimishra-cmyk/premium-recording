import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Runs the real overlay.ts against a fake Electron. It checks what the main process does to the
 * annotation windows: when the canvas ignores the mouse, what the canvas window is created with,
 * and what reaches the log. Windows-only behaviour (hit testing of transparent pixels) cannot run
 * here, see tests/hitSurface.test.ts for that part.
 */

interface FakeWindow {
  options: Record<string, unknown>
  destroyed: boolean
  bounds: { x: number; y: number; width: number; height: number }
  ignoreMouse: Array<[boolean, unknown]>
  sent: Array<[string, unknown]>
  handlers: Map<string, Array<(...args: unknown[]) => void>>
  /** What closing the window does to the app: the 'closed' handlers run. */
  close: () => void
  webContents: {
    id: number
    isDestroyed: () => boolean
    send: (channel: string, payload: unknown) => void
    on: (event: string, handler: (...args: unknown[]) => void) => void
    removeListener: () => void
  }
}

const state = vi.hoisted(() => ({
  windows: [] as FakeWindow[],
  logs: [] as Array<{ level: string; message: string }>,
  displays: [
    {
      id: 1,
      scaleFactor: 1,
      bounds: { x: 0, y: 0, width: 1366, height: 768 },
      workArea: { x: 0, y: 0, width: 1366, height: 728 }
    }
  ],
  nextId: 1,
  captureCalls: 0,
  screenHandlers: new Map<string, (...args: unknown[]) => void>()
}))

vi.mock('electron', () => {
  class BrowserWindow {
    private fake: FakeWindow
    constructor(options: Record<string, unknown>) {
      const id = state.nextId++
      const handlers = new Map<string, Array<(...args: unknown[]) => void>>()
      this.fake = {
        options,
        destroyed: false,
        bounds: {
          x: Number(options.x ?? 0),
          y: Number(options.y ?? 0),
          width: Number(options.width ?? 100),
          height: Number(options.height ?? 100)
        },
        ignoreMouse: [],
        sent: [],
        handlers,
        close: () => {
          this.fake.destroyed = true
          for (const handler of this.fake.handlers.get('closed') ?? []) handler()
        },
        webContents: {
          id,
          isDestroyed: () => this.fake.destroyed,
          send: (channel, payload) => this.fake.sent.push([channel, payload]),
          on: (event, handler) => {
            handlers.set(`wc:${event}`, [...(handlers.get(`wc:${event}`) ?? []), handler])
          },
          removeListener: () => undefined
        }
      }
      state.windows.push(this.fake)
    }
    get webContents(): FakeWindow['webContents'] {
      return this.fake.webContents
    }
    isDestroyed = (): boolean => this.fake.destroyed
    destroy = (): void => {
      this.fake.destroyed = true
      for (const handler of this.fake.handlers.get('closed') ?? []) handler()
    }
    on = (event: string, handler: (...args: unknown[]) => void): void => {
      this.fake.handlers.set(event, [...(this.fake.handlers.get(event) ?? []), handler])
    }
    once = this.on
    setAlwaysOnTop = vi.fn()
    setVisibleOnAllWorkspaces = vi.fn()
    setContentProtection = vi.fn()
    setBackgroundColor = vi.fn()
    setShape = vi.fn()
    moveTop = vi.fn()
    show = vi.fn()
    showInactive = vi.fn()
    setIgnoreMouseEvents = (ignore: boolean, options?: unknown): void => {
      this.fake.ignoreMouse.push([ignore, options])
    }
    setBounds = (bounds: FakeWindow['bounds']): void => {
      this.fake.bounds = bounds
    }
    getBounds = (): FakeWindow['bounds'] => this.fake.bounds
    loadFile = vi.fn(async () => undefined)
    loadURL = vi.fn(async () => undefined)
    static fromWebContents = (): null => null
  }
  return {
    app: { getPath: () => '/tmp' },
    BrowserWindow,
    desktopCapturer: {
      getSources: vi.fn(async () => {
        state.captureCalls++
        return []
      })
    },
    nativeTheme: { themeSource: 'dark' },
    screen: {
      getAllDisplays: () => state.displays,
      getPrimaryDisplay: () => state.displays[0],
      getDisplayMatching: () => state.displays[0],
      getCursorScreenPoint: () => ({ x: 0, y: 0 }),
      screenToDipPoint: (point: unknown) => point,
      on: (event: string, handler: (...args: unknown[]) => void) =>
        state.screenHandlers.set(event, handler),
      removeListener: (event: string) => state.screenHandlers.delete(event)
    }
  }
})
vi.mock('electron-store', () => ({
  default: class {
    store = { dock: 'right' }
    get(): string {
      return 'right'
    }
    set = vi.fn()
  }
}))
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: false } }))
vi.mock('../src/main/logger', () => ({
  log: (level: string, message: string) => state.logs.push({ level, message })
}))
vi.mock('../src/main/cursorHook', () => ({ startCursorHook: vi.fn(), stopCursorHook: vi.fn() }))

import {
  closeAnnotationOverlay,
  forwardOverlayCommand,
  isAnnotationCanvasSender,
  isAnnotationToolbarSender,
  openAnnotationOverlay,
  reportOverlayRenderState,
  saveAnnotationScreenshot,
  setAnnotationInteractive,
  toggleAnnotationInteractive
} from '../src/main/windows/overlay'
import { IPC_CHANNELS } from '../src/shared/ipc-channels'
import { overlayToolSchema } from '../src/shared/ipc-schemas'

const owner = { isDestroyed: () => false, send: vi.fn() } as never

function canvas(): FakeWindow {
  const win = state.windows.find((w) => w.options.transparent === true)
  if (!win) throw new Error('no canvas window')
  return win
}
function panel(): FakeWindow {
  const win = state.windows.find((w) => w.options.title === 'Annotation panel')
  if (!win) throw new Error('no panel window')
  return win
}
const logged = (text: string): boolean => state.logs.some((entry) => entry.message.includes(text))
const lastIgnore = (win: FakeWindow): boolean | undefined => win.ignoreMouse.at(-1)?.[0]

async function open(withCanvas = true): Promise<void> {
  await openAnnotationOverlay('1', 'screen:0:0', owner, '/tmp/rec', withCanvas)
}

describe('annotation overlay main process', () => {
  beforeEach(() => {
    closeAnnotationOverlay()
    state.windows.length = 0
    state.logs.length = 0
    state.captureCalls = 0
    state.screenHandlers.clear()
  })

  it('opens a transparent canvas that takes the mouse from the start', async () => {
    await open()
    const win = canvas()
    expect(win.options.transparent).toBe(true)
    expect(win.options.backgroundColor).toBe('#00000000')
    expect(win.options.alwaysOnTop).toBe(true)
    expect(win.options.focusable).not.toBe(false)
    expect(win.options.skipTaskbar).toBe(true)
    // Nothing set the mouse to pass through, so the first click reaches the canvas.
    expect(win.ignoreMouse).toEqual([])
    expect(win.bounds).toEqual(state.displays[0].bounds)
  })

  it('tells both windows that drawing is on after startup', async () => {
    await open()
    const modeMessages = (win: FakeWindow): unknown[] =>
      win.sent
        .filter(([channel]) => channel === IPC_CHANNELS.overlayInteractiveChanged)
        .map(([, v]) => v)
    expect(modeMessages(canvas())).toEqual([true])
    expect(modeMessages(panel())).toEqual([true])
  })

  it('turns the mouse back on for every drawing tool and off for the Mouse tool', async () => {
    await open()
    const win = canvas()
    for (const tool of overlayToolSchema.options) {
      forwardOverlayCommand({ type: 'tool', tool })
      expect(lastIgnore(win), `tool ${tool}`).toBe(tool === 'mouse')
    }
    for (const tool of overlayToolSchema.options.filter((name) => name !== 'mouse')) {
      forwardOverlayCommand({ type: 'tool', tool: 'mouse' })
      forwardOverlayCommand({ type: 'tool', tool })
      expect(lastIgnore(win), `back to ${tool}`).toBe(false)
    }
  })

  it('passes the forwarded command on to the canvas, mode change first', async () => {
    await open()
    const win = canvas()
    win.sent.length = 0
    forwardOverlayCommand({ type: 'tool', tool: 'text' })
    forwardOverlayCommand({ type: 'color', color: '#112233' })
    expect(win.sent).toEqual([
      [IPC_CHANNELS.overlayInteractiveChanged, true],
      [IPC_CHANNELS.overlayCommandReceived, { type: 'tool', tool: 'text' }],
      [IPC_CHANNELS.overlayCommandReceived, { type: 'color', color: '#112233' }]
    ])
  })

  it('does not change the mouse mode for commands that are not tool changes', async () => {
    await open()
    const win = canvas()
    forwardOverlayCommand({ type: 'tool', tool: 'draw' })
    const before = win.ignoreMouse.length
    forwardOverlayCommand({ type: 'width', width: 6 })
    forwardOverlayCommand({ type: 'penType', penType: 'gel' })
    forwardOverlayCommand({ type: 'fontFamily', fontFamily: 'georgia' })
    forwardOverlayCommand({ type: 'stamp', stamp: 'star' })
    forwardOverlayCommand({ type: 'undo' })
    expect(win.ignoreMouse.length).toBe(before)
  })

  it('waits for the matching fresh-render acknowledgement before starting a PNG capture', async () => {
    await open()
    forwardOverlayCommand({ type: 'stamp', stamp: 'icon:001_document' })
    const win = canvas()
    win.sent.length = 0
    const save = saveAnnotationScreenshot()
    await Promise.resolve()
    expect(state.captureCalls).toBe(0)
    const request = win.sent.find(([channel]) => channel === IPC_CHANNELS.overlayRenderRequested)
    const requestId = request?.[1] as number
    expect(requestId).toBeGreaterThan(0)

    // A delayed acknowledgement from an older request cannot open the gate.
    reportOverlayRenderState({ pendingAssets: 0, requestId: requestId + 1 })
    await Promise.resolve()
    expect(state.captureCalls).toBe(0)

    reportOverlayRenderState({ pendingAssets: 0, requestId })
    await expect(save).rejects.toThrow(/screen could not be captured/i)
    expect(state.captureCalls).toBe(1)
  })

  it('coalesces overlapping screenshot requests into one render handshake and capture', async () => {
    await open()
    const win = canvas()
    win.sent.length = 0
    const first = saveAnnotationScreenshot()
    const second = saveAnnotationScreenshot()
    expect(second).toBe(first)
    await Promise.resolve()
    const requests = win.sent.filter(([channel]) => channel === IPC_CHANNELS.overlayRenderRequested)
    expect(requests).toHaveLength(1)
    reportOverlayRenderState({ pendingAssets: 0, requestId: requests[0][1] as number })
    const results = await Promise.allSettled([first, second])
    expect(results.every((result) => result.status === 'rejected')).toBe(true)
    expect(state.captureCalls).toBe(1)
  })

  it('keeps the mouse setting when the recorded display changes', async () => {
    await open()
    const win = canvas()
    forwardOverlayCommand({ type: 'tool', tool: 'draw' })
    const before = win.ignoreMouse.length
    state.screenHandlers.get('display-metrics-changed')?.({}, state.displays[0])
    expect(win.ignoreMouse.length).toBe(before)
    expect(lastIgnore(win)).toBe(false)
  })

  it('lets the desktop through when the panel disappears, and only then', async () => {
    await open()
    const win = canvas()
    expect(win.ignoreMouse).toEqual([])
    panel().close()
    expect(lastIgnore(win)).toBe(true)
    expect(logged('closed unexpectedly')).toBe(true)
  })

  it('switches with the shortcut and reports the sender of each window', async () => {
    await open()
    const win = canvas()
    toggleAnnotationInteractive()
    expect(lastIgnore(win)).toBe(true)
    toggleAnnotationInteractive()
    expect(lastIgnore(win)).toBe(false)
    expect(isAnnotationCanvasSender(win.webContents.id)).toBe(true)
    expect(isAnnotationToolbarSender(win.webContents.id)).toBe(false)
    expect(isAnnotationToolbarSender(panel().webContents.id)).toBe(true)
    expect(setAnnotationInteractive(true)).toBe(true)
  })

  it('starts in drawing mode again for the next recording', async () => {
    await open()
    forwardOverlayCommand({ type: 'tool', tool: 'mouse' })
    closeAnnotationOverlay()
    state.windows.length = 0
    await open()
    expect(canvas().ignoreMouse).toEqual([])
    expect(logged('drawing on')).toBe(true)
  })

  it('logs when drawing is switched, and what the canvas looks like at start', async () => {
    await open()
    expect(logged('Annotation canvas shown at 0,0 1366x768')).toBe(true)
    forwardOverlayCommand({ type: 'tool', tool: 'mouse' })
    forwardOverlayCommand({ type: 'tool', tool: 'draw' })
    expect(logged('Annotation drawing off (mouse mode)')).toBe(true)
    expect(logged('Annotation drawing on')).toBe(true)
  })

  it('logs once when commands are dropped because there is no canvas (window capture)', async () => {
    await open(false)
    expect(forwardOverlayCommand({ type: 'tool', tool: 'draw' })).toBe(false)
    expect(forwardOverlayCommand({ type: 'color', color: '#112233' })).toBe(false)
    expect(state.logs.filter((entry) => entry.message.includes('dropped'))).toHaveLength(1)
  })

  it('writes page errors of the canvas to the log', async () => {
    await open()
    const handlers = canvas().handlers.get('wc:console-message') ?? []
    expect(handlers).toHaveLength(1)
    handlers[0]({ level: 'info', message: 'noise', sourceId: 'x.js', lineNumber: 1 })
    handlers[0]({
      level: 'error',
      message: 'TypeError: x is not a function',
      sourceId: 'file:///C:/app/out/renderer/assets/index.js',
      lineNumber: 42
    })
    expect(state.logs.filter((entry) => entry.message.startsWith('[overlay]'))).toEqual([
      { level: 'error', message: '[overlay] TypeError: x is not a function (index.js:42)' }
    ])
  })
})
