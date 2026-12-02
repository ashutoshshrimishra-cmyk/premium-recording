import { describe, expect, it } from 'vitest'
import {
  ROUND_SEGMENTS,
  angleFromTop,
  activeArcPath,
  hubButtonRect,
  hubCollapseRect,
  hubDragRect,
  rectInsideCircle,
  segmentAt,
  segmentCenter,
  segmentMidAngle,
  wedgePath,
  type RingGeometry
} from '../src/renderer/src/toolbar/roundGeometry'
import {
  ROUND_COLLAPSE_MS,
  ROUND_SPIN_DEGREES,
  animationFraction,
  arcPath,
  collapseFrame,
  collapseProgress,
  easeInOutCubic,
  isRoundAnimating,
  nextRoundPhase,
  shouldExpandForMessage
} from '../src/renderer/src/toolbar/roundCollapse'
import {
  DEFAULT_PANEL_DOCK,
  ROUND_POPOVER_EXTRA,
  circleShapeRects,
  dockBounds,
  panelSize,
  parseStoredDock,
  roundBounds,
  roundCircleOrigin,
  roundOriginFromCenter,
  roundShapeRects,
  type Rect
} from '../src/main/windows/panelLayout'
import {
  ROUND_DOT_SIZE,
  ROUND_DOT_WINDOW,
  ROUND_EDGE_INSET,
  ROUND_HUB_RADIUS,
  ROUND_POPOVER_GAP,
  ROUND_POPOVER_WIDTH,
  ROUND_SIZE
} from '../src/shared/roundPanel'
import {
  panelDockSchema,
  panelLayoutSchema,
  panelSetLayoutInputSchema
} from '../src/shared/ipc-schemas'

const ring: RingGeometry = {
  cx: ROUND_SIZE / 2,
  cy: ROUND_SIZE / 2,
  inner: ROUND_HUB_RADIUS + 3,
  outer: ROUND_SIZE / 2 - ROUND_EDGE_INSET,
  count: ROUND_SEGMENTS.length
}
const area = (x: number, y: number, width: number, height: number): Rect => ({
  x,
  y,
  width,
  height
})

