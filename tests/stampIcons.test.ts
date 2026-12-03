import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STAMP_ASSETS, hasStampAsset, loadStampSvg } from '../src/renderer/src/assets/stamps'
import { STAMP_SIZE, annotationBounds, hitTest } from '../src/renderer/src/overlay/annotationModel'
import { drawAnnotation } from '../src/renderer/src/overlay/drawing'
import {
  MAX_STAMP_IMAGE_CACHE,
  activeStampImageVariants,
  clearStampImageCache,
  isKnownStamp,
  onStampImageChange,
  pendingStampImages,
  setActiveStampImageVariants,
  stampImageCacheSize,
  stampImageEntry,
  waitForStampImages
} from '../src/renderer/src/overlay/stampImages'
import { customizeStampSvg, stampStrokeScale } from '../src/renderer/src/overlay/stampSvg'
import {
  addRecentStamp,
  filterStampAssets,
  normalizeStampSearch,
  recentFirst,
  stampGroupOf,
  stampSearchResults
} from '../src/renderer/src/toolbar/stampSearch'
import {
  horizontalStampRange,
  nextStampIndex,
  verticalStampRange,
  visibleStampTabIndex
} from '../src/renderer/src/toolbar/stampVirtual'
import {
  overlayAssetStampSchema,
  overlayBuiltInStampSchema,
  overlayCommandSchema,
  overlayStampSchema
} from '../src/shared/ipc-schemas'

const COLOR = '#ff3b5c'
const WIDTH = 4

describe('lazy icon pack registry', () => {
  it('has 500 icons and 100 annotation marks with unique accepted ids', () => {
    expect(STAMP_ASSETS.filter((a) => a.group === 'icon')).toHaveLength(500)
    expect(STAMP_ASSETS.filter((a) => a.group === 'annotation')).toHaveLength(100)
    expect(new Set(STAMP_ASSETS.map((a) => a.id)).size).toBe(600)
    for (const asset of STAMP_ASSETS) {
      expect(hasStampAsset(asset.id)).toBe(true)
      expect(asset.keywords.length).toBeGreaterThan(1)
      expect(overlayCommandSchema.safeParse({ type: 'stamp', stamp: asset.id }).success).toBe(true)
    }
  })

  it('loads only the requested SVG source', async () => {
    const first = STAMP_ASSETS[0]
    const source = await loadStampSvg(first.id)
    expect(source).toContain('<svg')
    expect(source).toContain('#F6B21B')
    expect(loadStampSvg('icon:not-in-catalog')).toBeUndefined()
  })
})

describe('stamp schema', () => {
  it('keeps built-ins and accepts only bounded asset-id syntax', () => {
    for (const stamp of overlayBuiltInStampSchema.options) {
      expect(overlayStampSchema.safeParse(stamp).success).toBe(true)
    }
    expect(overlayAssetStampSchema.safeParse('icon:001_document').success).toBe(true)
    expect(overlayAssetStampSchema.safeParse('annotation:A001_arrow-right').success).toBe(true)
    for (const bad of [
      'icon:',
      'icon:../x',
      'icon:a/b',
      'icon:a b',
      'other:x',
      `icon:${'a'.repeat(80)}`
    ]) {
      expect(overlayStampSchema.safeParse(bad).success, bad).toBe(false)
    }
  })
})

describe('custom color and stroke', () => {
  it('replaces pack yellow and scales every stroke width without changing geometry', () => {
    const source =
      '<svg width="512" height="512"><g stroke="#F6B21B" stroke-width="7"><path stroke-width="3.8"/></g></svg>'
    const output = customizeStampSvg(source, COLOR, WIDTH, STAMP_SIZE)
    expect(output).not.toContain('#F6B21B')
    expect(output.match(new RegExp(COLOR, 'g'))).toHaveLength(1)
    // Each stroke keeps its own weight relative to the others, so inner symbols are not filled in.
    expect(output).toContain('stroke-width="8.75"')
    expect(output).toContain('stroke-width="4.75"')
    expect(output).toContain(`width="${STAMP_SIZE}" height="${STAMP_SIZE}"`)
  })

  it('maps the selected width to a bounded stroke multiplier', () => {
    expect(stampStrokeScale(4)).toBe(1.25)
    expect(stampStrokeScale(0)).toBe(0.625)
    expect(stampStrokeScale(40)).toBe(2)
  })
})

