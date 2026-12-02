/**
 * Pure helpers that turn a rejected IPC call into one short log line. Before this, a command that
 * failed Zod validation or the sender check reached the panel only as "That did not work." and left
 * nothing in the log.
 */

const MAX_MESSAGE = 300

interface IssueLike {
  path?: readonly PropertyKey[]
  message?: string
}

function describeIssues(issues: readonly IssueLike[]): string {
  return issues
    .slice(0, 3)
    .map((issue) => {
      const path = (issue.path ?? []).map(String).join('.')
      return path ? `${path}: ${issue.message ?? 'invalid'}` : (issue.message ?? 'invalid')
    })
    .join('; ')
}

/** Short text for an error. Zod errors list the failing fields instead of the raw JSON dump. */
export function describeIpcError(error: unknown): string {
  let text: string
  if (error instanceof Error) {
    const issues = (error as { issues?: unknown }).issues
    text =
      Array.isArray(issues) && issues.length > 0
        ? `invalid input (${describeIssues(issues as IssueLike[])})`
        : error.message
  } else {
    text = String(error)
  }
  return text.replace(/\s+/g, ' ').slice(0, MAX_MESSAGE)
}

/** Lines written for one failing call before the rest are summarised. */
export const IPC_FAILURE_REPEATS = 3
const MAX_KEYS = 100

/**
 * Returns a function that logs a failed call. The same channel and message is written
 * IPC_FAILURE_REPEATS times, then once more as a suppression notice, so a command that fails on
 * every click (or a state feed that fails ten times a second) cannot fill the log.
 */
export function createIpcFailureLogger(
  write: (message: string) => void
): (channel: string, error: unknown) => void {
  const counts = new Map<string, number>()
  return (channel, error) => {
    const message = describeIpcError(error)
    const key = `${channel}\u0000${message}`
    const count = (counts.get(key) ?? 0) + 1
    if (counts.size >= MAX_KEYS && !counts.has(key)) return
    counts.set(key, count)
    if (count <= IPC_FAILURE_REPEATS) {
      write(`IPC ${channel} rejected: ${message}`)
    } else if (count === IPC_FAILURE_REPEATS + 1) {
      write(`IPC ${channel} keeps failing with the same error, further repeats are not logged`)
    }
  }
}
