import { useCallback, useEffect, useRef, useState } from 'react'
import type { PanelLayout } from '../../../shared/ipc-schemas'
import {
  ROUND_COLLAPSE_MS,
  animationFraction,
  collapseProgress,
  nextRoundPhase,
  type RoundPhase
} from './roundCollapse'

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Collapse state of the round panel. Collapsing spins and shrinks the ring first and then tells
 * the main process to shrink the window; expanding grows the window first and then spins the ring
 * back, so the animation is never clipped.
 */
/** `onLayout` must be stable (wrap it in useCallback). */
export function useRoundCollapse(onLayout: (layout: PanelLayout) => void): {
  phase: RoundPhase
  progress: number
  toggle: () => void
} {
  const [phase, setPhase] = useState<RoundPhase>('expanded')
  const [progress, setProgress] = useState(0)
  const phaseRef = useRef<RoundPhase>('expanded')
  const frame = useRef<number | undefined>(undefined)
  const alive = useRef(true)

  const move = useCallback((next: RoundPhase): void => {
    phaseRef.current = next
    setPhase(next)
  }, [])

  const animate = useCallback((running: RoundPhase, done: () => void): void => {
    const duration = reducedMotion() ? 0 : ROUND_COLLAPSE_MS
    const start = performance.now()
    const step = (now: number): void => {
      if (!alive.current) return
      const fraction = animationFraction(now - start, duration)
      setProgress(collapseProgress(running, fraction))
      if (fraction < 1) frame.current = requestAnimationFrame(step)
      else done()
    }
    frame.current = requestAnimationFrame(step)
  }, [])

  const toggle = useCallback((): void => {
    const current = phaseRef.current
    const running = nextRoundPhase(current, 'toggle')
    if (running === current) return
    if (running === 'collapsing') {
      move('collapsing')
      animate('collapsing', () => {
        window.api
          .panelSetLayout({ collapsed: true })
          .then((layout) => {
            onLayout(layout)
            move(nextRoundPhase('collapsing', 'animationDone'))
          })
          .catch(() => {
            setProgress(0)
            move('expanded')
          })
      })
      return
    }
    // Expanding: the window grows around the dot, then the ring spins out.
    move('expanding')
    window.api
      .panelSetLayout({ collapsed: false })
      .then((layout) => {
        onLayout(layout)
        animate('expanding', () => move(nextRoundPhase('expanding', 'animationDone')))
      })
      .catch(() => move('collapsed'))
  }, [animate, move, onLayout])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      if (frame.current !== undefined) cancelAnimationFrame(frame.current)
    }
  }, [])

  return {
    phase,
    progress: phase === 'collapsed' ? 1 : phase === 'expanded' ? 0 : progress,
    toggle
  }
}
