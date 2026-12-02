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