describe('round menu segments', () => {
  it('has one segment per panel action, matching the panel tools', () => {
    expect(ROUND_SEGMENTS).toEqual([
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
    ])
  })

  it('measures angles clockwise from the top', () => {
    expect(angleFromTop(0, -1)).toBeCloseTo(0)
    expect(angleFromTop(1, 0)).toBeCloseTo(Math.PI / 2)
    expect(angleFromTop(0, 1)).toBeCloseTo(Math.PI)
    expect(angleFromTop(-1, 0)).toBeCloseTo((3 * Math.PI) / 2)
  })

  it('maps the top of the ring to the first segment and goes clockwise', () => {
    const mid = (ring.inner + ring.outer) / 2
    expect(segmentAt(ring.cx, ring.cy - mid, ring)).toBe(0)
    // Slightly left of the top is still segment 0, the wedge is centered on the top.
    expect(segmentAt(ring.cx - 5, ring.cy - mid, ring)).toBe(0)
    expect(ROUND_SEGMENTS[segmentAt(ring.cx + mid, ring.cy, ring) ?? -1]).toBe('draw')
    expect(ROUND_SEGMENTS[segmentAt(ring.cx - mid, ring.cy, ring) ?? -1]).toBe('clear')
  })

  it('finds every segment at its own icon position', () => {
    ROUND_SEGMENTS.forEach((key, index) => {
      const c = segmentCenter(index, ring)
      expect(ROUND_SEGMENTS[segmentAt(c.x, c.y, ring) ?? -1]).toBe(key)
    })
  })

  it('maps every angle to the segment whose middle is nearest', () => {
    const step = (Math.PI * 2) / ring.count
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      const r = (ring.inner + ring.outer) / 2
      const index = segmentAt(ring.cx + r * Math.sin(a), ring.cy - r * Math.cos(a), ring)
      expect(index).not.toBeNull()
      let diff = Math.abs(a - segmentMidAngle(index ?? 0, ring.count))
      diff = Math.min(diff, Math.PI * 2 - diff)
      expect(diff).toBeLessThanOrEqual(step / 2 + 1e-9)
    }
  })

  it('has no segment in the hub or outside the ring', () => {
    expect(segmentAt(ring.cx, ring.cy, ring)).toBeNull()
    expect(segmentAt(ring.cx, ring.cy - (ring.inner - 1), ring)).toBeNull()
    expect(segmentAt(ring.cx, ring.cy - (ring.outer + 1), ring)).toBeNull()
    // Window corner, outside the circle.
    expect(segmentAt(2, 2, ring)).toBeNull()
    expect(segmentAt(ring.cx, ring.cy - ring.inner, ring)).toBe(0)
    expect(segmentAt(ring.cx, ring.cy - ring.outer, ring)).toBe(0)
    expect(segmentAt(10, 10, { ...ring, count: 0 })).toBeNull()
  })

  it('builds closed wedge paths', () => {
    const path = wedgePath(0, ring)
    expect(path.startsWith('M ')).toBe(true)
    expect(path.endsWith('Z')).toBe(true)
    expect(path.match(/A /g)).toHaveLength(2)
  })

  it('keeps the hub drag handle and options button inside the hub without overlapping', () => {
    const drag = hubDragRect(ROUND_HUB_RADIUS)
    const button = hubButtonRect(ROUND_HUB_RADIUS)
    expect(rectInsideCircle(drag, ROUND_HUB_RADIUS)).toBe(true)
    expect(rectInsideCircle(button, ROUND_HUB_RADIUS)).toBe(true)
    expect(drag.y + drag.height).toBeLessThanOrEqual(button.y)
    expect(drag.width).toBeGreaterThan(40)
    expect(button.height).toBeGreaterThanOrEqual(18)
  })
})

