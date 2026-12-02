import type { Theme } from '../../shared/theme'

/** Sets the theme of this page. The styles read it from the data-theme attribute. */
export function applyDocumentTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme
}
