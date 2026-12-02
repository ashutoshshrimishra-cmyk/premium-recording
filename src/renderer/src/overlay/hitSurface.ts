/**
 * Windows hit-tests a transparent window by pixel alpha: a click on a pixel with alpha 0 goes to the
 * window below. The empty annotation canvas is fully transparent, so without a faint fill nothing
 * under the cursor could receive the pointer and no tool could start (the cursor halo only helped
 * while it was on). The fill is used while drawing is on; in mouse mode the window ignores the
 * mouse anyway and stays fully clear.
 *
 * 1% black is 3 of 255 in the 8-bit window bitmap, a change of at most 3 levels per colour channel.
 * The value must match `.overlay-shell--hit` in main.css (tests/hitSurface.test.ts checks this).
 */
export const HIT_SURFACE_ALPHA = 0.01

/** Alpha of the fill in the 8-bit bitmap that is shown. */
export function hitSurfaceAlpha8(): number {
  return Math.round(HIT_SURFACE_ALPHA * 255)
}

/** Class list of the overlay shell. */
export function overlayShellClass(interactive: boolean): string {
  return interactive ? 'overlay-shell overlay-shell--hit' : 'overlay-shell'
}