describe('search, recent ordering and virtual ranges', () => {
  it('searches names, split keywords and group using all query tokens', () => {
    expect(normalizeStampSearch('  Arrow-Right ')).toBe('arrow right')
    const hits = filterStampAssets(STAMP_ASSETS, 'annotation', 'annotation right arrow')
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.every((a) => a.group === 'annotation')).toBe(true)
    expect(stampGroupOf(hits[0].id)).toBe('annotation')
  })

  it('keeps recent ids first, unique and bounded', () => {
    const recent = addRecentStamp(addRecentStamp(['b', 'a'], 'a'), 'c', 3)
    expect(recent).toEqual(['c', 'a', 'b'])
    expect(recentFirst([{ id: 'a' }, { id: 'b' }, { id: 'c' }], recent).map((x) => x.id)).toEqual([
      'c',
      'a',
      'b'
    ])
  })

  it('uses the current query for immediate Enter selection, independent of the debounced grid', () => {
    const oldGrid = stampSearchResults(STAMP_ASSETS, 'icon', '', [])[0]
    const current = stampSearchResults(STAMP_ASSETS, 'icon', 'book search', [])[0]
    expect(oldGrid.id).not.toBe(current.id)
    expect(current.name).toContain('book-search')
  })

  it('renders at most visible rows plus one-row overscan', () => {
    const side = verticalStampRange(500, 180, 220, 1600)
    expect(side.end - side.start).toBeLessThanOrEqual(32)
    expect(side.totalSize).toBeGreaterThan(220)
    const strip = horizontalStampRange(500, 960, 4000)
    expect(strip.end - strip.start).toBeLessThanOrEqual(26)
  })

  it('moves keyboard focus through a grid with one visible roving tab stop', () => {
    expect(nextStampIndex(10, 'ArrowRight', 500, 4, false)).toBe(11)
    expect(nextStampIndex(10, 'ArrowDown', 500, 4, false)).toBe(14)
    expect(nextStampIndex(0, 'ArrowLeft', 500, 4, false)).toBe(0)
    expect(nextStampIndex(499, 'End', 500, 4, false)).toBe(499)
    expect(nextStampIndex(10, 'ArrowDown', 500, 500, true)).toBeUndefined()
    const visible = verticalStampRange(500, 180, 220, 1600)
    expect(visibleStampTabIndex(visible.start + 3, visible, 500)).toBe(visible.start + 3)
    // A logical item scrolled out of the virtual window cannot be a DOM tab stop.
    expect(visibleStampTabIndex(0, visible, 500)).toBe(visible.start)
    expect(visibleStampTabIndex(0, { ...visible, end: visible.start }, 500)).toBe(-1)
  })
})

