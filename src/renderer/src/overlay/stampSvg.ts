import { DEFAULT_WIDTH } from './options'

const SAFE_COLOR = /^#[0-9a-fA-F]{6}$/

/**
 * Multiplier for the pack's own stroke widths. The icons draw their ring and the small inner
 * symbol with different weights inside scaled groups, so replacing every stroke with one absolute
 * width filled the symbols in. Scaling each stroke keeps the design: the default width gives
 * 1.25x, and the thinnest and thickest widths stay between 0.6x and 2x so icons remain legible.
 */
export function stampStrokeScale(width: number): number {
  const scale = 1.25 * Math.sqrt(Math.max(1, width) / DEFAULT_WIDTH)
  return Math.min(2, Math.max(0.6, scale))
}

/** Recolors and re-weights a bundled SVG without parsing or executing it. */
export function customizeStampSvg(
  source: string,
  color: string,
  width: number,
  size: number
): string {
  const safeColor = SAFE_COLOR.test(color) ? color : '#F6B21B'
  const scale = stampStrokeScale(width)
  return source
    .replace(/#F6B21B/gi, safeColor)
    .replace(
      /stroke-width="(\d*\.?\d+)"/g,
      (_match, value: string) => `stroke-width="${(Number(value) * scale).toFixed(2)}"`
    )
    .replace(/width="512" height="512"/, `width="${size}" height="${size}"`)
}

export function stampSvgDataUrl(source: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`
}
