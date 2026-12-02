import { STAMP_ASSETS } from '../assets/stamps'

export type StampImageState = 'loading' | 'ready' | 'failed'

export interface StampImageEntry {
  image: HTMLImageElement
  state: StampImageState
}

const urlById = new Map(STAMP_ASSETS.map((asset) => [asset.id, asset.url]))
const entries = new Map<string, StampImageEntry>()
const listeners = new Set<() => void>()

/** True when the id belongs to one of the bundled icon packs. */
export function isKnownStamp(id: string): boolean {
  return urlById.has(id)
}

/** Called after any stamp image finished loading or failed, so the canvas can redraw. */
export function onStampImageChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function notify(): void {
  for (const listener of [...listeners]) listener()
}

/**
 * The image of an icon stamp. Loading starts on the first call, not at startup: there are 600
 * icons and only a few are ever used. Returns undefined for an id outside the catalog, or where
 * there is no DOM (unit tests).
 */
export function stampImageEntry(id: string): StampImageEntry | undefined {
  const known = entries.get(id)
  if (known) return known
  const url = urlById.get(id)
  if (!url || typeof Image === 'undefined') return undefined

  const image = new Image()
  const entry: StampImageEntry = { image, state: 'loading' }
  entries.set(id, entry)
  image.onload = (): void => {
    entry.state = 'ready'
    notify()
  }
  image.onerror = (): void => {
    entry.state = 'failed'
    notify()
  }
  image.src = url
  return entry
}

/** Starts loading an icon stamp so it is ready when the user places it. */
export function preloadStampImage(id: string): void {
  stampImageEntry(id)
}
