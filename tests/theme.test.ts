import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_THEME,
  THEMES,
  themeArgument,
  themeBackground,
  themeFromArguments
} from '../src/shared/theme'

const css = readFileSync(join(__dirname, '../src/renderer/src/assets/main.css'), 'utf8')

/** Value of a custom property inside the rule that starts with `selector`. */
function cssVar(selector: string, name: string): string | undefined {
  const start = css.indexOf(`${selector} {`)
  const body = css.slice(start, css.indexOf('\n}', start))
  return new RegExp(`${name}: ([^;]+);`).exec(body)?.[1]
}

describe('theme', () => {
  it('is dark by default and offers dark and light', () => {
    expect(DEFAULT_THEME).toBe('dark')
    expect([...THEMES]).toEqual(['dark', 'light'])
  })

  it('reads the startup theme from the arguments and falls back to dark', () => {
    expect(themeFromArguments(['electron', themeArgument('light')])).toBe('light')
    expect(themeFromArguments([themeArgument('dark')])).toBe('dark')
    expect(themeFromArguments([])).toBe('dark')
    expect(themeFromArguments(['--app-theme=neon'])).toBe('dark')
  })

  it('uses a different native background per theme', () => {
    for (const window of ['main', 'panel'] as const) {
      expect(themeBackground('dark', window)).not.toBe(themeBackground('light', window))
    }
  })

  it('matches the native window backgrounds to the page colours, so there is no flash', () => {
    expect(themeBackground('dark', 'main')).toBe(cssVar(':root', '--background'))
    expect(themeBackground('dark', 'panel')).toBe(cssVar(':root', '--tb-surface'))
    expect(themeBackground('light', 'main')).toBe(
      cssVar(":root[data-theme='light']", '--background')
    )
    expect(themeBackground('light', 'panel')).toBe(
      cssVar(":root[data-theme='light']", '--tb-surface')
    )
  })

  it('defines every colour variable of the dark theme in the light theme too', () => {
    const names = (selector: string): string[] => {
      const start = css.indexOf(`${selector} {`)
      const body = css.slice(start, css.indexOf('\n}', start))
      return [...body.matchAll(/(--[a-z-]+):/g)].map((match) => match[1]).sort()
    }
    expect(names(":root[data-theme='light']")).toEqual(names(':root'))
  })
})

/** WCAG contrast ratio of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string): number => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const channel = parseInt(hex.slice(i, i + 2), 16) / 255
      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

describe('light theme contrast', () => {
  const light = (name: string): string => cssVar(":root[data-theme='light']", name) ?? ''

  it('keeps the text on the danger button readable', () => {
    expect(contrast(light('--tb-on-danger'), light('--tb-danger'))).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps grips, the options icon and the switch track visible (3:1 for controls)', () => {
    const surface = light('--tb-surface')
    for (const name of ['--tb-drag', '--tb-round-drag', '--tb-round-muted']) {
      expect(contrast(light(name), surface), name).toBeGreaterThanOrEqual(3)
    }
    expect(contrast(light('--switch-off'), light('--panel'))).toBeGreaterThanOrEqual(3)
    expect(contrast(light('--knob'), light('--switch-off'))).toBeGreaterThanOrEqual(3)
  })
})
