import { describe, expect, it } from 'vitest'
import { mainWindowSize } from '../src/main/windows/mainWindowSize'

describe('mainWindowSize', () => {
  it('keeps the default size on large screens', () => {
    expect(mainWindowSize({ width: 1920, height: 1040 })).toEqual({
      width: 900,
      height: 670,
      minWidth: 760,
      minHeight: 560
    })
  })

  it('fits the 1366x768 work area with a taskbar', () => {
    const size = mainWindowSize({ width: 1366, height: 728 })
    expect(size.height).toBeLessThanOrEqual(728)
    expect(size.width).toBeLessThanOrEqual(1366)
  })

  it('shrinks size and minimum size below the work area of tiny screens', () => {
    expect(mainWindowSize({ width: 800, height: 520 })).toEqual({
      width: 800,
      height: 520,
      minWidth: 760,
      minHeight: 520
    })
  })

  it('falls back to defaults for an invalid work area', () => {
    expect(mainWindowSize({ width: 0, height: Number.NaN }).width).toBe(900)
  })
})
