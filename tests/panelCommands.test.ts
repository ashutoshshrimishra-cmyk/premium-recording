import { describe, expect, it } from 'vitest'
import {
  COLORS,
  FONT_SIZES,
  PEN_TYPES,
  STAMPS,
  TEXT_FONTS,
  WIDTHS
} from '../src/renderer/src/overlay/options'
import { defaultCursorEffect } from '../src/renderer/src/overlay/cursorEffect'
import {
  overlayCommandSchema,
  overlayShapeSchema,
  overlayToolSchema
} from '../src/shared/ipc-schemas'

/** Every value the panel can put into a command must pass the schema, or the click does nothing. */
describe('commands the annotation panel can send', () => {
  const accepted = (command: unknown): boolean => overlayCommandSchema.safeParse(command).success

  it.each(overlayToolSchema.options)('tool %s', (tool) => {
    expect(accepted({ type: 'tool', tool })).toBe(true)
  })
  it.each(overlayShapeSchema.options)('shape %s', (shape) => {
    expect(accepted({ type: 'shape', shape })).toBe(true)
  })
  it('every stamp in the picker', () => {
    for (const { stamp } of STAMPS) expect(accepted({ type: 'stamp', stamp })).toBe(true)
  })
  it('every swatch and the native color input format', () => {
    for (const color of [...COLORS, '#a1b2c3', '#FFFFFF']) {
      expect(accepted({ type: 'color', color })).toBe(true)
    }
  })
  it('every stroke width', () => {
    for (const width of WIDTHS) expect(accepted({ type: 'width', width })).toBe(true)
  })
  it('every text size', () => {
    for (const { size } of FONT_SIZES)
      expect(accepted({ type: 'fontSize', fontSize: size })).toBe(true)
  })
  it('every pen type and text font', () => {
    for (const { penType } of PEN_TYPES) expect(accepted({ type: 'penType', penType })).toBe(true)
    for (const { fontFamily } of TEXT_FONTS) {
      expect(accepted({ type: 'fontFamily', fontFamily })).toBe(true)
    }
  })
  it('history commands and the default cursor effect', () => {
    for (const type of ['undo', 'redo', 'clear']) expect(accepted({ type })).toBe(true)
    expect(accepted({ type: 'cursorEffect', settings: defaultCursorEffect })).toBe(true)
  })
})
