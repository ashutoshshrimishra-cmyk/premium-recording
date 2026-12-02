import { arcPath } from './roundCollapse'

/**
 * Geometry of the round (radial) panel: wedge segments in a ring around a center hub.
 * Segment 0 is centered at the top and the segments go clockwise. Pure, so it is unit tested.
 */

/** Segment keys in clockwise order, starting at the top. */
export const ROUND_SEGMENTS = [
  'mouse',
  'select',
  'text',
  'draw',
  'stamp',
  'spotlight',
  'eraser',
  'format',
  'undo',
  'redo',
  'clear',
  'save',
  'stop'
] as const

export type RoundSegment = (typeof ROUND_SEGMENTS)[number]

export interface RingGeometry {
  cx: number
  cy: number
  inner: number
  outer: number
  count: number
}

/** Clockwise angle from the top (12 o'clock), in [0, 2π). Screen coordinates (y down). */
export function angleFromTop(dx: number, dy: number): number {
  const angle = Math.atan2(dx, -dy)
  return angle < 0 ? angle + Math.PI * 2 : angle
}

/** Index of the segment under (x, y), or null for the hub, outside the ring or no segments. */
export function segmentAt(x: number, y: number, ring: RingGeometry): number | null {
  if (ring.count <= 0) return null
  const dx = x - ring.cx
  const dy = y - ring.cy
  const distance = Math.hypot(dx, dy)
  if (distance < ring.inner || distance > ring.outer) return null
  const step = (Math.PI * 2) / ring.count
  return Math.floor((angleFromTop(dx, dy) + step / 2) / step) % ring.count
}

/** Angle (clockwise from the top) of the middle of a segment. */
export function segmentMidAngle(index: number, count: number): number {
  return (index * Math.PI * 2) / count
}

function polar(cx: number, cy: number, radius: number, angle: number): { x: number; y: number } {
  return { x: cx + radius * Math.sin(angle), y: cy - radius * Math.cos(angle) }
}

/** Point in the middle of a segment, where its icon goes. */
export function segmentCenter(index: number, ring: RingGeometry): { x: number; y: number } {
  return polar(ring.cx, ring.cy, (ring.inner + ring.outer) / 2, segmentMidAngle(index, ring.count))
}

const fmt = (value: number): string => (Math.round(value * 100) / 100).toString()

/**
 * SVG path of one wedge. `gap` is the empty angle (radians) between neighbours, split evenly
 * on both sides.
 */
export function wedgePath(index: number, ring: RingGeometry, gap = 0.02): string {
  const step = (Math.PI * 2) / ring.count
  const mid = segmentMidAngle(index, ring.count)
  const start = mid - step / 2 + gap / 2
  const end = mid + step / 2 - gap / 2
  const largeArc = end - start > Math.PI ? 1 : 0
  const o1 = polar(ring.cx, ring.cy, ring.outer, start)
  const o2 = polar(ring.cx, ring.cy, ring.outer, end)
  const i2 = polar(ring.cx, ring.cy, ring.inner, end)
  const i1 = polar(ring.cx, ring.cy, ring.inner, start)
  return [
    `M ${fmt(o1.x)} ${fmt(o1.y)}`,
    `A ${fmt(ring.outer)} ${fmt(ring.outer)} 0 ${largeArc} 1 ${fmt(o2.x)} ${fmt(o2.y)}`,
    `L ${fmt(i2.x)} ${fmt(i2.y)}`,
    `A ${fmt(ring.inner)} ${fmt(ring.inner)} 0 ${largeArc} 0 ${fmt(i1.x)} ${fmt(i1.y)}`,
    'Z'
  ].join(' ')
}

/**
 * Thin arc on the outer edge of a segment (inset by `inset`), marking the active tool. `margin`
 * is the angle (radians) left free at each end of the segment.
 */
export function activeArcPath(
  index: number,
  ring: RingGeometry,
  margin = 0.1,
  inset = 1.5
): string {
  const step = (Math.PI * 2) / ring.count
  const mid = segmentMidAngle(index, ring.count)
  return arcPath(
    ring.cx,
    ring.cy,
    ring.outer - inset,
    mid - step / 2 + margin,
    mid + step / 2 - margin
  )
}

export interface HubRect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Drag handle inside the hub, relative to the hub center. Electron drag regions are rectangles
 * (border-radius is ignored), so the handle must lie fully inside the hub circle or it would
 * swallow clicks on the segments around it.
 */
export function hubDragRect(hubRadius: number): HubRect {
  const r = hubRadius - 4
  const top = -r * 0.8
  const bottom = -r * 0.36
  // The top corners are the farthest from the center, so they decide the width.
  const halfWidth = Math.sqrt(r * r - top * top)
  return { x: -halfWidth, y: top, width: halfWidth * 2, height: bottom - top }
}

/** Collapse button in the middle of the hub, between the drag handle and the options button. */
export function hubCollapseRect(hubRadius: number): HubRect {
  const r = hubRadius - 4
  const top = -r * 0.36 + 2
  const bottom = r * 0.42 - 2
  const halfWidth = Math.min(30, Math.sqrt(r * r - Math.max(Math.abs(top), Math.abs(bottom)) ** 2))
  return { x: -halfWidth, y: top, width: halfWidth * 2, height: bottom - top }
}

/** Options button below the drag handle, relative to the hub center. */
export function hubButtonRect(hubRadius: number): HubRect {
  const r = hubRadius - 4
  const top = r * 0.42
  const height = Math.min(20, r * 0.4)
  const bottom = top + height
  const halfWidth = Math.min(22, Math.sqrt(r * r - bottom * bottom))
  return { x: -halfWidth, y: top, width: halfWidth * 2, height }
}

/** True when every corner of the rectangle is inside the circle of `radius` around (0, 0). */
export function rectInsideCircle(rect: HubRect, radius: number): boolean {
  const corners = [
    [rect.x, rect.y],
    [rect.x + rect.width, rect.y],
    [rect.x, rect.y + rect.height],
    [rect.x + rect.width, rect.y + rect.height]
  ]
  return corners.every(([x, y]) => x * x + y * y <= radius * radius + 1e-9)
}
