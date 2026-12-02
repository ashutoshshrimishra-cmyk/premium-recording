import { app, shell, BrowserWindow, desktopCapturer, screen, session } from 'electron'
import { join } from 'node:path'
import { is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { registerIpc, trustedRenderer } from './ipc'
import { isTrustedRendererUrl } from './ipc/trustedSender'
import { getLogPath, log } from './logger'
import { BUILD_COMMIT, BUILD_TIME } from './buildInfo'
import { release } from 'node:os'
import { captureExclusionMode, describeCaptureMode } from './windows/platformCaps'
import {
  closeActiveRecordingKeepingPart,
  getSelectedSourceId,
  setSelectedSourceId
} from './recording'
import { closeAnnotationOverlay } from './windows/overlay'
import { mainWindowSize } from './windows/mainWindowSize'
import { getTheme, registerThemedWindow } from './theme'
import { themeArgument, themeBackground } from '../shared/theme'
import { setShortcutTarget, unregisterShortcuts } from './shortcuts/shortcutManager'
import { describeSecondLaunch, launchInfo } from './singleInstance'

app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

let appWindow: BrowserWindow | undefined

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    ...mainWindowSize(screen.getPrimaryDisplay().workAreaSize),
    title: 'Premium Recording',
    show: false,
    backgroundColor: themeBackground(getTheme(), 'main'),
    autoHideMenuBar: true,
    ...(process.platform !== 'darwin' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      additionalArguments: [themeArgument(getTheme())]
    }
  })
  appWindow = mainWindow
  registerThemedWindow(mainWindow, 'main')

  setShortcutTarget(mainWindow.webContents)
  mainWindow.on('ready-to-show', () => mainWindow.show())
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const protocol = new URL(url).protocol
      if (protocol === 'https:' || protocol === 'http:') {
        shell.openExternal(url).catch((error: unknown) => {
          log('warn', `Could not open external link ${url.slice(0, 200)}`, error)
        })
      }
    } catch {
      // Invalid and non-web URLs stay blocked.
    }
    return { action: 'deny' }
  })

  if (is.dev && process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

const hasSingleInstanceLock = app.requestSingleInstanceLock(
  launchInfo(app.getVersion(), process.pid)
)
if (!hasSingleInstanceLock) {
  // Another instance owns the save folder and any active .part file, so this launch must not run
  // beside it. It hands over to that copy, which comes to the front. Logged so a new version that
  // seems to do nothing can be traced to the copy that still runs.
  log(
    'warn',
    `v${app.getVersion()} (pid ${process.pid}) did not start: another copy of the app is running`
  )
  app.quit()
} else {
  app.on('second-instance', (_event, _argv, _workingDirectory, additionalData) => {
    const { level, message } = describeSecondLaunch(additionalData, app.getVersion())
    log(level, message)
    // The main window only. The annotation canvas and panel must never be shown or focused here.
    if (!appWindow || appWindow.isDestroyed()) return
    if (appWindow.isMinimized()) appWindow.restore()
    appWindow.show()
    appWindow.focus()
  })
}

app.whenReady().then(() => {
  if (!hasSingleInstanceLock) return
  log(
    'info',
    `Startup v${app.getVersion()} (${BUILD_COMMIT}) built ${BUILD_TIME || 'n/a'} | electron ${process.versions.electron} chrome ${process.versions.chrome} | ${process.platform} ${process.getSystemVersion()} | log ${getLogPath()}`
  )
  log(
    'info',
    `Capture: ${describeCaptureMode(process.platform, release(), captureExclusionMode(process.platform, release()))}`
  )
  try {
    log('info', `GPU feature status: ${JSON.stringify(app.getGPUFeatureStatus())}`)
  } catch (error) {
    log('warn', 'Could not read GPU feature status', error)
  }
  registerIpc()
  const isOwnOrigin = (origin: string): boolean => {
    if (origin.startsWith('file://')) return true
    const rendererUrl = process.env.ELECTRON_RENDERER_URL
    if (!is.dev || !rendererUrl) return false
    try {
      return new URL(origin).origin === new URL(rendererUrl).origin
    } catch {
      return false
    }
  }
  const allowedPermissions = new Set<string>(['media', 'audioCapture', 'display-capture'])
  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback, details) => {
    // The full page URL is available here, so only the bundled renderer (or dev server) is allowed.
    callback(
      allowedPermissions.has(permission) &&
        isTrustedRendererUrl(details.requestingUrl, trustedRenderer())
    )
  })
  session.defaultSession.setPermissionCheckHandler(
    (_contents, permission, requestingOrigin) =>
      allowedPermissions.has(permission) && isOwnOrigin(requestingOrigin)
  )
  session.defaultSession.setDisplayMediaRequestHandler(
    async (request, callback) => {
      try {
        const sourceId = getSelectedSourceId()
        // Only this app's own top-level page gets the source chosen in the app.
        const frameUrl = request.frame?.url ?? ''
        if (!sourceId || !isTrustedRendererUrl(frameUrl, trustedRenderer())) {
          if (sourceId) log('warn', `Screen capture request from ${frameUrl.slice(0, 200)} refused`)
          callback({})
          return
        }
        const sources = await desktopCapturer.getSources({
          types: ['screen', 'window'],
          thumbnailSize: { width: 1, height: 1 },
          fetchWindowIcons: false
        })
        const source = sources.find((item) => item.id === sourceId)
        setSelectedSourceId('')
        if (!source) log('error', `Capture source ${sourceId} is no longer available`)
        callback(source ? { video: source } : {})
      } catch (error) {
        setSelectedSourceId('')
        log('error', 'Could not resolve the selected capture source', error)
        callback({})
      }
    },
    { useSystemPicker: false }
  )
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

let finishingQuit = false
app.on('before-quit', (event) => {
  if (finishingQuit) return
  event.preventDefault()
  unregisterShortcuts()
  closeAnnotationOverlay()
  // Quitting mid-recording keeps the .part, so the next start offers to recover it.
  void closeActiveRecordingKeepingPart().finally(() => {
    finishingQuit = true
    app.quit()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
