import { describe, expect, it, vi } from 'vitest'
import {
  fileNameOf,
  recoveryErrorText,
  startErrorText
} from '../src/renderer/src/recorder/userMessages'
import {
  NOTHING_RECORDED_TEXT,
  SAVED_PARTLY_TEXT,
  SAVE_FAILED_TEXT,
  SAVE_KEPT_TEXT,
  SAVE_RECOVERABLE_TEXT,
  classifyMicFailure,
  closeRecordingFile
} from '../src/renderer/src/recorder/micFallback'
import {
  MIC_DISCONNECTED_MESSAGE,
  captureEndedMessage
} from '../src/renderer/src/recorder/trackEvents'

const oneLine = (text: string): void => {
  expect(text).not.toMatch(/\n/)
  expect(text).not.toMatch(/[A-Z]:\\|Error invoking|video\/|codecs|Error:/)
  expect(text.length).toBeLessThanOrEqual(60)
}

describe('startErrorText', () => {
  it.each([
    [
      "Error invoking remote method 'recording:start': Error: Disk full: less than 100 MB is available",
      'Not enough disk space.'
    ],
    [
      'Screen capture was refused. The selected screen or window may have closed (NotAllowedError Permission denied)',
      'Screen capture was blocked.'
    ],
    ['Could not use the selected microphone: NotReadableError', 'Microphone could not be used.'],
    [
      "Error invoking remote method 'recording:select-source': Error: The selected screen or window is no longer available. Refresh the list and select it again.",
      'That screen or window is gone. Pick it again.'
    ],
    ['A recording is already in progress', 'A recording is already running.'],
    [
      'This system has no supported screen recording format',
      'Recording is not supported on this PC.'
    ],
    ['something strange at C:\\x\\y', 'Recording could not start.']
  ])('%s', (raw, expected) => {
    const text = startErrorText(new Error(raw))
    expect(text).toBe(expected)
    oneLine(text)
  })
})

describe('short user messages', () => {
  it('names only the file when saved', () => {
    expect(fileNameOf('C:\\Users\\me\\Videos\\rec 1.mp4')).toBe('rec 1.mp4')
    expect(fileNameOf('/home/me/rec.webm')).toBe('rec.webm')
  })

  it('keeps mic, capture and recovery messages to one plain line', () => {
    for (const name of ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'TypeError']) {
      const failure = classifyMicFailure(Object.assign(new Error('raw detail'), { name }))
      oneLine(failure.message)
      expect(failure.detail).toContain('raw detail')
    }
    oneLine(MIC_DISCONNECTED_MESSAGE)
    for (const kind of ['screen', 'window', 'unknown'] as const) oneLine(captureEndedMessage(kind))
    oneLine(
      recoveryErrorText(
        new Error('The partial recording was empty and has been removed'),
        'recover'
      )
    )
    oneLine(recoveryErrorText(new Error('EPERM C:\\a.part'), 'delete'))
  })

  it('gives every save outcome a short user line', async () => {
    const cases: Array<[unknown, Error | undefined, string]> = [
      [{ ok: true, filePath: 'C:\\a.webm' }, new Error('disk full'), SAVED_PARTLY_TEXT],
      [{ ok: false, code: 'empty', message: 'empty' }, undefined, NOTHING_RECORDED_TEXT],
      [{ ok: false, code: 'error', message: 'boom' }, undefined, SAVE_FAILED_TEXT],
      [
        { ok: false, code: 'save-failed', message: 'x', preservedPath: 'D:\\r.mp4.part' },
        undefined,
        SAVE_RECOVERABLE_TEXT
      ],
      [
        { ok: false, code: 'save-failed', message: 'x', preservedPath: 'D:\\r.mp4' },
        undefined,
        SAVE_KEPT_TEXT
      ]
    ]
    for (const [result, chunkError, expected] of cases) {
      const outcome = await closeRecordingFile(vi.fn().mockResolvedValue(result), chunkError)
      expect(outcome.kind === 'error' && outcome.userMessage).toBe(expected)
    }
  })
})
