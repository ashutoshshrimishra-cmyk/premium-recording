/** Colour themes of the app windows. Dark is the default. */
export const THEMES = ['dark', 'light'] as const
export type Theme = (typeof THEMES)[number]
export const DEFAULT_THEME: Theme = 'dark'

export type ThemedWindow = 'main' | 'panel'

/** Window background per theme. Must match --background (main) and --tb-surface (panel) in main.css. */
const WINDOW_BACKGROUND: Record<Theme, Record<ThemedWindow, string>> = {
  dark: { main: '#121316', panel: '#1b1c20' },
  light: { main: '#f3f5f8', panel: '#ffffff' }
}

/** Native window colour, so a window is never painted in the wrong theme before the page loads. */
export function themeBackground(theme: Theme, window: ThemedWindow): string {
  return WINDOW_BACKGROUND[theme][window]
}

/** Command line switch that tells a page which theme to start in. */
export const THEME_ARGUMENT = '--app-theme='

export function themeArgument(theme: Theme): string {
  return `${THEME_ARGUMENT}${theme}`
}

/** Reads the theme from a process argument list. Anything unknown gives the default. */
export function themeFromArguments(args: readonly string[]): Theme {
  const found = args.find((arg) => arg.startsWith(THEME_ARGUMENT))?.slice(THEME_ARGUMENT.length)
  return THEMES.find((theme) => theme === found) ?? DEFAULT_THEME
}
