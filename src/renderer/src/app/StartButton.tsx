import { memo, useEffect, useRef, useState } from 'react'
import { Circle, Pause, Play, Square } from 'lucide-react'
import { useRecorderStore } from './store'
import { ScreenRecorder } from '../recorder/recorder'
import type { RecordingDiagnostics } from '../recorder/diagnostics'
import { runCountdown } from '../recorder/countdown'
import { showShortcut } from './platform'
import { RecordingCancelledError, type MicChoice, type MicFailure } from '../recorder/micFallback'
import { ipcErrorMessage } from '../recorder/ipcError'
import { fileNameOf, startErrorText } from '../recorder/userMessages'

type RecorderStatus = 'idle' | 'starting' | 'recording' | 'paused' | 'stopping'

export const StartButton = memo(function StartButton() {
  const captureMode = useRecorderStore((state) => state.captureMode)
  const sourceId = useRecorderStore((state) => state.selectedSourceId)
  const region = useRecorderStore((state) => state.region)
  const fps = useRecorderStore((state) => state.fps)
  const resolution = useRecorderStore((state) => state.resolution)
  const saveDir = useRecorderStore((state) => state.saveDir)
  const audioDeviceId = useRecorderStore((state) => state.audioDeviceId)
  const noiseSuppression = useRecorderStore((state) => state.noiseSuppression)
  const shortcuts = useRecorderStore((state) => state.shortcuts)
  const countdownCancelled = useRef(false)
  const shortcutHandlerRef = useRef<(action: 'startStop' | 'pauseResume') => void>(() => undefined)
  const recorderRef = useRef<ScreenRecorder | undefined>(undefined)
  const startingRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  const statusRef = useRef<RecorderStatus>('idle')
  const activeStartedAtRef = useRef(0)
  const accumulatedMsRef = useRef(0)
  const [status, setStatus] = useState<RecorderStatus>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [message, setMessage] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const [diagnostics, setDiagnostics] = useState<RecordingDiagnostics | undefined>(undefined)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [micPrompt, setMicPrompt] = useState<MicFailure | undefined>(undefined)
  const micResolveRef = useRef<((choice: MicChoice) => void) | undefined>(undefined)
  // The countdown awaits for seconds; afterwards it must start with the source, region and
  // settings chosen by then, not the ones from the render where it began.
  const latestStartRef = useRef<{ start: () => Promise<void>; enabled: boolean }>({
    start: () => Promise.resolve(),
    enabled: false
  })

  useEffect(() => {
    void window.api
      .diagnosticsGetInfo()
      .then((info) =>
        window.api.diagnosticsLog(
          `Renderer ready: v${__APP_VERSION__} (${__BUILD_COMMIT__}) built ${__BUILD_TIME__} | ${info.platform} ${info.osRelease} | panel capture ${info.captureMode}`
        )
      )
      .catch(() => undefined)
  }, [])

  useEffect(
    () => () => {
      if (timerRef.current) clearInterval(timerRef.current)
      micResolveRef.current?.('cancel')
      void recorderRef.current?.stop()
    },
    []
  )

  useEffect(() => window.api.onShortcutAction((action) => shortcutHandlerRef.current(action)), [])

  const updateStatus = (next: Exclude<RecorderStatus, 'idle'>): void => {
    const now = Date.now()
    if (statusRef.current === 'recording' && next !== 'recording') {
      accumulatedMsRef.current += now - activeStartedAtRef.current
    }
    if (statusRef.current !== 'recording' && next === 'recording') {
      activeStartedAtRef.current = now
    }
    statusRef.current = next
    setStatus(next)
  }

  const updateElapsed = (): void => {
    const activeMs = statusRef.current === 'recording' ? Date.now() - activeStartedAtRef.current : 0
    setElapsed(Math.floor((accumulatedMsRef.current + activeMs) / 1000))
  }

  const answerMic = (choice: MicChoice): void => {
    const resolve = micResolveRef.current
    micResolveRef.current = undefined
    setMicPrompt(undefined)
    resolve?.(choice)
  }

  const start = async (): Promise<void> => {
    if (startingRef.current) return
    startingRef.current = true
    setMessage('')
    setWarnings([])
    setDiagnostics(undefined)
    setElapsed(0)
    accumulatedMsRef.current = 0
    statusRef.current = 'idle'
    const dimensions: Record<typeof resolution, [number, number]> = {
      '1080p': [1920, 1080],
      '1440p': [2560, 1440],
      '4K': [3840, 2160]
    }
    const [width, height] = dimensions[resolution]
    const recorder = new ScreenRecorder({
      onStatus: updateStatus,
      onError: setMessage,
      onWarning: (warning) =>
        setWarnings((current) => (current.includes(warning) ? current : [...current, warning])),
      onDiagnostics: setDiagnostics,
      onMimeType: () => undefined,
      onRealFps: () => undefined,
      onFile: (filePath) => {
        setMessage(`Saved: ${fileNameOf(filePath)}`)
        void rememberRecording(filePath, accumulatedMsRef.current)
      },
      onStopped: () => {
        updateElapsed()
        if (timerRef.current) clearInterval(timerRef.current)
        timerRef.current = undefined
        recorderRef.current = undefined
        statusRef.current = 'idle'
        setStatus('idle')
        useRecorderStore.getState().bumpRecoveryRevision()
      }
    })
    recorderRef.current = recorder
    try {
      await recorder.start({
        sourceId,
        fps,
        width,
        height,
        audioDeviceId,
        noiseSuppression,
        region: captureMode === 'region' ? region : undefined,
        onMicFailure: (failure) =>
          new Promise<MicChoice>((resolve) => {
            micResolveRef.current = resolve
            setMicPrompt(failure)
          })
      })
      // Stop may have been pressed while starting; then the recorder is already gone.
      if (recorderRef.current === recorder) {
        timerRef.current = setInterval(updateElapsed, 250)
      }
      startingRef.current = false
    } catch (error) {
      startingRef.current = false
      answerMic('cancel')
      if (recorderRef.current === recorder) recorderRef.current = undefined
      statusRef.current = 'idle'
      setStatus('idle')
      if (error instanceof RecordingCancelledError) return
      void window.api
        .diagnosticsLog(`Start failed: ${ipcErrorMessage(error, String(error))}`.slice(0, 1900))
        .catch(() => undefined)
      setMessage(startErrorText(error))
    }
  }

  const rememberRecording = async (filePath: string, durationMs: number): Promise<void> => {
    try {
      const list = await window.api.recentAdd(filePath, durationMs)
      useRecorderStore.getState().setRecent(list)
      if (useRecorderStore.getState().openFolderAfterSave) await window.api.recentShow(filePath)
    } catch {
      // The recording is saved, only the recent list could not be updated.
    }
  }

  const begin = async (): Promise<void> => {
    if (startingRef.current || countdown !== null) return
    const seconds = useRecorderStore.getState().countdownSeconds
    if (seconds > 0) {
      countdownCancelled.current = false
      setMessage('')
      const finished = await runCountdown(
        seconds,
        setCountdown,
        () => countdownCancelled.current,
        (ms) => new Promise((resolve) => setTimeout(resolve, ms))
      )
      setCountdown(null)
      if (!finished) return
      const latest = latestStartRef.current
      if (!latest.enabled) return
      await latest.start()
      return
    }
    await start()
  }

  const cancelCountdown = (): void => {
    countdownCancelled.current = true
  }

  const stop = (): void => {
    answerMic('cancel')
    recorderRef.current?.stop().catch((error: unknown) => {
      void window.api
        .diagnosticsLog(`Stop failed: ${ipcErrorMessage(error, String(error))}`.slice(0, 1900))
        .catch(() => undefined)
      setMessage('Could not stop the recording.')
      if (timerRef.current) clearInterval(timerRef.current)
      timerRef.current = undefined
      recorderRef.current = undefined
      statusRef.current = 'idle'
      setStatus('idle')
    })
  }
  const pause = (): void => recorderRef.current?.pause()
  const resume = (): void => recorderRef.current?.resume()
  const sourceMatchesMode =
    captureMode === 'window' ? sourceId.startsWith('window:') : sourceId.startsWith('screen:')
  const enabled =
    sourceMatchesMode && saveDir.length > 0 && (captureMode !== 'region' || region !== undefined)
  latestStartRef.current = { start, enabled }
  const isActive = status !== 'idle'
  const counting = countdown !== null
  shortcutHandlerRef.current = (action): void => {
    if (action === 'pauseResume') {
      if (statusRef.current === 'recording') pause()
      else if (statusRef.current === 'paused') resume()
      return
    }
    if (counting) cancelCountdown()
    else if (statusRef.current === 'recording' || statusRef.current === 'paused') stop()
    else if (statusRef.current === 'idle' && enabled) void begin()
  }
  const micLevel = diagnostics
    ? Math.min(1, Math.max(diagnostics.audio.rawLevel, diagnostics.audio.processedLevel) * 2)
    : 0
  const timer = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`

  return (
    <div className="flex min-h-0 flex-col">
      <div className="min-h-0 shrink overflow-y-auto">
        {isActive && (
          <div className="mb-2 rounded-lg border border-[var(--border)] bg-[var(--panel-hover)] px-3 py-2 text-xs">
            <span>
              {status === 'paused'
                ? 'Paused'
                : status === 'stopping'
                  ? 'Saving recording'
                  : status === 'starting'
                    ? 'Starting'
                    : 'Recording'}{' '}
              {timer}
            </span>
            {status === 'stopping' && (
              <div
                className="mt-2 h-1.5 overflow-hidden rounded bg-[var(--border)]"
                role="progressbar"
                aria-label="Saving recording"
              >
                <div className="h-full w-1/3 animate-pulse rounded bg-[var(--accent)]" />
              </div>
            )}
            {diagnostics?.audio.requested && (
              <div
                className="mt-2 h-1.5 overflow-hidden rounded bg-[var(--border)]"
                aria-label="Microphone level"
              >
                <div
                  className="h-full bg-[var(--accent)]"
                  style={{ width: `${Math.round(micLevel * 100)}%` }}
                />
              </div>
            )}
          </div>
        )}
        {warnings.length > 0 && (
          <ul
            role="alert"
            className="mb-2 rounded-lg border border-[var(--danger-border)] px-3 py-2 text-xs text-[var(--danger)]"
          >
            {warnings.map((warning) => (
              <li key={warning} className="truncate" title={warning}>
                {warning}
              </li>
            ))}
          </ul>
        )}
        {micPrompt && (
          <div
            role="alertdialog"
            aria-label="Microphone problem"
            className="mb-2 rounded-lg border border-[var(--danger-border)] px-3 py-2 text-xs"
          >
            <p className="mb-2 truncate text-[var(--danger)]">{micPrompt.message}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => answerMic('retry')}
                className="rounded border border-[var(--border)] px-2 py-1"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => answerMic('video-only')}
                className="rounded border border-[var(--border)] px-2 py-1"
              >
                Record without audio
              </button>
              <button
                type="button"
                onClick={() => answerMic('cancel')}
                className="rounded border border-[var(--border)] px-2 py-1"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {message && (
          <div
            role="status"
            title={message}
            className="mb-2 truncate rounded-lg border border-[var(--border)] px-3 py-2 text-xs text-[var(--muted)]"
          >
            {message}
          </div>
        )}
      </div>
      {!isActive && counting ? (
        <button
          type="button"
          onClick={cancelCountdown}
          className="flex h-11 w-full shrink-0 items-center justify-center gap-3 rounded-lg border border-[var(--accent)] text-sm font-semibold"
        >
          <span className="text-2xl tabular-nums" role="timer" aria-live="polite">
            {countdown}
          </span>
          Click to cancel
        </button>
      ) : !isActive ? (
        <button
          type="button"
          disabled={!enabled}
          title={`Start recording (${showShortcut(shortcuts.startStop)})`}
          onClick={() => void begin()}
          className="flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] text-sm font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)] disabled:bg-[var(--border)] disabled:text-[var(--muted)]"
        >
          <Circle className="size-4" aria-hidden="true" />
          {captureMode === 'window'
            ? 'Start Window Recording'
            : captureMode === 'region'
              ? 'Start Region Recording'
              : 'Start Screen Recording'}
          <span className="text-xs font-normal opacity-80">
            {showShortcut(shortcuts.startStop)}
          </span>
        </button>
      ) : (
        <div className="grid shrink-0 grid-cols-3 gap-2">
          {status === 'paused' ? (
            <button
              type="button"
              onClick={resume}
              title={`Resume (${showShortcut(shortcuts.pauseResume)})`}
              className="flex h-10 items-center justify-center gap-1 rounded-lg border border-[var(--border)] text-sm"
            >
              <Play className="size-4" /> Resume
            </button>
          ) : (
            <button
              type="button"
              disabled={status !== 'recording'}
              onClick={pause}
              title={`Pause (${showShortcut(shortcuts.pauseResume)})`}
              className="flex h-10 items-center justify-center gap-1 rounded-lg border border-[var(--border)] text-sm disabled:text-[var(--muted)]"
            >
              <Pause className="size-4" /> Pause
            </button>
          )}
          <button
            type="button"
            disabled={status === 'stopping'}
            onClick={stop}
            title={`Stop (${showShortcut(shortcuts.startStop)})`}
            className="flex h-10 items-center justify-center gap-1 rounded-lg border border-[var(--border)] text-sm disabled:text-[var(--muted)]"
          >
            <Square className="size-4" /> Stop
          </button>
          <div className="flex h-10 items-center justify-center text-xs text-[var(--muted)]">
            {timer}
          </div>
        </div>
      )}
    </div>
  )
})