describe('round panel window', () => {
  const work = area(0, 0, 1920, 1040)

  it('is a square around the circle when collapsed', () => {
    expect(panelSize('round', false, work)).toMatchObject({ width: ROUND_SIZE, height: ROUND_SIZE })
    expect(panelSize('round', true, work)).toMatchObject({ width: ROUND_SIZE, height: ROUND_SIZE })
    const docked = dockBounds(work, 'round', { width: ROUND_SIZE, height: ROUND_SIZE })
    expect(docked).toEqual(area(816, 376, ROUND_SIZE, ROUND_SIZE))
  })

  it('opens the popover to the right when it fits, without moving the circle', () => {
    const { bounds, side } = roundBounds({ x: 100, y: 200 }, true, work)
    expect(side).toBe('right')
    expect(bounds).toEqual(area(100, 200, ROUND_SIZE + ROUND_POPOVER_EXTRA, ROUND_SIZE))
    expect(roundCircleOrigin(bounds, side, true)).toEqual({ x: 100, y: 200 })
  })

  it('opens the popover to the left near the right edge, without moving the circle', () => {
    const circle = { x: 1920 - ROUND_SIZE - 20, y: 200 }
    const { bounds, side } = roundBounds(circle, true, work)
    expect(side).toBe('left')
    expect(bounds.x).toBe(circle.x - ROUND_POPOVER_EXTRA)
    expect(roundCircleOrigin(bounds, side, true)).toEqual(circle)
  })

  it('keeps the circle on screen', () => {
    expect(roundBounds({ x: 5000, y: -300 }, false, work).bounds).toEqual(
      area(1920 - ROUND_SIZE, 0, ROUND_SIZE, ROUND_SIZE)
    )
    const second = area(1920, 0, 1280, 720)
    expect(roundBounds({ x: 1800, y: 600 }, false, second).bounds).toEqual(
      area(1920, 720 - ROUND_SIZE, ROUND_SIZE, ROUND_SIZE)
    )
    // Too narrow for either side: the window stays inside the work area.
    const narrow = area(0, 0, 500, 700)
    const open = roundBounds({ x: 100, y: 0 }, true, narrow).bounds
    expect(open.x).toBeGreaterThanOrEqual(0)
    expect(open.x + open.width).toBeLessThanOrEqual(500)
  })

  it('keeps the popover side when re-fitting to a smaller display', () => {
    const circle = { x: 1300, y: 200 }
    expect(roundBounds(circle, true, work).side).toBe('right')
    const small = area(0, 0, 1366, 728)
    // Without keepSide the side would flip, mismatching the layout the panel renderer shows.
    expect(roundBounds(circle, true, small).side).toBe('left')
    const { bounds, side } = roundBounds(circle, true, small, 'right')
    expect(side).toBe('right')
    expect(bounds.x).toBeGreaterThanOrEqual(0)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(1366)
  })

  it('centers the circle on the previous panel when switching layouts', () => {
    expect(roundOriginFromCenter(area(1824, 130, 84, 780))).toEqual({
      x: 1866 - ROUND_SIZE / 2,
      y: 520 - ROUND_SIZE / 2
    })
    const { bounds } = roundBounds(roundOriginFromCenter(area(1824, 130, 84, 780)), false, work)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(1920)
  })

  it('shapes the window to the circle, plus the popover when open', () => {
    const rects = circleShapeRects(ROUND_SIZE)
    const rows = rects.reduce((sum, r) => sum + r.height, 0)
    expect(rows).toBe(ROUND_SIZE)
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.x + r.width).toBeLessThanOrEqual(ROUND_SIZE)
    }
    // The middle row spans the full width, the top row is narrow.
    const middle = rects.find((r) => r.y <= ROUND_SIZE / 2 && r.y + r.height > ROUND_SIZE / 2)
    expect(middle?.width).toBe(ROUND_SIZE)
    expect(rects[0].width).toBeLessThan(ROUND_SIZE / 4)

    expect(roundShapeRects('right', false)).toEqual(rects)
    const right = roundShapeRects('right', true)
    expect(right[right.length - 1]).toEqual(
      area(ROUND_SIZE + ROUND_POPOVER_GAP, 0, ROUND_POPOVER_WIDTH, ROUND_SIZE)
    )
    const left = roundShapeRects('left', true)
    expect(left[0]).toEqual(area(0, 0, ROUND_POPOVER_WIDTH, ROUND_SIZE))
    expect(Math.min(...left.slice(1).map((r) => r.x))).toBeGreaterThanOrEqual(ROUND_POPOVER_EXTRA)
  })
})

describe('saved panel layout', () => {
  it('loads the docks saved by older versions unchanged', () => {
    for (const dock of ['right', 'left', 'top', 'bottom'] as const) {
      expect(parseStoredDock(dock)).toBe(dock)
    }
  })

  it('loads the round layout', () => {
    expect(parseStoredDock('round')).toBe('round')
  })

  it('falls back to the right dock for missing or unknown values', () => {
    expect(DEFAULT_PANEL_DOCK).toBe('right')
    for (const value of [undefined, null, '', 'center', 'ROUND', 3, {}, ['left']]) {
      expect(parseStoredDock(value)).toBe('right')
    }
  })
})

describe('round layout schema', () => {
  it('accepts round as a dock and validates the popover side', () => {
    expect(panelDockSchema.safeParse('round').success).toBe(true)
    expect(panelSetLayoutInputSchema.safeParse({ dock: 'round' }).success).toBe(true)
    expect(panelSetLayoutInputSchema.safeParse({ dock: 'circle' }).success).toBe(false)
    expect(
      panelLayoutSchema.safeParse({ dock: 'round', expanded: true, roundSide: 'left' }).success
    ).toBe(true)
    expect(
      panelLayoutSchema.safeParse({ dock: 'round', expanded: true, roundSide: 'top' }).success
    ).toBe(false)
    expect(panelLayoutSchema.parse({ dock: 'left', expanded: false }).roundSide).toBe('right')
  })
})

