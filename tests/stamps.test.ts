import { describe, expect, it } from 'vitest'
import {
  AnnotationStore,
  STAMP_SIZE,
  annotationBounds,
  hitTest,
  translateAnnotation,
  type Annotation
} from '../src/renderer/src/overlay/annotationModel'
import { drawAnnotation } from '../src/renderer/src/overlay/drawing'
import { STAMPS } from '../src/renderer/src/overlay/options'
import { sameLayerKey } from '../src/renderer/src/overlay/layerCache'
import { overlayBuiltInStampSchema, overlayCommandSchema } from '../src/shared/ipc-schemas'

const OLD_STAMPS = ['check', 'cross', 'star', 'heart', 'question', 'arrow'] as const
const NEW_STAMPS = ['exclamation', 'lightning', 'flag', 'smiley'] as const
const ALL = [...OLD_STAMPS, ...NEW_STAMPS]

describe('stamp names', () => {
  it('keeps the original six and adds the four new ones', () => {
    expect([...overlayBuiltInStampSchema.options]).toEqual(ALL)
  })

  it.each(ALL)('accepts the %s stamp as a panel command', (stamp) => {
    expect(overlayCommandSchema.safeParse({ type: 'stamp', stamp }).success).toBe(true)
  })

  it('still rejects unknown stamps', () => {
    for (const stamp of ['emoji', '', 'Smiley', 'smile', 'bolt']) {
      expect(overlayCommandSchema.safeParse({ type: 'stamp', stamp }).success).toBe(false)
    }
  })

  it('offers every stamp in the picker once, with a tooltip name', () => {
    expect(STAMPS.map((item) => item.stamp)).toEqual(ALL)
    expect(new Set(STAMPS.map((item) => item.label)).size).toBe(ALL.length)
    for (const { label } of STAMPS) expect(label.trim().length).toBeGreaterThan(0)
  })
})

function stampAt(stamp: Annotation['stamp'], x = 100, y = 100): Omit<Annotation, 'id'> {
  return { tool: 'stamp', stamp, color: '#ff3b5c', width: 4, points: [{ x, y }] }
}

describe.each(NEW_STAMPS)('%s stamp bounds, hit testing and history', (stamp) => {
  it('has the same square bounds as the other stamps', () => {
    const a = new AnnotationStore().add(stampAt(stamp, 100, 100))
    expect(annotationBounds(a)).toEqual({
      x: 100 - STAMP_SIZE / 2,
      y: 100 - STAMP_SIZE / 2,
      width: STAMP_SIZE,
      height: STAMP_SIZE
    })
  })

  it('is hit near the center and edge, and missed far away', () => {
    const a = new AnnotationStore().add(stampAt(stamp))
    expect(hitTest(a, { x: 100, y: 100 }, 6)).toBe(true)
    expect(hitTest(a, { x: 100 + STAMP_SIZE / 2 + 4, y: 100 }, 6)).toBe(true)
    expect(hitTest(a, { x: 100 + STAMP_SIZE / 2 + 20, y: 100 }, 6)).toBe(false)
  })

  it('is found by select, removed by the eraser and restored by undo and redo', () => {
    const store = new AnnotationStore()
    store.add(stampAt(stamp))
    expect(store.topmostAt({ x: 102, y: 98 }, 6)?.stamp).toBe(stamp)
    expect(store.eraseAt({ x: 100, y: 100 }, 12)).toBe(true)
    expect(store.items).toHaveLength(0)
    expect(store.undo()).toBe(true)
    expect(store.items[0].stamp).toBe(stamp)
    expect(store.redo()).toBe(true)
    expect(store.items).toHaveLength(0)
  })

  it('moves as one undoable step and keeps its stored type', () => {
    const store = new AnnotationStore()
    const a = store.add(stampAt(stamp))
    expect(store.move(a.id, 30, -10)).toBe(true)
    const moved = store.items[0]
    expect(moved.tool).toBe('stamp')
    expect(moved.stamp).toBe(stamp)
    expect(moved.points[0]).toEqual({ x: 130, y: 90 })
    expect(translateAnnotation(a, 1, 1).stamp).toBe(stamp)
    store.undo()
    expect(store.items[0].points[0]).toEqual({ x: 100, y: 100 })
  })

  it('invalidates the cached annotation layer when it is added, undone or redone', () => {
    const store = new AnnotationStore()
    const key = (): Parameters<typeof sameLayerKey>[1] => ({
      version: store.version,
      pixelWidth: 100,
      pixelHeight: 100,
      ratio: 1,
      draggedId: null
    })
    const before = key()
    store.add(stampAt(stamp))
    expect(sameLayerKey(before, key())).toBe(false)
    const added = key()
    store.undo()
    expect(sameLayerKey(added, key())).toBe(false)
    const undone = key()
    store.redo()
    expect(sameLayerKey(undone, key())).toBe(false)
  })
})

