import { ipcErrorMessage } from './ipcError'

export type MicFailureKind = 'denied' | 'not-found' | 'in-use' | 'other'

export interface MicFailure {
  kind: MicFailureKind
  /** One short line for the user. */
  message: string
  /** Technical detail for the log. */
  detail: string
}

export class RecordingCancelledError extends Error {
  constructor(cause?: unknown) {
    super('Recording was cancelled', { cause })
    this.name = 'RecordingCancelledError'
  }
}

export type MicChoice = 'retry' | 'video-only' | 'cancel'

export function classifyMicFailure(error: unknown): MicFailure {
  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name: unknown }).name)
      : ''
  const detail = `${name ? `${name}: ` : ''}${error instanceof Error ? error.message : String(error)}`
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return { kind: 'denied', message: 'Microphone access is blocked.', detail }
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return { kind: 'not-found', message: 'Microphone not found.', detail }
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return { kind: 'in-use', message: 'Microphone is busy in another app.', detail }
  }
  return { kind: 'other', message: 'Microphone could not be opened.', detail }
}

export async function openMicrophoneWithFallback<T>(
  open: () => Promise<T>,
  askUser: (failure: MicFailure) => Promise<MicChoice>,
  isCancelled: () => boolean
): Promise<{ microphone?: T; videoOnly: boolean }> {
  for (;;) {
    try {
      return { microphone: await open(), videoOnly: false }
    } catch (error) {
      const choice = await askUser(classifyMicFailure(error))
      if (choice === 'cancel' || isCancelled()) throw new RecordingCancelledError(error)
      if (choice === 'video-only') return { videoOnly: true }
    }
  }
}

export function chunkWriteFailureMessage(error: Error, savedPath?: string): string {
  return savedPath
    ? `Chunk write failed: ${error.message}. The partial recording was kept at ${savedPath}`
    : `Chunk write failed: ${error.message}. Any data already written was kept.`
}

export type StopOutcome =
  | { kind: 'saved'; filePath: string }
  | {
      kind: 'error'
      /** Technical detail for the log. */
      message: string
      /** One short line for the user. */
      userMessage: string
      keptAtPath: boolean
      preservedPath?: string
    }

/** Result of the main process stop call (see recordingStopOutputSchema). */
export type StopResult =
  | { ok: true; filePath: string }
  | { ok: false; code: string; message: string; preservedPath?: string }

export const RECOVERY_HINT = 'Use Recover in the "Unfinished recordings" list to save it.'

export const SAVE_FAILED_TEXT = 'Recording could not be saved.'
export const SAVE_RECOVERABLE_TEXT = 'Saving failed. Use Recover to restore it.'
export const SAVE_KEPT_TEXT = 'Saving failed, but the file was kept.'
export const SAVED_PARTLY_TEXT = 'Saved, but part of the recording may be missing.'
export const NOTHING_RECORDED_TEXT = 'Nothing was recorded.'

/**
 * Closes the recording file. Chunk write errors never request a discard, so the partial data
 * stays on disk. A failed stop names the kept .part and points to recovery. A rejected stop call
 * (IPC failure) still produces an error outcome, so the caller can always reset the UI.
 */
export async function closeRecordingFile(
  stop: (args: { discard: boolean }) => Promise<StopResult>,
  chunkWriteError: Error | undefined
): Promise<StopOutcome> {
  let result: StopResult
  try {
    result = await stop({ discard: false })
  } catch (error) {
    result = {
      ok: false,
      code: 'error',
      message: ipcErrorMessage(error, 'Could not close the recording')
    }
  }
  if (result.ok) {
    if (chunkWriteError) {
      return {
        kind: 'error',
        message: chunkWriteFailureMessage(chunkWriteError, result.filePath),
        userMessage: SAVED_PARTLY_TEXT,
        keptAtPath: true
      }
    }
    return { kind: 'saved', filePath: result.filePath }
  }
  const preservedPath = result.preservedPath
  if (!preservedPath) {
    return {
      kind: 'error',
      message: chunkWriteError ? chunkWriteFailureMessage(chunkWriteError) : result.message,
      userMessage:
        result.code === 'empty' && !chunkWriteError ? NOTHING_RECORDED_TEXT : SAVE_FAILED_TEXT,
      keptAtPath: false
    }
  }
  const reason = chunkWriteError
    ? `Chunk write failed: ${chunkWriteError.message}. ${result.message}`
    : result.message
  const recoverable = /\.part$/i.test(preservedPath)
  return {
    kind: 'error',
    message: recoverable ? `${reason}. ${RECOVERY_HINT}` : reason,
    userMessage: recoverable ? SAVE_RECOVERABLE_TEXT : SAVE_KEPT_TEXT,
    keptAtPath: true,
    preservedPath
  }
}
