import { ROUND_DOT_SIZE, ROUND_SIZE } from '../../../shared/roundPanel'

/** Collapse state of the round panel: the full menu, or a small dot, and the two animations between. */
export type RoundPhase = 'expanded' | 'collapsing' | 'collapsed' | 'expanding'

export type RoundPhaseEvent = 'toggle' | 'animationDone'

/** Length of the spin-and-shrink animation. */
export const ROUND_COLLAPSE_MS = 460
/** The ring turns this much (degrees) on its way to the dot. */
export const ROUND_SPIN_DEGREES = 400

/**
 * Next phase. A toggle starts an animation only from a resting phase; it is ignored while one
 * runs. `animationDone` moves an animating phase to the resting phase it leads to.
 */
export function nextRoundPhase(phase: RoundPhase, event: RoundPhaseEvent): RoundPhase {
  if (event === 'toggle') {
    if (phase === 'expanded') return 'collapsing'
    if (phase === 'collapsed') return 'expanding'
    return phase
  }
  if (phase === 'collapsing') return 'collapsed'
  if (phase === 'expanding') return 'expanded'
  return phase
}

/** True while the ring is turning. */
export const isRoundAnimating = (phase: RoundPhase): boolean =>
  phase === 'collapsing' || phase === 'expanding'

/**
 * True when the dot must open again: a status or error message has nowhere to appear while the
 * panel is a dot, so the menu grows back to show it. A message that was already showing when the
 * user collapsed the panel (`dismissed`) does not reopen it.
 */
export const shouldExpandForMessage = (
  phase: RoundPhase,
  message: string,
  dismissed = ''
): boolean => phase === 'collapsed' && message !== '' && message !== dismissed

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

/** Smooth start and end. Input and output are in [0, 1]. */
export function easeInOutCubic(t: number): number {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

/** Fraction of the animation that is done, in [0, 1]. A zero duration is done at once. */
export function animationFraction(elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0) return 1
  return clamp01(elapsedMs / durationMs)
}

/**
 * Progress of the collapse in [0, 1] (0 = full menu, 1 = dot) for the fraction of the animation
 * that is done. Collapsing runs it forwards and expanding backwards.
 */
export function collapseProgress(phase: RoundPhase, fraction: number): number {
  const eased = easeInOutCubic(fraction)
  if (phase === 'collapsing') return eased
  if (phase === 'expanding') return 1 - eased
  return phase === 'collapsed' ? 1 : 0
}

export interface CollapseFrame {
  /** Rotation of the ring in degrees. */
  rotation: number
  /** Scale of the ring; 1 is the full circle and the end is the dot. */
  scale: number
  /** Opacity of the icons and the hub. */
  contentOpacity: number
  /** Opacity of the dot in the middle. */
  dotOpacity: number
}

/** Visual state for a progress value (0 = full menu, 1 = dot). */
export function collapseFrame(progress: number): CollapseFrame {
  const p = clamp01(progress)
  const dotScale = ROUND_DOT_SIZE / ROUND_SIZE
  return {
    rotation: p * ROUND_SPIN_DEGREES,
    scale: 1 + (dotScale - 1) * p,
    contentOpacity: clamp01(1 - (p - 0.25) / 0.45),
    dotOpacity: clamp01((p - 0.6) / 0.4)
  }
}

const fmt = (value: number): string => (Math.round(value * 100) / 100).toString()

/**
 * SVG path of an arc on a circle, clockwise from `start` to `end` (radians clockwise from the
 * top). Spans of a full turn or more are limited to just under one turn so the path stays valid.
 */
export function arcPath(
  cx: number,
  cy: number,
  radius: number,
  start: number,
  end: number
): string {
  const span = Math.min(Math.max(end - start, 0), Math.PI * 2 - 0.001)
  const stop = start + span
  const point = (angle: number): string =>
    `${fmt(cx + radius * Math.sin(angle))} ${fmt(cy - radius * Math.cos(angle))}`
  const largeArc = span > Math.PI ? 1 : 0
  return `M ${point(start)} A ${fmt(radius)} ${fmt(radius)} 0 ${largeArc} 1 ${point(stop)}`
}