/** Records the geometry that drawStamp produces, in stamp-local coordinates (the center is 0,0). */
function recordExtent(
  stamp: Annotation['stamp'],
  width = 4
): {
  minX: number
  maxX: number
  minY: number
  maxY: number
  painted: number
  fills: string[]
} {
  const path: Array<[number, number]> = []
  const state = { lineWidth: 1, fillStyle: '', strokeStyle: '' }
  const extent = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, painted: 0 }
  const fills: string[] = []
  const take = (pad: number): void => {
    for (const [x, y] of path) {
      extent.minX = Math.min(extent.minX, x - pad)
      extent.maxX = Math.max(extent.maxX, x + pad)
      extent.minY = Math.min(extent.minY, y - pad)
      extent.maxY = Math.max(extent.maxY, y + pad)
    }
    extent.painted++
  }
  const target: Record<string, unknown> = {
    save: () => undefined,
    restore: () => undefined,
    translate: () => undefined,
    beginPath: () => path.splice(0),
    closePath: () => undefined,
    moveTo: (x: number, y: number) => path.push([x, y]),
    lineTo: (x: number, y: number) => path.push([x, y]),
    bezierCurveTo: (a: number, b: number, c: number, d: number, e: number, f: number) =>
      path.push([a, b], [c, d], [e, f]),
    arc: (x: number, y: number, r: number) => path.push([x - r, y - r], [x + r, y + r]),
    fill: () => {
      fills.push(state.fillStyle)
      take(0)
    },
    stroke: () => take(state.lineWidth / 2)
  }
  const context = new Proxy(target, {
    get: (t, key: string) => (key in t ? t[key] : (state as Record<string, unknown>)[key]),
    set: (_t, key: string, value) => {
      ;(state as Record<string, unknown>)[key] = value
      return true
    }
  }) as unknown as CanvasRenderingContext2D
  drawAnnotation(context, { ...stampAt(stamp, 0, 0), width })
  return { ...extent, fills }
}

describe.each(NEW_STAMPS)('%s stamp drawing', (stamp) => {
  it('is a vector shape that paints something inside the stamp square', () => {
    const e = recordExtent(stamp)
    const half = STAMP_SIZE / 2
    expect(e.painted).toBeGreaterThan(0)
    expect(e.minX).toBeGreaterThanOrEqual(-half)
    expect(e.minY).toBeGreaterThanOrEqual(-half)
    expect(e.maxX).toBeLessThanOrEqual(half)
    expect(e.maxY).toBeLessThanOrEqual(half)
    // Fills the central area, not a stray dot.
    expect(e.maxX - e.minX).toBeGreaterThan(half * 0.4)
    expect(e.maxY - e.minY).toBeGreaterThan(half * 0.8)
  })

  it('uses the chosen color', () => {
    const e = recordExtent(stamp)
    for (const fill of e.fills) expect(fill).toBe('#ff3b5c')
  })

  it('stays inside the square for the thickest stroke too', () => {
    const half = STAMP_SIZE / 2
    const e = recordExtent(stamp, 40)
    expect(Math.max(-e.minX, e.maxX, -e.minY, e.maxY)).toBeLessThanOrEqual(half + 0.5)
  })
})
