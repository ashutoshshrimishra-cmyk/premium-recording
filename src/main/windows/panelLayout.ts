import {
  ROUND_DOT_WINDOW,
  ROUND_POPOVER_GAP,
  ROUND_POPOVER_WIDTH,
  ROUND_SIZE
} from '../../shared/roundPanel'

export type PanelDock = 'right' | 'left' | 'top' | 'bottom' | 'round'
export type RoundSide = 'left' | 'right'

export const PANEL_DOCKS: readonly PanelDock[] = ['right', 'left', 'top', 'bottom', 'round']
export const DEFAULT_PANEL_DOCK: PanelDock = 'right'

/**
 * Reads the saved panel layout. Values saved by older versions (the four docks) load unchanged;
 * anything unknown or corrupt falls back to the default right dock.
 */
export function parseStoredDock(value: unknown): PanelDock {
  return typeof value === 'string' && (PANEL_DOCKS as readonly string[]).includes(value)
    ? (value as PanelDock)
    : DEFAULT_PANEL_DOCK
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface DisplayLike {
  id: number
  bounds: Rect
  workArea: Rect
}

export const PANEL_MARGIN = 12
export const PANEL_TOOLS_WIDTH = 84
export const PANEL_EXPANDED_WIDTH = 280
export const PANEL_MAX_HEIGHT = 780
export const PANEL_HORIZONTAL_MAX_WIDTH = 960
export const PANEL_HORIZONTAL_HEIGHT = 132
/** Horizontal docks grow by one row for the pen controls while the Draw tool is selected. */
export const PANEL_HORIZONTAL_EXPANDED_HEIGHT = 188

const clamp = (value: number, min: number, max: number): number =>
  Math.round(Math.min(Math.max(value, min), Math.max(min, max)))

/**
 * Finds the display that is being recorded. Tries the exact display id, then the index of a
 * 'screen:N:0' source id, then the primary display. Only returns undefined without any display.
 */
export function resolveDisplay<T extends { id: number }>(
  sourceDisplayId: string,
  sourceId: string,
  displays: readonly T[],
  primary: T | undefined
): T | undefined {
  if (sourceDisplayId) {
    const exact = displays.find((display) => String(display.id) === sourceDisplayId)
    if (exact) return exact
  }
  const match = /^screen:(\d+):/.exec(sourceId)
  if (match) {
    const byIndex = displays[Number(match[1])]
    if (byIndex) return byIndex
  }
  return primary ?? displays[0]
}

/** Panel size for a dock. Vertical docks are narrow and tall, horizontal docks are wide and short. */
export function panelSize(dock: PanelDock, expanded: boolean, workArea: Rect): Rect {
  if (dock === 'round') {
    // The collapsed round panel is a square around the circle; roundBounds adds the popover.
    const size = Math.min(ROUND_SIZE, workArea.width, workArea.height)
    return { x: 0, y: 0, width: size, height: size }
  }
  if (dock === 'left' || dock === 'right') {
    return {
      x: 0,
      y: 0,
      width: expanded ? PANEL_EXPANDED_WIDTH : PANEL_TOOLS_WIDTH,
      height: Math.min(PANEL_MAX_HEIGHT, workArea.height - PANEL_MARGIN * 2)
    }
  }
  return {
    x: 0,
    y: 0,
    width: Math.min(PANEL_HORIZONTAL_MAX_WIDTH, workArea.width - PANEL_MARGIN * 2),
    height: expanded ? PANEL_HORIZONTAL_EXPANDED_HEIGHT : PANEL_HORIZONTAL_HEIGHT
  }
}

/** Bounds of a panel docked to one edge of the work area, centered on the other axis. */
export function dockBounds(
  workArea: Rect,
  dock: PanelDock,
  size: { width: number; height: number }
): Rect {
  const width = Math.min(size.width, workArea.width)
  const height = Math.min(size.height, workArea.height)
  let x: number
  let y: number
  if (dock === 'right') {
    x = workArea.x + workArea.width - width - PANEL_MARGIN
    y = workArea.y + (workArea.height - height) / 2
  } else if (dock === 'left') {
    x = workArea.x + PANEL_MARGIN
    y = workArea.y + (workArea.height - height) / 2
  } else if (dock === 'round') {
    x = workArea.x + (workArea.width - width) / 2
    y = workArea.y + (workArea.height - height) / 2
  } else if (dock === 'top') {
    x = workArea.x + (workArea.width - width) / 2
    y = workArea.y + PANEL_MARGIN
  } else {
    x = workArea.x + (workArea.width - width) / 2
    y = workArea.y + workArea.height - height - PANEL_MARGIN
  }
  return {
    x: clamp(x, workArea.x, workArea.x + workArea.width - width),
    y: clamp(y, workArea.y, workArea.y + workArea.height - height),
    width,
    height
  }
}

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/** Moves and shrinks bounds so they lie fully inside the work area that they overlap the most. */
export function clampToDisplays(bounds: Rect, workAreas: readonly Rect[]): Rect {
  if (workAreas.length === 0) return bounds
  const centerX = bounds.x + bounds.width / 2
  const centerY = bounds.y + bounds.height / 2
  const distance = (area: Rect): number => {
    const dx = Math.max(area.x - centerX, 0, centerX - (area.x + area.width))
    const dy = Math.max(area.y - centerY, 0, centerY - (area.y + area.height))
    return dx * dx + dy * dy
  }
  // The display with the largest overlap wins, otherwise the closest one.
  let best = workAreas[0]
  let bestOverlap = -1
  let bestDistance = Infinity
  for (const area of workAreas) {
    const overlap = overlapArea(bounds, area)
    const gap = distance(area)
    if (overlap > bestOverlap || (overlap === bestOverlap && gap < bestDistance)) {
      best = area
      bestOverlap = overlap
      bestDistance = gap
    }
  }
  const width = Math.min(bounds.width, best.width)
  const height = Math.min(bounds.height, best.height)
  return {
    x: clamp(bounds.x, best.x, best.x + best.width - width),
    y: clamp(bounds.y, best.y, best.y + best.height - height),
    width,
    height
  }
}

/** Changes the panel width when it expands or collapses while the docked edge stays in place. */
export function resizeKeepingEdge(bounds: Rect, width: number, dock: PanelDock): Rect {
  const x = dock === 'right' ? bounds.x + bounds.width - width : bounds.x
  return { ...bounds, x, width }
}

/** Changes the panel height of a horizontal dock while the docked edge stays in place. */
export function resizeHeightKeepingEdge(bounds: Rect, height: number, dock: PanelDock): Rect {
  const y = dock === 'bottom' ? bounds.y + bounds.height - height : bounds.y
  return { ...bounds, y, height }
}

/**
 * Top-left corner the edge-docked panel has when collapsed, keeping its docked edge. The panel
 * always reopens collapsed, so saving this (instead of the expanded corner) keeps a right or
 * bottom docked panel from moving inwards on every recording.
 */
export function collapsedPanelOrigin(bounds: Rect, dock: PanelDock): { x: number; y: number } {
  if (dock === 'left' || dock === 'right') {
    const { x, y } = resizeKeepingEdge(bounds, PANEL_TOOLS_WIDTH, dock)
    return { x, y }
  }
  if (dock === 'top' || dock === 'bottom') {
    const { x, y } = resizeHeightKeepingEdge(bounds, PANEL_HORIZONTAL_HEIGHT, dock)
    return { x, y }
  }
  return { x: bounds.x, y: bounds.y }
}

/** Extra width of the round panel while its options popover is open. */
export const ROUND_POPOVER_EXTRA = ROUND_POPOVER_GAP + ROUND_POPOVER_WIDTH

/**
 * Top-left corner of the circle inside the round panel window bounds. A collapsed panel is a
 * small window around the dot, which sits where the center of the circle is.
 */
export function roundCircleOrigin(
  bounds: Rect,
  side: RoundSide,
  expanded: boolean,
  collapsed = false
): { x: number; y: number } {
  if (collapsed) return roundOriginFromCenter(bounds)
  return {
    x: expanded && side === 'left' ? bounds.x + ROUND_POPOVER_EXTRA : bounds.x,
    y: bounds.y
  }
}

/** Puts the circle of a panel at `bounds` (any layout) centered on the same point. */
export function roundOriginFromCenter(bounds: Rect): { x: number; y: number } {
  return {
    x: Math.round(bounds.x + bounds.width / 2 - ROUND_SIZE / 2),
    y: Math.round(bounds.y + bounds.height / 2 - ROUND_SIZE / 2)
  }
}

/**
 * Window bounds of the round panel with its circle at `circle`. The circle is kept inside the
 * work area. An open popover goes to the right of the circle when it fits, otherwise to the left,
 * so the circle does not move when the popover opens or closes. `keepSide` forces the popover side
 * (used when only re-fitting to a changed display, because the panel renderer draws its layout for
 * the side it was last told and would otherwise not match the window shape). A collapsed panel is
 * the dot window centered on the circle's center, without the popover.
 */
export function roundBounds(
  circle: { x: number; y: number },
  expanded: boolean,
  workArea: Rect,
  keepSide?: RoundSide,
  collapsed = false
): { bounds: Rect; side: RoundSide } {
  const size = Math.min(ROUND_SIZE, workArea.width, workArea.height)
  if (collapsed) {
    const dot = Math.min(ROUND_DOT_WINDOW, workArea.width, workArea.height)
    const offset = (size - dot) / 2
    return {
      bounds: {
        x: clamp(circle.x + offset, workArea.x, workArea.x + workArea.width - dot),
        y: clamp(circle.y + offset, workArea.y, workArea.y + workArea.height - dot),
        width: dot,
        height: dot
      },
      side: keepSide ?? 'right'
    }
  }
  const cx = clamp(circle.x, workArea.x, workArea.x + workArea.width - size)
  const cy = clamp(circle.y, workArea.y, workArea.y + workArea.height - size)
  if (!expanded) return { bounds: { x: cx, y: cy, width: size, height: size }, side: 'right' }
  const roomRight = workArea.x + workArea.width - (cx + size)
  const roomLeft = cx - workArea.x
  const side: RoundSide = keepSide
    ? keepSide
    : roomRight >= ROUND_POPOVER_EXTRA
      ? 'right'
      : roomLeft >= ROUND_POPOVER_EXTRA
        ? 'left'
        : roomRight >= roomLeft
          ? 'right'
          : 'left'
  const width = Math.min(size + ROUND_POPOVER_EXTRA, workArea.width)
  const x = side === 'right' ? cx : cx - ROUND_POPOVER_EXTRA
  return {
    bounds: {
      x: clamp(x, workArea.x, workArea.x + workArea.width - width),
      y: cy,
      width,
      height: size
    },
    side
  }
}

/**
 * Horizontal strips that cover a circle of diameter `size` at (offsetX, offsetY). Rows with the
 * same extent are merged. Used as the window shape, so clicks outside the circle reach the desktop.
 */
export function circleShapeRects(size: number, offsetX = 0, offsetY = 0): Rect[] {
  const r = size / 2
  const rects: Rect[] = []
  for (let row = 0; row < size; row++) {
    const dy = row + 0.5 - r
    const half = Math.sqrt(Math.max(0, r * r - dy * dy))
    const left = Math.floor(r - half)
    const right = Math.ceil(r + half)
    const last = rects[rects.length - 1]
    if (last && last.x === offsetX + left && last.width === right - left) {
      last.height += 1
    } else {
      rects.push({ x: offsetX + left, y: offsetY + row, width: right - left, height: 1 })
    }
  }
  return rects
}

/** Window shape of the round panel in window coordinates: the circle, plus the open popover. */
export function roundShapeRects(side: RoundSide, expanded: boolean, size = ROUND_SIZE): Rect[] {
  if (!expanded) return circleShapeRects(size)
  if (side === 'left') {
    return [
      { x: 0, y: 0, width: ROUND_POPOVER_WIDTH, height: size },
      ...circleShapeRects(size, ROUND_POPOVER_EXTRA)
    ]
  }
  return [
    ...circleShapeRects(size),
    { x: size + ROUND_POPOVER_GAP, y: 0, width: ROUND_POPOVER_WIDTH, height: size }
  ]
}
