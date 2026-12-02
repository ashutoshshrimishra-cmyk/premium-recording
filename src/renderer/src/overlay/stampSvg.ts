const SAFE_COLOR = /^#[0-9a-fA-F]{6}$/

/** Canvas pixels to the SVG pack's 200-unit viewBox. */
export function svgStrokeWidth(width: number, size: number): number {
  if (!(size > 0)) return 1
  return Math.max(1, (Math.max(1, width) * 200) / size)
}

/** Recolors and re-weights a bundled SVG without parsing or executing it. */
export function customizeStampSvg(
  source: string,
  color: string,
  width: number,
  size: number
): string {
  const safeColor = SAFE_COLOR.test(color) ? color : '#F6B21B'
  const stroke = svgStrokeWidth(width, size).toFixed(2)
  return source
    .replace(/#F6B21B/gi, safeColor)
    .replace(/stroke-width="[^"]*"/g, `stroke-width="${stroke}"`)
    .replace(/width="512" height="512"/, `width="${size}" height="${size}"`)
}

export function stampSvgDataUrl(source: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`
}
