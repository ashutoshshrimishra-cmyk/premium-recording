import type { OverlayPenType } from '../../../shared/ipc-schemas'

/** Pure stroke rules for the freehand pen styles. No DOM access, so it is unit tested. */

export type PenType = OverlayPenType

export const DEFAULT_PEN_TYPE: PenType = 'ballpoint'

/** Angle of the flat nib (radians, screen coordinates): a nib held at 45 degrees, like '/'. */
export const NIB_ANGLE = -Math.PI / 4
/** The thinnest a nib stroke gets (moving along the nib edge), as a share of the nib width. */
export const NIB_MIN_RATIO = 0.18

export interface PenStroke {
  /** Line width in pixels. For the nib this is the nib length. */
  lineWidth: number
  /** Opacity of the whole stroke. Applied once, so overlaps within one stroke do not darken. */
  alpha: number
  lineCap: CanvasLineCap
  lineJoin: CanvasLineJoin
  /** Number of smoothing passes over the points before drawing. */
  smoothing: number
  /** Draw through point midpoints with quadratic curves instead of straight segments. */
  curved: boolean
}

/**
 * Stroke parameters for a pen style. `undefined` (annotations made before pen types existed) and
 * 'ballpoint' return the original pen: the chosen width, opaque, round caps, no smoothing.
 */
export function penStroke(penType: PenType | undefined, width: number): PenStroke {
  switch (penType) {
    case 'gel':
      return {
        lineWidth: width * 1.4,
        alpha: 1,
        lineCap: 'round',
        lineJoin: 'round',
        smoothing: 1,
        curved: true
      }
    case 'marker':
      return {
        lineWidth: width * 2.5,
        alpha: 0.9,
        lineCap: 'round',
        lineJoin: 'round',
        smoothing: 1,
        curved: true
      }
    case 'highlighter':
      return {
        lineWidth: Math.max(12, width * 4),
        alpha: 0.35,
        lineCap: 'butt',
        lineJoin: 'round',
        smoothing: 1,
        curved: true
      }
    case 'nib':
      return {
        lineWidth: width * 2,
        alpha: 1,
        lineCap: 'round',
        lineJoin: 'round',
        smoothing: 1,
        curved: false
      }
    default:
      return {
        lineWidth: width,
        alpha: 1,
        lineCap: 'round',
        lineJoin: 'round',
        smoothing: 0,
        curved: false
      }
  }
}

/** The widest the stroke can appear, used for bounds and hit tests. */
export function penVisualWidth(penType: PenType | undefined, width: number): number {
  return penStroke(penType, width).lineWidth
}

/**
 * Width of a flat nib stroke moving in direction (dx, dy). Moving across the nib gives the full
 * width, moving along the nib edge gives the minimum.
 */
export function nibWidth(dx: number, dy: number, nib: number, angle = NIB_ANGLE): number {
  const min = nib * NIB_MIN_RATIO
  if (dx === 0 && dy === 0) return min
  const direction = Math.atan2(dy, dx)
  return Math.max(min, nib * Math.abs(Math.sin(direction - angle)))
}

export interface Pt {
  x: number
  y: number
}

/** Light [1, 2, 1] / 4 smoothing. The first and last points stay where they are. */
export function smoothPoints<T extends Pt>(points: readonly T[], passes: number): Pt[] {
  let current: Pt[] = points.map((p) => ({ x: p.x, y: p.y }))
  for (let pass = 0; pass < passes && current.length > 2; pass++) {
    const next: Pt[] = [current[0]]
    for (let i = 1; i < current.length - 1; i++) {
      next.push({
        x: (current[i - 1].x + 2 * current[i].x + current[i + 1].x) / 4,
        y: (current[i - 1].y + 2 * current[i].y + current[i + 1].y) / 4
      })
    }
    next.push(current[current.length - 1])
    current = next
  }
  return current
}

/**
 * The area swept by a flat nib between consecutive points, as one quadrilateral per segment.
 * Every polygon is counter-clockwise (positive signed area in screen coordinates), so filling them
 * as one path with the nonzero rule gives their union without holes.
 */
export function nibPolygons(points: readonly Pt[], nib: number, angle = NIB_ANGLE): Pt[][] {
  const hx = (Math.cos(angle) * nib) / 2
  const hy = (Math.sin(angle) * nib) / 2
  const polygons: Pt[][] = []
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    if (a.x === b.x && a.y === b.y) continue
    const quad: Pt[] = [
      { x: a.x + hx, y: a.y + hy },
      { x: b.x + hx, y: b.y + hy },
      { x: b.x - hx, y: b.y - hy },
      { x: a.x - hx, y: a.y - hy }
    ]
    if (signedArea(quad) < 0) quad.reverse()
    polygons.push(quad)
  }
  return polygons
}

export function signedArea(polygon: readonly Pt[]): number {
  let sum = 0
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i]
    const q = polygon[(i + 1) % polygon.length]
    sum += p.x * q.y - q.x * p.y
  }
  return sum / 2
}
