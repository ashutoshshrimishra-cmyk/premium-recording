import { describe, expect, it } from 'vitest'
import {
  DEFAULT_FONT_FAMILY,
  FONT_STACKS,
  TEXT_FONTS,
  TEXT_FONT_FAMILY,
  fontStack
} from '../src/renderer/src/overlay/options'
import { textFont } from '../src/renderer/src/overlay/drawing'
import { overlayCommandSchema, overlayFontFamilySchema } from '../src/shared/ipc-schemas'

describe('text font stacks', () => {
  it('keeps the original font as the default and for annotations without a font', () => {
    expect(DEFAULT_FONT_FAMILY).toBe('segoeUI')
    expect(fontStack(undefined)).toBe(TEXT_FONT_FAMILY)
    expect(fontStack('segoeUI')).toBe(TEXT_FONT_FAMILY)
    expect(textFont(28)).toBe(`600 28px ${TEXT_FONT_FAMILY}`)
  })

  it('maps each font to its Windows name with fallbacks', () => {
    expect(fontStack('segoePrint')).toBe('"Segoe Print", "Comic Sans MS", cursive')
    expect(fontStack('calibri')).toBe('Calibri, Carlito, sans-serif')
    expect(fontStack('georgia')).toBe('Georgia, serif')
    expect(textFont(40, 'georgia')).toBe('600 40px Georgia, serif')
  })

  it('offers every schema font in the picker with a stack', () => {
    expect(TEXT_FONTS.map((f) => f.fontFamily)).toEqual(overlayFontFamilySchema.options)
    for (const font of overlayFontFamilySchema.options) expect(FONT_STACKS[font]).toBeTruthy()
    expect(TEXT_FONTS.map((f) => f.label)).toEqual([
      'Segoe UI',
      'Segoe Print',
      'Calibri',
      'Georgia'
    ])
  })

  it('accepts only the known fonts in commands', () => {
    expect(
      overlayCommandSchema.safeParse({ type: 'fontFamily', fontFamily: 'calibri' }).success
    ).toBe(true)
    expect(
      overlayCommandSchema.safeParse({ type: 'fontFamily', fontFamily: 'Arial' }).success
    ).toBe(false)
    expect(
      overlayCommandSchema.safeParse({ type: 'fontFamily', fontFamily: 'Georgia, serif' }).success
    ).toBe(false)
  })
})
