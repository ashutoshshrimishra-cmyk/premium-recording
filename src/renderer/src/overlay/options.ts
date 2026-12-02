import type {
  OverlayBuiltInStamp,
  OverlayFontFamily,
  OverlayPenType,
  OverlayShape,
  OverlayStamp
} from '../../../shared/ipc-schemas'

export const COLORS = ['#ff3b5c', '#ffb020', '#f8e71c', '#35d07f', '#3b82f6', '#a78bfa', '#ffffff']
export const WIDTHS = [2, 4, 6, 10]
export const FONT_SIZES: ReadonlyArray<{ size: number; label: string }> = [
  { size: 20, label: 'S' },
  { size: 28, label: 'M' },
  { size: 40, label: 'L' },
  { size: 64, label: 'XL' }
]

/** Stamps offered by the Stamp tool, in picker order. The panel shows icons only; the label is the tooltip. */
export const STAMPS: ReadonlyArray<{ stamp: OverlayBuiltInStamp; label: string }> = [
  { stamp: 'check', label: 'Check' },
  { stamp: 'cross', label: 'Cross' },
  { stamp: 'star', label: 'Star' },
  { stamp: 'heart', label: 'Heart' },
  { stamp: 'question', label: 'Question' },
  { stamp: 'arrow', label: 'Arrow' },
  { stamp: 'exclamation', label: 'Exclamation' },
  { stamp: 'lightning', label: 'Lightning' },
  { stamp: 'flag', label: 'Flag' },
  { stamp: 'smiley', label: 'Smiley' }
]

export const DEFAULT_SHAPE: OverlayShape = 'pen'
export const DEFAULT_STAMP: OverlayStamp = 'check'
export const DEFAULT_COLOR = COLORS[0]
export const DEFAULT_WIDTH = 4
export const DEFAULT_FONT_SIZE = 28

export const TEXT_FONT_FAMILY = '"Segoe UI", system-ui, -apple-system, sans-serif'

/** Pen styles offered for the freehand pen, in picker order. */
export const PEN_TYPES: ReadonlyArray<{ penType: OverlayPenType; label: string }> = [
  { penType: 'ballpoint', label: 'Ballpoint' },
  { penType: 'nib', label: 'Nib pen' },
  { penType: 'gel', label: 'Gel pen' },
  { penType: 'marker', label: 'Marker' },
  { penType: 'highlighter', label: 'Highlighter' }
]

export const DEFAULT_FONT_FAMILY: OverlayFontFamily = 'segoeUI'

/**
 * CSS font stacks for text annotations. These are Windows system fonts used by name, with
 * fallbacks for machines that do not have them. 'segoeUI' is the original text font.
 */
export const FONT_STACKS: Readonly<Record<OverlayFontFamily, string>> = {
  segoeUI: TEXT_FONT_FAMILY,
  segoePrint: '"Segoe Print", "Comic Sans MS", cursive',
  calibri: 'Calibri, Carlito, sans-serif',
  georgia: 'Georgia, serif'
}

/** Fonts offered for the text tool, in picker order. */
export const TEXT_FONTS: ReadonlyArray<{ fontFamily: OverlayFontFamily; label: string }> = [
  { fontFamily: 'segoeUI', label: 'Segoe UI' },
  { fontFamily: 'segoePrint', label: 'Segoe Print' },
  { fontFamily: 'calibri', label: 'Calibri' },
  { fontFamily: 'georgia', label: 'Georgia' }
]

/** Font stack for a text annotation. Annotations without a font use the original font. */
export function fontStack(fontFamily: OverlayFontFamily | undefined): string {
  return fontFamily ? FONT_STACKS[fontFamily] : TEXT_FONT_FAMILY
}
