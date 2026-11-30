import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PEN_TYPE,
  NIB_ANGLE,
  NIB_MIN_RATIO,
  nibPolygons,
  nibWidth,
  penStroke,
  penVisualWidth,
  signedArea,
  smoothPoints
} from '../src/renderer/src/overlay/penStyles'
import {
  AnnotationStore,
  annotationBounds,
  hitTest,
  strokeWidth,
  type Annotation
} from '../src/renderer/src/overlay/annotationModel'
import { overlayCommandSchema, overlayPenTypeSchema } from '../src/shared/ipc-schemas'

const pen = (extra: Partial<Annotation> = {}): Annotation => ({
  id: 'a1',
  tool: 'pen',
  color: '#ff0000',
  width: 4,
  points: [
    { x: 100, y: 100 },
    { x: 200, y: 100 }
  ],
  ...extra
})

describe('penStroke', () => {
  it('keeps the original pen for ballpoint and for annotations without a pen type', () => {
    const original = {
      lineWidth: 6,
      alpha: 1,
      lineCap: 'round',
      lineJoin: 'round',
      smoothing: 0,
      curved: false
    }
    expect(penStroke(undefined, 6)).toEqual(original)
    expect(penStroke('ballpoint', 6)).toEqual(original)
    expect(DEFAULT_PEN_TYPE).toBe('ballpoint')
  })

  it('makes the gel pen slightly thicker, opaque, round and gently smoothed', () => {
    const gel = penStroke('gel', 4)
    expect(gel.lineWidth).toBeGreaterThan(4)
    expect(gel.lineWidth).toBeLessThan(8)
    expect(gel.alpha).toBe(1)
    expect(gel.lineCap).toBe('round')
    expect(gel.lineJoin).toBe('round')
    expect(gel.smoothing).toBeGreaterThan(0)
    expect(gel.curved).toBe(true)
  })

  it('makes the highlighter wide, flat and semi-transparent', () => {
    const highlighter = penStroke('highlighter', 4)
    expect(highlighter.lineWidth).toBeGreaterThanOrEqual(12)
    expect(highlighter.lineWidth).toBeGreaterThan(penStroke('marker', 4).lineWidth)
    expect(highlighter.alpha).toBeGreaterThan(0)
    expect(highlighter.alpha).toBeLessThan(0.5)
    expect(highlighter.lineCap).toBe('butt')
    expect(penStroke('highlighter', 2).lineWidth).toBe(12)
    expect(penStroke('highlighter', 10).lineWidth).toBe(40)
  })

  it('makes the marker wider than the gel pen', () => {
    expect(penStroke('marker', 4).lineWidth).toBeGreaterThan(penStroke('gel', 4).lineWidth)
  })

  it('reports the visual width used for bounds and hit tests', () => {
    expect(penVisualWidth(undefined, 4)).toBe(4)
    expect(penVisualWidth('nib', 4)).toBe(penStroke('nib', 4).lineWidth)
  })
})

describe('nibWidth', () => {
  const nib = 10

  it('is widest when moving across the nib', () => {
    const across = NIB_ANGLE + Math.PI / 2
    expect(nibWidth(Math.cos(across), Math.sin(across), nib)).toBeCloseTo(nib)
  })

  it('is thinnest when moving along the nib edge', () => {
    expect(nibWidth(Math.cos(NIB_ANGLE), Math.sin(NIB_ANGLE), nib)).toBeCloseTo(nib * NIB_MIN_RATIO)
    expect(nibWidth(-Math.cos(NIB_ANGLE), -Math.sin(NIB_ANGLE), nib)).toBeCloseTo(
      nib * NIB_MIN_RATIO
    )
  })

  it('changes with direction and is the same for opposite directions', () => {
    const horizontal = nibWidth(1, 0, nib)
    expect(horizontal).toBeCloseTo(nib * Math.SQRT1_2)
    expect(nibWidth(-1, 0, nib)).toBeCloseTo(horizontal)
    // '\' strokes are thick and '/' strokes are thin with a 45 degree nib.
    expect(nibWidth(1, 1, nib)).toBeGreaterThan(nibWidth(1, -1, nib))
  })

  it('returns the minimum for a zero-length move and stays within bounds', () => {
    expect(nibWidth(0, 0, nib)).toBe(nib * NIB_MIN_RATIO)
    for (let a = 0; a < Math.PI * 2; a += 0.1) {
      const w = nibWidth(Math.cos(a), Math.sin(a), nib)
      expect(w).toBeGreaterThanOrEqual(nib * NIB_MIN_RATIO - 1e-9)
      expect(w).toBeLessThanOrEqual(nib + 1e-9)
    }
  })
})

