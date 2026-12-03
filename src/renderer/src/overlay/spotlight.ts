import type { OverlaySpotlightShape, SpotlightSettings } from '../../../shared/ipc-schemas'
import type { Point } from './annotationModel'

export const DEFAULT_SPOTLIGHT_SETTINGS: SpotlightSettings = {
  shape: 'round',
  size: 35
}

export const SPOTLIGHT_SIZE_PRESETS: ReadonlyArray<{
  label: 'Low' | 'Default' | 'High'
  size: number
}> = [
  { label: 'Low', size: 15 },
  { label: 'Default', size: DEFAULT_SPOTLIGHT_SETTINGS.size },
  { label: 'High', size: 65 }
]

export type SpotlightAperture =
  | { shape: 'round'; radius: number }
  | { shape: 'ellipse'; radiusX: number; radiusY: number }
  | { shape: 'rectangle'; halfWidth: number; halfHeight: number }

function sizeProgress(size: number): number {
  const normalized = Math.max(0, Math.min(100, size)) / 100
  // More precision near the pointer, where small slider changes matter most.
  return normalized * normalized
}

/** Maps the normalized slider to a point-sized aperture through full-window coverage. */
export function spotlightAperture(
  width: number,
  height: number,
  center: Point,
  settings: SpotlightSettings
): SpotlightAperture {
  const progress = sizeProgress(settings.size)
  const coverX = Math.max(center.x, width - center.x)
  const coverY = Math.max(center.y, height - center.y)

  if (settings.shape === 'round') {
    const minimum = 12
    const full = Math.hypot(coverX, coverY)
    return { shape: 'round', radius: minimum + (full - minimum) * progress }
  }

  if (settings.shape === 'ellipse') {
    const minimumX = 18
    const minimumY = 10
    // sqrt(2) makes the farthest rectangular corner fit inside the ellipse at 100%.
    const fullX = coverX * Math.SQRT2
    const fullY = coverY * Math.SQRT2
    return {
      shape: 'ellipse',
      radiusX: minimumX + (fullX - minimumX) * progress,
      radiusY: minimumY + (fullY - minimumY) * progress
    }
  }

  const minimumWidth = 16
  const minimumHeight = 10
  return {
    shape: 'rectangle',
    halfWidth: minimumWidth + (coverX - minimumWidth) * progress,
    halfHeight: minimumHeight + (coverY - minimumHeight) * progress
  }
}

export const SPOTLIGHT_SHAPES: ReadonlyArray<{
  shape: OverlaySpotlightShape
  label: 'Round' | 'Ellipse' | 'Rectangle'
}> = [
  { shape: 'round', label: 'Round' },
  { shape: 'ellipse', label: 'Ellipse' },
  { shape: 'rectangle', label: 'Rectangle' }
]
