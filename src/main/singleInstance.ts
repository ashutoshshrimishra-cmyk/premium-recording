/** Pure helpers for the single-instance lock. No Electron use. */

/** What a launch tells the copy that already runs. Sent as the lock's additional data. */
export interface LaunchInfo {
  version: string
  pid: number
}

export function launchInfo(version: string, pid: number): LaunchInfo {
  return { version, pid }
}

function isLaunchInfo(data: unknown): data is LaunchInfo {
  if (typeof data !== 'object' || data === null) return false
  const { version, pid } = data as Record<string, unknown>
  return typeof version === 'string' && typeof pid === 'number'
}

/**
 * Log line for a launch that was handed over to the running copy. Copies older than this
 * feature send no data, so their version is unknown. A different version is a warning: the user
 * started a new version while an old one still runs, and the old one stays in front.
 */
export function describeSecondLaunch(
  data: unknown,
  runningVersion: string
): { level: 'info' | 'warn'; message: string } {
  if (!isLaunchInfo(data)) {
    return {
      level: 'warn',
      message: `Another launch was handed over to this copy (v${runningVersion}); its version is unknown`
    }
  }
  if (data.version !== runningVersion) {
    return {
      level: 'warn',
      message: `A launch of v${data.version} (pid ${data.pid}) was handed over to the running v${runningVersion}, which stays open. Close it to start the new version.`
    }
  }
  return {
    level: 'info',
    message: `A second launch of v${data.version} (pid ${data.pid}) was handed over to this copy`
  }
}
