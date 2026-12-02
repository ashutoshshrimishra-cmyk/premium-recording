import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STAMP_ASSETS } from '../src/renderer/src/assets/stamps'
import { STAMP_SIZE, annotationBounds, hitTest } from '../src/renderer/src/overlay/annotationModel'
import { drawAnnotation } from '../src/renderer/src/overlay/drawing'
import {
  isKnownStamp,
  onStampImageChange,
  stampImageEntry
} from '../src/renderer/src/overlay/stampImages'
import {
  filterStampAssets,
  normalizeStampSearch,
  stampGroupOf
} from '../src/renderer/src/toolbar/stampSearch'
import {
  overlayAssetStampSchema,
  overlayBuiltInStampSchema,
  overlayCommandSchema,
  overlayStampSchema
} from '../src/shared/ipc-schemas'

describe('icon pack catalog', () => {
  it('has 500 icons and 100 annotation marks with unique ids', () => {
    expect(STAMP_ASSETS.filter((a) => a.group === 'icon')).toHaveLength(500)
    expect(STAMP_ASSETS.filter((a) => a.group === 'annotation')).toHaveLength(100)
    expect(new Set(STAMP_ASSETS.map((a) => a.id)).size).toBe(STAMP_ASSETS.length)
  })

  it('has an id the panel command schema accepts for every asset', () => {
    for (const asset of STAMP_ASSETS) {
      expect(overlayStampSchema.safeParse(asset.id).success, asset.id).toBe(true)
      expect(overlayCommandSchema.safeParse({ type: 'stamp', stamp: asset.id }).success).toBe(true)
    }
  })

  it('has a url for every asset', () => {
    for (const asset of STAMP_ASSETS) expect(asset.url, asset.id).toBeTruthy()
  })
})

describe('stamp schema', () => {
  it('keeps accepting the stamps drawn in code', () => {
    for (const stamp of overlayBuiltInStampSchema.options) {
      expect(overlayStampSchema.safeParse(stamp).success).toBe(true)
    }
  })

  it('accepts icon pack ids only in the expected shape', () => {
    expect(overlayAssetStampSchema.safeParse('icon:001_document').success).toBe(true)
    expect(overlayAssetStampSchema.safeParse('annotation:A001_arrow-right').success).toBe(true)
    for (const bad of [
      'icon:',
      'icon:../x',
      'icon:a/b',
      'icon:a b',
      'other:001_document',
      'icon',
      `icon:${'a'.repeat(80)}`
    ]) {
      expect(overlayStampSchema.safeParse(bad).success, bad).toBe(false)
    }
  })
})

describe('stamp picker helpers', () => {
  it('finds the tab of a stamp', () => {
    expect(stampGroupOf('check')).toBe('basic')
    expect(stampGroupOf('icon:001_document')).toBe('icon')
    expect(stampGroupOf('annotation:A001_arrow-right')).toBe('annotation')
  })

  it('treats dashes, underscores and spaces alike when searching', () => {
    expect(normalizeStampSearch('  Arrow-Right ')).toBe('arrow right')
    expect(normalizeStampSearch('arrow_right')).toBe('arrow right')
    const hits = filterStampAssets(STAMP_ASSETS, 'annotation', 'arrow right')
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.every((a) => a.group === 'annotation')).toBe(true)
  })

  it('keeps a whole pack for an empty query and nothing for an unknown word', () => {
    expect(filterStampAssets(STAMP_ASSETS, 'icon', '')).toHaveLength(500)
    expect(filterStampAssets(STAMP_ASSETS, 'icon', '   ')).toHaveLength(500)
    expect(filterStampAssets(STAMP_ASSETS, 'icon', 'zzzzqqq')).toHaveLength(0)
  })
})

describe('icon stamps as annotations', () => {
  const iconId = STAMP_ASSETS[0].id
  const stampAt = (stamp: string): Parameters<typeof drawAnnotation>[1] => ({
    tool: 'stamp',
    stamp,
    color: '#ff3b5c',
    width: 4,
    points: [{ x: 100, y: 80 }]
  })

  it('shares the stamp bounds and hit area with the built-in stamps', () => {
    const annotation = { id: 'a1', ...stampAt(iconId) }
    const bounds = annotationBounds(annotation)
    expect(bounds.width).toBeGreaterThanOrEqual(STAMP_SIZE)
    expect(bounds.height).toBeGreaterThanOrEqual(STAMP_SIZE)
    expect(hitTest(annotation, { x: 100, y: 80 }, 8)).toBe(true)
    expect(hitTest(annotation, { x: 400, y: 400 }, 8)).toBe(false)
  })

  it('knows which ids belong to the catalog', () => {
    expect(isKnownStamp(iconId)).toBe(true)
    expect(isKnownStamp('icon:does-not-exist')).toBe(false)
    expect(isKnownStamp('check')).toBe(false)
  })

  describe('drawing', () => {
    const calls: string[] = []
    const context = new Proxy(
      {},
      {
        get: (_target, name) => {
          return (): void => {
            calls.push(String(name))
          }
        },
        set: () => true
      }
    ) as unknown as CanvasRenderingContext2D

    class FakeImage {
      static created: FakeImage[] = []
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      naturalWidth = 0
      src = ''
      constructor() {
        FakeImage.created.push(this)
      }
    }

    beforeEach(() => {
      calls.length = 0
      FakeImage.created = []
      vi.stubGlobal('Image', FakeImage)
    })

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    it('does not throw where there is no DOM and outlines the stamp', () => {
      vi.unstubAllGlobals()
      expect(() => drawAnnotation(context, stampAt(STAMP_ASSETS[3].id))).not.toThrow()
      expect(calls).toContain('strokeRect')
      expect(calls).not.toContain('drawImage')
    })

    it('outlines an id outside the catalog instead of drawing nothing', () => {
      drawAnnotation(context, stampAt('annotation:nope'))
      expect(calls).toContain('strokeRect')
      expect(FakeImage.created).toHaveLength(0)
    })

    it('draws nothing while the image loads, then draws it and tells the canvas', () => {
      const id = STAMP_ASSETS[1].id
      const changed = vi.fn()
      const stop = onStampImageChange(changed)

      drawAnnotation(context, stampAt(id))
      expect(calls).not.toContain('drawImage')
      expect(calls).not.toContain('strokeRect')
      expect(FakeImage.created).toHaveLength(1)

      const image = FakeImage.created[0]
      image.naturalWidth = 512
      image.onload?.()
      expect(changed).toHaveBeenCalledTimes(1)
      expect(stampImageEntry(id)?.state).toBe('ready')

      calls.length = 0
      drawAnnotation(context, stampAt(id))
      expect(calls).toContain('drawImage')
      // The same image is reused, not created again.
      expect(FakeImage.created).toHaveLength(1)
      stop()
    })

    it('outlines a stamp whose image failed to load', () => {
      const id = STAMP_ASSETS[2].id
      drawAnnotation(context, stampAt(id))
      FakeImage.created[0].onerror?.()
      calls.length = 0
      drawAnnotation(context, stampAt(id))
      expect(calls).toContain('strokeRect')
      expect(calls).not.toContain('drawImage')
    })

    it('loads an image only when it is first needed', () => {
      expect(FakeImage.created).toHaveLength(0)
    })
  })
})