describe('round panel hub and active arc', () => {
  it('keeps the collapse button inside the hub between the handle and the options button', () => {
    const drag = hubDragRect(ROUND_HUB_RADIUS)
    const collapse = hubCollapseRect(ROUND_HUB_RADIUS)
    const button = hubButtonRect(ROUND_HUB_RADIUS)
    expect(rectInsideCircle(collapse, ROUND_HUB_RADIUS)).toBe(true)
    expect(drag.y + drag.height).toBeLessThanOrEqual(collapse.y)
    expect(collapse.y + collapse.height).toBeLessThanOrEqual(button.y)
    expect(collapse.width).toBeGreaterThan(30)
  })

  it('draws the active arc on the outer edge of its segment only', () => {
    const ring: RingGeometry = { cx: 144, cy: 144, inner: 60, outer: 140, count: 13 }
    const path = activeArcPath(0, ring)
    expect(path.startsWith('M ')).toBe(true)
    expect(path.match(/A /g)).toHaveLength(1)
    expect(path).not.toContain('Z')
    // Starts left of the top and ends right of it, at the edge radius.
    const [, sx, sy, , rx] = path.split(' ')
    expect(Number(sx)).toBeLessThan(144)
    expect(Number(sy)).toBeLessThan(20)
    expect(Number(rx)).toBeCloseTo(138.5, 1)
  })

  it('limits a full-turn arc to a valid path', () => {
    const path = arcPath(0, 0, 10, 0, Math.PI * 4)
    expect(path).toContain(' 1 1 ')
  })
})

describe('round panel collapse', () => {
  it('opens the dot again only for a message', () => {
    expect(shouldExpandForMessage('collapsed', 'That did not work.')).toBe(true)
    expect(shouldExpandForMessage('collapsed', '')).toBe(false)
    expect(shouldExpandForMessage('expanded', 'Saved a.png')).toBe(false)
    expect(shouldExpandForMessage('collapsing', 'Saved a.png')).toBe(false)
  })

  it('keeps the dot closed for a message that was showing when the user collapsed', () => {
    expect(shouldExpandForMessage('collapsed', 'That did not work.', 'That did not work.')).toBe(
      false
    )
    expect(shouldExpandForMessage('collapsed', 'Saved b.png', 'That did not work.')).toBe(true)
  })

  it('moves between expanded and collapsed through the animations', () => {
    expect(nextRoundPhase('expanded', 'toggle')).toBe('collapsing')
    expect(nextRoundPhase('collapsing', 'animationDone')).toBe('collapsed')
    expect(nextRoundPhase('collapsed', 'toggle')).toBe('expanding')
    expect(nextRoundPhase('expanding', 'animationDone')).toBe('expanded')
  })

  it('ignores taps while an animation runs and stray completions', () => {
    expect(nextRoundPhase('collapsing', 'toggle')).toBe('collapsing')
    expect(nextRoundPhase('expanding', 'toggle')).toBe('expanding')
    expect(nextRoundPhase('expanded', 'animationDone')).toBe('expanded')
    expect(nextRoundPhase('collapsed', 'animationDone')).toBe('collapsed')
    expect(isRoundAnimating('collapsing')).toBe(true)
    expect(isRoundAnimating('collapsed')).toBe(false)
  })

  it('eases from 0 to 1 and is symmetric', () => {
    expect(easeInOutCubic(0)).toBe(0)
    expect(easeInOutCubic(1)).toBe(1)
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5)
    expect(easeInOutCubic(0.25) + easeInOutCubic(0.75)).toBeCloseTo(1)
    expect(easeInOutCubic(-1)).toBe(0)
    expect(easeInOutCubic(2)).toBe(1)
  })

  it('computes the animation fraction and finishes at once without motion', () => {
    expect(animationFraction(0, ROUND_COLLAPSE_MS)).toBe(0)
    expect(animationFraction(ROUND_COLLAPSE_MS / 2, ROUND_COLLAPSE_MS)).toBe(0.5)
    expect(animationFraction(ROUND_COLLAPSE_MS * 3, ROUND_COLLAPSE_MS)).toBe(1)
    expect(animationFraction(10, 0)).toBe(1)
  })

  it('runs the progress forwards when collapsing and backwards when expanding', () => {
    expect(collapseProgress('collapsing', 0)).toBe(0)
    expect(collapseProgress('collapsing', 1)).toBe(1)
    expect(collapseProgress('expanding', 0)).toBe(1)
    expect(collapseProgress('expanding', 1)).toBe(0)
    expect(collapseProgress('collapsed', 0.3)).toBe(1)
    expect(collapseProgress('expanded', 0.3)).toBe(0)
  })

  it('turns more than a full circle and ends as the dot', () => {
    expect(ROUND_SPIN_DEGREES).toBeGreaterThan(360)
    const open = collapseFrame(0)
    expect(open).toEqual({ rotation: 0, scale: 1, contentOpacity: 1, dotOpacity: 0 })
    const dot = collapseFrame(1)
    expect(dot.rotation).toBe(ROUND_SPIN_DEGREES)
    expect(dot.scale * ROUND_SIZE).toBeCloseTo(ROUND_DOT_SIZE)
    expect(dot.contentOpacity).toBe(0)
    expect(dot.dotOpacity).toBe(1)
    expect(collapseFrame(0.5).scale).toBeLessThan(1)
    expect(collapseFrame(7).scale).toBe(dot.scale)
  })
})