describe('nibPolygons', () => {
  it('builds one counter-clockwise quad per moving segment', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: 10 },
      { x: -10, y: -10 }
    ]
    const polygons = nibPolygons(points, 8)
    expect(polygons).toHaveLength(3)
    for (const polygon of polygons) expect(signedArea(polygon)).toBeGreaterThan(0)
  })

  it('sweeps an area matching the direction width', () => {
    const [quad] = nibPolygons(
      [
        { x: 0, y: 0 },
        { x: 20, y: 0 }
      ],
      10
    )
    // Parallelogram area = segment length * width across the direction.
    expect(signedArea(quad)).toBeCloseTo(20 * nibWidth(1, 0, 10))
  })
})

describe('smoothPoints', () => {
  it('keeps the end points and short strokes', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 20, y: 0 }
    ]
    const smoothed = smoothPoints(points, 1)
    expect(smoothed[0]).toEqual({ x: 0, y: 0 })
    expect(smoothed[2]).toEqual({ x: 20, y: 0 })
    expect(smoothed[1]).toEqual({ x: 10, y: 5 })
    expect(smoothPoints(points.slice(0, 2), 3)).toEqual(points.slice(0, 2))
    expect(smoothPoints(points, 0)).toEqual(points)
  })
})

describe('pen types in the annotation model', () => {
  it('uses the wider highlighter stroke for bounds and hit tests', () => {
    const plain = pen()
    const highlighter = pen({ penType: 'highlighter' })
    expect(strokeWidth(plain)).toBe(4)
    expect(strokeWidth(highlighter)).toBe(16)
    expect(annotationBounds(plain).height).toBe(4)
    expect(annotationBounds(highlighter).height).toBe(16)
    const nearEdge = { x: 150, y: 107 }
    expect(hitTest(plain, nearEdge, 0)).toBe(false)
    expect(hitTest(highlighter, nearEdge, 0)).toBe(true)
  })

  it('does not change shapes, whose width stays the plain width', () => {
    expect(strokeWidth({ ...pen(), tool: 'line', penType: 'highlighter' })).toBe(4)
  })

  it('keeps the pen type through undo, redo and move', () => {
    const store = new AnnotationStore()
    const added = store.add(pen({ penType: 'nib' }))
    expect(store.move(added.id, 5, 5)).toBe(true)
    expect(store.items[0].penType).toBe('nib')
    store.undo()
    expect(store.items[0].penType).toBe('nib')
    store.redo()
    expect(store.items[0].points[0]).toEqual({ x: 105, y: 105 })
    expect(store.eraseAt({ x: 150, y: 105 })).toBe(true)
    expect(store.items).toHaveLength(0)
  })
})

describe('pen type schema', () => {
  it('accepts only the known pen types', () => {
    for (const type of ['ballpoint', 'nib', 'gel', 'marker', 'highlighter']) {
      expect(overlayPenTypeSchema.safeParse(type).success).toBe(true)
      expect(overlayCommandSchema.safeParse({ type: 'penType', penType: type }).success).toBe(true)
    }
    expect(overlayCommandSchema.safeParse({ type: 'penType', penType: 'crayon' }).success).toBe(
      false
    )
    expect(overlayCommandSchema.safeParse({ type: 'penType' }).success).toBe(false)
    expect(overlayCommandSchema.safeParse({ type: 'penType', penType: 1 }).success).toBe(false)
  })
})
