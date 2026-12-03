import { hasStampAsset, loadStampSvg } from '../assets/stamps'
import { STAMP_SIZE } from './annotationModel'
import { customizeStampSvg, stampSvgDataUrl } from './stampSvg'

export type StampImageState = 'loading' | 'ready' | 'failed'

export interface StampImageEntry {
  image?: CanvasImageSource
  state: StampImageState
  /** Settles after this decode either becomes ready or falls back to failed. */
  promise: Promise<void>
}

interface CachedStampImage extends StampImageEntry {
  disposed: boolean
}

export const MAX_STAMP_IMAGE_CACHE = 64
const entries = new Map<string, CachedStampImage>()
let activeVariantKeys = new Set<string>()
const listeners = new Set<() => void>()
let firstDecodeLogged = false

const cacheKey = (id: string, color: string, width: number, size: number): string =>
  `${id}|${color.toLowerCase()}|${width}|${size}`

export interface StampImageVariant {
  id: string
  color: string
  width: number
  size?: number
}

/**
 * Pins variants used by committed annotations. They are the active canvas working set, not unused
 * LRU cache; removing one would force a decode on every layer rebuild. Unused variants remain
 * bounded to MAX_STAMP_IMAGE_CACHE.
 */
export function setActiveStampImageVariants(variants: readonly StampImageVariant[]): void {
  activeVariantKeys = new Set(
    variants.map((variant) =>
      cacheKey(variant.id, variant.color, variant.width, variant.size ?? STAMP_SIZE)
    )
  )
  trimCache()
}

export function activeStampImageVariants(): number {
  return activeVariantKeys.size
}

export function isKnownStamp(id: string): boolean {
  return hasStampAsset(id)
}

export function onStampImageChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function notify(): void {
  for (const listener of [...listeners]) listener()
}

function closeImage(image: CanvasImageSource | undefined): void {
  if (image && 'close' in image && typeof image.close === 'function') image.close()
}

function trimCache(): void {
  while (entries.size > MAX_STAMP_IMAGE_CACHE) {
    const oldest = [...entries.entries()].find(([key]) => !activeVariantKeys.has(key))
    // The on-canvas working set is not disposable cache: evicting it would immediately start the
    // same decode again on the next layer paint. It may temporarily take the map above 64 entries.
    if (!oldest) return
    entries.delete(oldest[0])
    oldest[1].disposed = true
    closeImage(oldest[1].image)
  }
}

function touch(key: string, entry: CachedStampImage): void {
  entries.delete(key)
  entries.set(key, entry)
}

function imageElementFromSvg(svg: string): Promise<HTMLImageElement> {
  if (typeof Image === 'undefined') throw new Error('No image element decoder is available')
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = (): void => resolve(image)
    image.onerror = (): void => reject(new Error('Could not decode stamp SVG'))
    image.src = stampSvgDataUrl(svg)
  })
}

async function imageFromSvg(svg: string, size: number): Promise<CanvasImageSource> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(new Blob([svg], { type: 'image/svg+xml' }), {
        resizeWidth: size,
        resizeHeight: size,
        resizeQuality: 'high'
      })
    } catch (bitmapError: unknown) {
      // Some Windows/Electron builds expose createImageBitmap but reject SVG blobs. The picker
      // already proves Chromium can decode the same SVG through an <img>, so retry that path.
      try {
        return await imageElementFromSvg(svg)
      } catch (imageError: unknown) {
        const bitmapDetail =
          bitmapError instanceof Error ? bitmapError.message : String(bitmapError)
        const imageDetail = imageError instanceof Error ? imageError.message : String(imageError)
        throw new Error(
          `Bitmap decode failed (${bitmapDetail}); image decode failed (${imageDetail})`,
          { cause: imageError }
        )
      }
    }
  }
  return imageElementFromSvg(svg)
}

/**
 * Returns one lazily-created, recolored bitmap. The LRU holds at most 64 color/width variants;
 * 56px ImageBitmaps keep the worst-case decoded pixel memory below 1 MB.
 */
export function stampImageEntry(
  id: string,
  color: string,
  width: number,
  size = STAMP_SIZE
): StampImageEntry | undefined {
  const key = cacheKey(id, color, width, size)
  const known = entries.get(key)
  if (known) {
    touch(key, known)
    return known
  }
  if (!hasStampAsset(id)) return undefined
  if (typeof createImageBitmap === 'undefined' && typeof Image === 'undefined') return undefined
  const load = loadStampSvg(id)
  if (!load) return undefined

  let settle: () => void = () => undefined
  const startedAt = typeof performance === 'undefined' ? 0 : performance.now()
  const entry: CachedStampImage = {
    state: 'loading',
    disposed: false,
    promise: new Promise<void>((resolve) => {
      settle = resolve
    })
  }
  entries.set(key, entry)
  trimCache()
  void load
    .then((source) => customizeStampSvg(source, color, width, size))
    .then((svg) => imageFromSvg(svg, size))
    .then((image) => {
      if (entry.disposed) {
        closeImage(image)
        return
      }
      entry.image = image
      entry.state = 'ready'
      if (!firstDecodeLogged && typeof window !== 'undefined') {
        firstDecodeLogged = true
        const elapsed = Math.max(0, performance.now() - startedAt).toFixed(1)
        void window.api
          .diagnosticsLog(
            `Stamp SVG ready: ${id} in ${elapsed} ms, ${size}px bitmap, cache ${entries.size}/${MAX_STAMP_IMAGE_CACHE}`
          )
          .catch(() => undefined)
      }
    })
    .catch((error: unknown) => {
      if (entry.disposed) return
      entry.state = 'failed'
      if (typeof window !== 'undefined') {
        const detail = error instanceof Error ? error.message : String(error)
        void window.api
          .diagnosticsLog(`Stamp SVG failed: ${id} (${detail.slice(0, 300)})`)
          .catch(() => undefined)
      }
    })
    .finally(() => {
      settle()
      notify()
    })
  notify()
  return entry
}

export function preloadStampImage(
  id: string,
  color: string,
  width: number,
  size = STAMP_SIZE
): Promise<void> {
  const entry = stampImageEntry(id, color, width, size)
  if (!entry) {
    queueMicrotask(notify)
    return Promise.resolve()
  }
  // A cached bitmap has no load transition to notify. Emit one so the main-process screenshot gate
  // opened by a new stamp/color/width command can be acknowledged after the next canvas paint.
  if (entry.state !== 'loading') queueMicrotask(notify)
  return entry.promise
}

export function pendingStampImages(): number {
  let pending = 0
  for (const entry of entries.values()) if (entry.state === 'loading') pending++
  return pending
}

/** Waits for the currently relevant bitmap loads; newly requested variants require another call. */
export async function waitForStampImages(): Promise<void> {
  const pending = [...entries.values()]
    .filter((entry) => entry.state === 'loading')
    .map((entry) => entry.promise)
  await Promise.all(pending)
}

export function clearStampImageCache(): void {
  for (const entry of entries.values()) {
    entry.disposed = true
    closeImage(entry.image)
  }
  entries.clear()
  activeVariantKeys.clear()
}

export function stampImageCacheSize(): number {
  return entries.size
}
