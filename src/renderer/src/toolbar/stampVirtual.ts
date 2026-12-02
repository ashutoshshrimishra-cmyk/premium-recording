export const STAMP_CELL_SIZE = 40
export const STAMP_OVERSCAN = 1

export interface VirtualRange {
  start: number
  end: number
  columns: number
  totalSize: number
}

/**
 * The one mounted button that participates in the Tab order. If the logical active item is outside
 * the virtual window (for example after wheel scrolling), the first visible item becomes tabbable.
 */
export function visibleStampTabIndex(active: number, range: VirtualRange, count: number): number {
  if (count <= 0 || range.start >= range.end) return -1
  if (active >= range.start && active < range.end && active < count) return active
  return Math.min(count - 1, range.start)
}

export type StampNavigationKey =
  'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End'

/** Roving-grid target with clamped edges. Horizontal strips treat Up/Down as no-ops. */
export function nextStampIndex(
  current: number,
  key: StampNavigationKey,
  count: number,
  columns: number,
  horizontal: boolean
): number | undefined {
  if (count <= 0) return undefined
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  let next = current
  if (key === 'ArrowLeft') next--
  else if (key === 'ArrowRight') next++
  else if (!horizontal && key === 'ArrowUp') next -= Math.max(1, columns)
  else if (!horizontal && key === 'ArrowDown') next += Math.max(1, columns)
  else return undefined
  return Math.max(0, Math.min(count - 1, next))
}

export function verticalStampRange(
  count: number,
  width: number,
  height: number,
  scrollTop: number
): VirtualRange {
  const columns = Math.max(1, Math.floor(Math.max(1, width) / STAMP_CELL_SIZE))
  const rows = Math.ceil(count / columns)
  const firstRow = Math.max(0, Math.floor(scrollTop / STAMP_CELL_SIZE) - STAMP_OVERSCAN)
  const lastRow = Math.min(
    rows,
    Math.ceil((scrollTop + Math.max(1, height)) / STAMP_CELL_SIZE) + STAMP_OVERSCAN
  )
  return {
    start: Math.min(count, firstRow * columns),
    end: Math.min(count, lastRow * columns),
    columns,
    totalSize: rows * STAMP_CELL_SIZE
  }
}

export function horizontalStampRange(
  count: number,
  width: number,
  scrollLeft: number
): VirtualRange {
  const start = Math.max(0, Math.floor(scrollLeft / STAMP_CELL_SIZE) - STAMP_OVERSCAN)
  const end = Math.min(
    count,
    Math.ceil((scrollLeft + Math.max(1, width)) / STAMP_CELL_SIZE) + STAMP_OVERSCAN
  )
  return { start, end, columns: count, totalSize: count * STAMP_CELL_SIZE }
}
