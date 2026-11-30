/** Messages for capture tracks that end during a recording. */

export const MIC_DISCONNECTED_MESSAGE =
  'Microphone disconnected. Recording continues without audio.'

/** Why the video ended, named by what was captured instead of a generic "stream ended". */
export function captureEndedMessage(kind: 'screen' | 'window' | 'unknown'): string {
  if (kind === 'window') return 'The window was closed. Recording saved.'
  if (kind === 'screen') return 'The screen was disconnected. Recording saved.'
  return 'Screen capture ended. Recording saved.'
}
