/** Pure logic for the cursor halo, click ripples and pointer. No DOM use. */

export interface CursorEffectSettings {
  highlight: boolean
  ripple: boolean
  drawPointer: boolean
  highlightColor: string
  /** Halo radius in DIP. */
  radius: number
}

export const defaultCursorEffect: CursorEffectSettings = {
  highlight: true,
  ripple: true,
  drawPointer: false,
  highlightColor: 'rgba(255, 214, 10, 0.35)',
  radius: 28
}

export const RIPPLE_DURATION_MS = 600

export interface Ripple {
  x: number
  y: number
  startedAt: number
}

export interface RippleState {
  ripples: Ripple[]
}

export interface ActiveRipple {
  x: number
  y: number
  /** 0 at the start, 1 at the end. */
  progress: number
}

export function createRippleState(): RippleState {
  return { ripples: [] }
}

export const RIPPLE_DEDUPE_MS = 250
export const RIPPLE_DEDUPE_PX = 16

/**
 * Adds a click ripple unless an equivalent one just started at the same place. The DOM fallback and the
 * global mouse hook can both report the same click. Returns whether a ripple was added.
 */
export function addRipple(state: RippleState, x: number, y: number, now: number): boolean {
  const duplicate = state.ripples.some(
    (ripple) =>
      now - ripple.startedAt < RIPPLE_DEDUPE_MS &&
      Math.hypot(ripple.x - x, ripple.y - y) <= RIPPLE_DEDUPE_PX
  )
  if (duplicate) return false
  state.ripples.push({ x, y, startedAt: now })
  return true
}

/** Drops expired ripples and returns the live ones with their progress. */
export function stepRipples(state: RippleState, now: number): ActiveRipple[] {
  state.ripples = state.ripples.filter((ripple) => now - ripple.startedAt < RIPPLE_DURATION_MS)
  return state.ripples.map((ripple) => ({
    x: ripple.x,
    y: ripple.y,
    progress: Math.min(1, Math.max(0, (now - ripple.startedAt) / RIPPLE_DURATION_MS))
  }))
}

export interface Position {
  x: number
  y: number
}

/** Exponential smoothing step. alpha 1 jumps to the target, 0 stays. */
export function smoothPosition(
  prev: Position | undefined,
  next: Position,
  alpha: number
): Position {
  if (!prev) return { x: next.x, y: next.y }
  const a = Math.min(1, Math.max(0, alpha))
  return { x: prev.x + (next.x - prev.x) * a, y: prev.y + (next.y - prev.y) * a }
}

export const SMOOTHING_ALPHA = 0.5
const CONVERGED_DISTANCE = 0.5

export function hasConverged(a: Position, b: Position): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < CONVERGED_DISTANCE
}

/** True when the cursor layer has anything to draw. With every effect off it stays idle. */
export function cursorEffectsActive(settings: CursorEffectSettings): boolean {
  return settings.highlight || settings.ripple || settings.drawPointer
}

export interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

const FALLBACK_COLOR: Rgba = { r: 255, g: 214, b: 10, a: 0.35 }

/** Parses rgb()/rgba() and #rgb/#rrggbb colors. Returns the default halo color for anything else. */
export function parseColor(value: string): Rgba {
  const text = value.trim()
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(text)
  if (rgb) {
    const clamp = (n: number): number => Math.min(255, Math.max(0, n))
    const a = rgb[4] === undefined ? 1 : Math.min(1, Math.max(0, Number(rgb[4])))
    return { r: clamp(Number(rgb[1])), g: clamp(Number(rgb[2])), b: clamp(Number(rgb[3])), a }
  }
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text)
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1]
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: 1
    }
  }
  return FALLBACK_COLOR
}

export interface GradientStop {
  /** 0 at the center, 1 at the halo radius. */
  offset: number
  alpha: number
}

const HALO_STOP_COUNT = 8

/**
 * Halo glow stops. Alpha follows a smoothstep falloff from the peak at the center to zero at the edge,
 * so there is no visible edge or banding.
 */
export function haloStops(peakAlpha: number): GradientStop[] {
  const peak = Math.min(1, Math.max(0, peakAlpha))
  const stops: GradientStop[] = []
  for (let i = 0; i <= HALO_STOP_COUNT; i++) {
    const t = i / HALO_STOP_COUNT
    const falloff = 1 - t * t * (3 - 2 * t)
    stops.push({ offset: t, alpha: peak * falloff })
  }
  return stops
}

/** Alpha of the thin crisp ring on the halo, relative to the halo color alpha. */
export function haloRingAlpha(colorAlpha: number): number {
  return Math.min(0.9, Math.max(0, colorAlpha) * 1.6)
}

export interface RippleRing {
  radius: number
  alpha: number
  lineWidth: number
}

/** Two thin rings that expand with ease-out and fade smoothly. The second ring trails the first. */
export function rippleRings(progress: number, radius: number): RippleRing[] {
  const p = Math.min(1, Math.max(0, progress))
  const rings: RippleRing[] = []
  for (const delay of [0, 0.18]) {
    const local = Math.min(1, Math.max(0, (p - delay) / (1 - delay)))
    if (p < delay) continue
    const eased = 1 - Math.pow(1 - local, 3)
    const fade = Math.pow(1 - local, 1.5)
    rings.push({
      radius: 6 + eased * radius * 1.5,
      alpha: (delay === 0 ? 0.75 : 0.4) * fade,
      lineWidth: 1.5 + (1 - local) * 1
    })
  }
  return rings
}
