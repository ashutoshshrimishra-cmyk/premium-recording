/**
 * Short, plain one-line messages for the main window. Technical details (paths, codecs, error
 * names, IPC wrappers) go to the log only.
 */
import { ipcErrorMessage } from './ipcError'

/** File name without its folder, for the "Saved" message. */
export function fileNameOf(filePath: string): string {
  return filePath.split(/[\\/]/).pop() || filePath
}

const START_RULES: Array<[RegExp, string]> = [
  [/cancel/i, 'Recording was cancelled.'],
  [/already in progress/i, 'A recording is already running.'],
  [/no longer available|source.*(gone|vanished)/i, 'That screen or window is gone. Pick it again.'],
  [/capture was refused|NotAllowedError/i, 'Screen capture was blocked.'],
  [
    /could not capture the screen|no video track|delivered no picture/i,
    'Screen could not be captured.'
  ],
  [/region/i, 'Region could not be recorded.'],
  [/no microphone audio|microphone|audio context|audio pipeline/i, 'Microphone could not be used.'],
  [/no supported screen recording format/i, 'Recording is not supported on this PC.'],
  [/disk full|ENOSPC|no free space/i, 'Not enough disk space.'],
  [/permission denied|EACCES|EPERM|EROFS/i, 'Cannot write to the save folder.'],
  [/save folder|ENOENT/i, 'Save folder is not available.'],
  [/annotation/i, 'Annotation panel could not open.']
]

/** One line for a recording that failed to start. */
export function startErrorText(error: unknown): string {
  const raw = ipcErrorMessage(error, '')
  for (const [pattern, text] of START_RULES) if (pattern.test(raw)) return text
  return 'Recording could not start.'
}

/** One line for a recovery action that failed. */
export function recoveryErrorText(error: unknown, action: 'recover' | 'delete' | 'show'): string {
  const raw = ipcErrorMessage(error, '')
  if (/empty/i.test(raw)) return 'It was empty and has been removed.'
  if (/in progress/i.test(raw)) return 'Stop the recording first.'
  if (action === 'recover') return 'Could not recover the recording.'
  if (action === 'delete') return 'Could not delete the file.'
  return 'Could not open the folder.'
}