describe('bounded bitmap cache and canvas drawing', () => {
  const calls: string[] = []
  const context = new Proxy(
    {},
    {
      get: (_target, name) => (): void => {
        calls.push(String(name))
      },
      set: () => true
    }
  ) as unknown as CanvasRenderingContext2D

  beforeEach(() => {
    calls.length = 0
    clearStampImageCache()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ close: vi.fn() }) as unknown as ImageBitmap)
    )
  })

  afterEach(() => {
    clearStampImageCache()
    vi.unstubAllGlobals()
  })

  const stampAt = (stamp: string): Parameters<typeof drawAnnotation>[1] => ({
    tool: 'stamp',
    stamp,
    color: COLOR,
    width: WIDTH,
    points: [{ x: 100, y: 80 }]
  })

  it('shares built-in bounds and becomes drawable after one lazy decode', async () => {
    const id = STAMP_ASSETS[0].id
    const annotation = { id: 'a1', ...stampAt(id) }
    expect(annotationBounds(annotation).width).toBe(STAMP_SIZE)
    expect(hitTest(annotation, { x: 100, y: 80 }, 8)).toBe(true)
    const changed = vi.fn()
    const off = onStampImageChange(changed)
    drawAnnotation(context, annotation)
    expect(calls).not.toContain('drawImage')
    expect(pendingStampImages()).toBe(1)
    await waitForStampImages()
    await vi.waitFor(() => expect(stampImageEntry(id, COLOR, WIDTH)?.state).toBe('ready'))
    expect(changed).toHaveBeenCalled()
    expect(pendingStampImages()).toBe(0)
    calls.length = 0
    drawAnnotation(context, annotation)
    expect(calls).toContain('drawImage')
    expect(createImageBitmap).toHaveBeenCalledTimes(1)
    off()
  })

  it('bounds the cache and recognizes catalog ids', async () => {
    const id = STAMP_ASSETS[1].id
    expect(isKnownStamp(id)).toBe(true)
    expect(isKnownStamp('icon:nope')).toBe(false)
    const loads: Promise<void>[] = []
    for (let index = 0; index < MAX_STAMP_IMAGE_CACHE + 10; index++) {
      const entry = stampImageEntry(id, `#${index.toString(16).padStart(6, '0')}`, WIDTH)
      if (entry) loads.push(entry.promise)
    }
    expect(stampImageCacheSize()).toBe(MAX_STAMP_IMAGE_CACHE)
    await Promise.all(loads)
  })

  it('does not churn when more than 64 distinct variants are committed on the canvas', async () => {
    const variants = STAMP_ASSETS.slice(0, MAX_STAMP_IMAGE_CACHE + 1).map((asset) => ({
      id: asset.id,
      color: COLOR,
      width: WIDTH
    }))
    setActiveStampImageVariants(variants)
    expect(activeStampImageVariants()).toBe(MAX_STAMP_IMAGE_CACHE + 1)
    await Promise.all(
      variants.map((variant) => stampImageEntry(variant.id, variant.color, variant.width)?.promise)
    )
    expect(stampImageCacheSize()).toBe(MAX_STAMP_IMAGE_CACHE + 1)
    expect(createImageBitmap).toHaveBeenCalledTimes(MAX_STAMP_IMAGE_CACHE + 1)

    for (const variant of variants) {
      expect(stampImageEntry(variant.id, variant.color, variant.width)?.state).toBe('ready')
    }
    expect(createImageBitmap).toHaveBeenCalledTimes(MAX_STAMP_IMAGE_CACHE + 1)

    setActiveStampImageVariants([])
    expect(stampImageCacheSize()).toBe(MAX_STAMP_IMAGE_CACHE)
  })

  it('keeps a failed lazy decode visible as a selectable outline', async () => {
    const id = STAMP_ASSETS[2].id
    vi.mocked(createImageBitmap).mockRejectedValueOnce(new Error('decode failed'))
    drawAnnotation(context, stampAt(id))
    await vi.waitFor(() => expect(stampImageEntry(id, COLOR, WIDTH)?.state).toBe('failed'))
    calls.length = 0
    drawAnnotation(context, stampAt(id))
    expect(calls).toContain('strokeRect')
    expect(calls).not.toContain('drawImage')
  })

  it('uses a distinct bitmap key when color or width changes', async () => {
    const id = STAMP_ASSETS[3].id
    const first = stampImageEntry(id, '#ff0000', 2)
    const second = stampImageEntry(id, '#00ff00', 10)
    await Promise.all([first?.promise, second?.promise])
    expect(first).not.toBe(second)
    expect(createImageBitmap).toHaveBeenCalledTimes(2)
  })

  it('outlines unknown ids without loading them', () => {
    drawAnnotation(context, stampAt('annotation:nope'))
    expect(calls).toContain('strokeRect')
    expect(createImageBitmap).not.toHaveBeenCalled()
  })
})
