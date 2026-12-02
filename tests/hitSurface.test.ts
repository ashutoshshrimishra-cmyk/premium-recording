import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  HIT_SURFACE_ALPHA,
  hitSurfaceAlpha8,
  overlayShellClass
} from '../src/renderer/src/overlay/hitSurface'

const css = readFileSync(join(__dirname, '../src/renderer/src/assets/main.css'), 'utf8')

function rule(selector: string): string {
  const start = css.indexOf(`${selector} {`)
  expect(start, `${selector} exists in main.css`).toBeGreaterThanOrEqual(0)
  return css.slice(start, css.indexOf('}', start))
}

describe('hit surface of the annotation canvas window', () => {
  it('is not fully transparent, so Windows delivers clicks to the canvas', () => {
    expect(hitSurfaceAlpha8()).toBeGreaterThanOrEqual(1)
  })

  it('stays invisible: at most 3 of 255 per channel', () => {
    expect(hitSurfaceAlpha8()).toBeLessThanOrEqual(3)
  })

  it('is applied only while drawing is on', () => {
    expect(overlayShellClass(true)).toContain('overlay-shell--hit')
    expect(overlayShellClass(false)).toBe('overlay-shell')
  })

  it('matches the stylesheet', () => {
    const percent = HIT_SURFACE_ALPHA * 100
    expect(rule('.overlay-shell--hit')).toContain(`rgb(0 0 0 / ${percent}%)`)
  })

  it('keeps the shell and the page clear in mouse mode', () => {
    expect(rule('.overlay-shell')).toContain('background: transparent')
    expect(css).toMatch(
      /html\.overlay-view,\s*html\.overlay-view body,\s*html\.overlay-view #root \{\s*background: transparent;/
    )
  })

  it('is declared after the base shell rule so it wins at equal specificity', () => {
    expect(css.indexOf('.overlay-shell--hit {')).toBeGreaterThan(css.indexOf('.overlay-shell {'))
  })
})