describe('collapsed round panel window', () => {
  const work: Rect = { x: 0, y: 0, width: 1366, height: 728 }

  it('is the dot window centered on the circle center', () => {
    const { bounds } = roundBounds({ x: 100, y: 200 }, true, work, undefined, true)
    expect(bounds.width).toBe(ROUND_DOT_WINDOW)
    expect(bounds.height).toBe(ROUND_DOT_WINDOW)
    expect(bounds.x + bounds.width / 2).toBe(100 + ROUND_SIZE / 2)
    expect(bounds.y + bounds.height / 2).toBe(200 + ROUND_SIZE / 2)
  })

  it('gives the same circle origin back so the saved position does not drift', () => {
    const circle = { x: 120, y: 90 }
    const { bounds, side } = roundBounds(circle, false, work, undefined, true)
    expect(roundCircleOrigin(bounds, side, false, true)).toEqual(circle)
  })

  it('expands around the dot without moving the circle center', () => {
    const circle = { x: 300, y: 150 }
    const dot = roundBounds(circle, false, work, undefined, true).bounds
    const back = roundBounds(roundCircleOrigin(dot, 'right', false, true), false, work).bounds
    expect(back).toEqual({ x: 300, y: 150, width: ROUND_SIZE, height: ROUND_SIZE })
  })

  it('keeps the dot inside the work area', () => {
    const { bounds } = roundBounds({ x: -500, y: 5000 }, false, work, undefined, true)
    expect(bounds.x).toBe(0)
    expect(bounds.y).toBe(work.height - ROUND_DOT_WINDOW)
  })

  it('is clipped to a circle of the dot window size', () => {
    const rects = roundShapeRects('right', false, ROUND_DOT_WINDOW)
    expect(rects).toEqual(circleShapeRects(ROUND_DOT_WINDOW))
    expect(Math.max(...rects.map((rect) => rect.x + rect.width))).toBeLessThanOrEqual(
      ROUND_DOT_WINDOW
    )
  })
})
