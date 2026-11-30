/** Size of the main window, clamped so it fits the work area of small screens (e.g. 1366x768). */

export const MAIN_WINDOW_SIZE = { width: 900, height: 670 }
export const MAIN_WINDOW_MIN_SIZE = { width: 760, height: 560 }

export interface WindowSize {
  width: number
  height: number
  minWidth: number
  minHeight: number
}

export function mainWindowSize(workArea: { width: number; height: number }): WindowSize {
  const fit = (wanted: number, available: number): number =>
    Number.isFinite(available) && available > 0 ? Math.min(wanted, Math.floor(available)) : wanted
  const width = fit(MAIN_WINDOW_SIZE.width, workArea.width)
  const height = fit(MAIN_WINDOW_SIZE.height, workArea.height)
  return {
    width,
    height,
    minWidth: Math.min(MAIN_WINDOW_MIN_SIZE.width, width),
    minHeight: Math.min(MAIN_WINDOW_MIN_SIZE.height, height)
  }
}
