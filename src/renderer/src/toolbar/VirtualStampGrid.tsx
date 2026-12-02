import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { loadStampSvg, type StampAsset } from '../assets/stamps'
import { customizeStampSvg, stampSvgDataUrl } from '../overlay/stampSvg'
import {
  horizontalStampRange,
  nextStampIndex,
  STAMP_CELL_SIZE,
  verticalStampRange,
  visibleStampTabIndex,
  type StampNavigationKey
} from './stampVirtual'

let firstThumbnailReadyLogged = false
let firstThumbnailFailureLogged = false

function logThumbnailOnce(kind: 'ready' | 'failed', line: string): void {
  if (kind === 'ready') {
    if (firstThumbnailReadyLogged) return
    firstThumbnailReadyLogged = true
  } else {
    if (firstThumbnailFailureLogged) return
    firstThumbnailFailureLogged = true
  }
  void window.api.diagnosticsLog(line).catch(() => undefined)
}

const StampThumbnail = memo(function StampThumbnail(props: {
  asset: StampAsset
  color: string
  width: number
}): React.JSX.Element {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let alive = true
    const startedAt = performance.now()
    const load = loadStampSvg(props.asset.id)
    setSrc('')
    if (!load) {
      logThumbnailOnce('failed', `Stamp picker SVG missing: ${props.asset.id}`)
      return () => {
        alive = false
      }
    }
    void load
      .then((source) => customizeStampSvg(source, props.color, props.width, 28))
      .then((svg) => {
        if (!alive) return
        setSrc(stampSvgDataUrl(svg))
        logThumbnailOnce(
          'ready',
          `Stamp picker SVG ready: ${props.asset.id} in ${Math.max(0, performance.now() - startedAt).toFixed(1)} ms`
        )
      })
      .catch((error: unknown) => {
        if (!alive) return
        const detail = error instanceof Error ? error.message : String(error)
        logThumbnailOnce(
          'failed',
          `Stamp picker SVG failed: ${props.asset.id} (${detail.slice(0, 300)})`
        )
      })
    return () => {
      alive = false
    }
  }, [props.asset.id, props.color, props.width])
  return src ? (
    <img src={src} alt="" width={28} height={28} decoding="async" draggable={false} />
  ) : (
    <span className="tb-stamp__loading" aria-hidden="true" />
  )
})

export const VirtualStampGrid = memo(function VirtualStampGrid(props: {
  assets: readonly StampAsset[]
  selected: string
  color: string
  width: number
  horizontal: boolean
  onChoose: (id: string) => void
}): React.JSX.Element {
  const viewportRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<number | null>(null)
  const [viewport, setViewport] = useState({ width: 240, height: 160 })
  const [offset, setOffset] = useState(0)
  const [activeIndex, setActiveIndex] = useState(() => {
    const selected = props.assets.findIndex((asset) => asset.id === props.selected)
    return selected >= 0 ? selected : 0
  })
  const [pendingFocus, setPendingFocus] = useState<number | null>(null)

  useEffect(() => {
    const element = viewportRef.current
    if (!element) return
    const measure = (): void =>
      setViewport({ width: element.clientWidth || 1, height: element.clientHeight || 1 })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    },
    []
  )

  // A search, tab change, or recent-first reorder starts at the beginning and gives the selected
  // result (or the first result) the one roving tab stop.
  useEffect(() => {
    const element = viewportRef.current
    if (element) {
      element.scrollTop = 0
      element.scrollLeft = 0
    }
    const selected = props.assets.findIndex((asset) => asset.id === props.selected)
    setActiveIndex(selected >= 0 ? selected : 0)
    setPendingFocus(null)
    setOffset(0)
  }, [props.assets, props.selected])

  const range = useMemo(
    () =>
      props.horizontal
        ? horizontalStampRange(props.assets.length, viewport.width, offset)
        : verticalStampRange(props.assets.length, viewport.width, viewport.height, offset),
    [offset, props.assets.length, props.horizontal, viewport]
  )
  const visible = props.assets.slice(range.start, range.end)
  const tabIndex = visibleStampTabIndex(activeIndex, range, props.assets.length)

  // pendingFocus is a dependency on purpose. Arrowing to an item already inside the same virtual
  // range must still move focus; depending only on range.start/end left focus on the old button.
  useEffect(() => {
    if (pendingFocus === null || pendingFocus < range.start || pendingFocus >= range.end) return
    viewportRef.current
      ?.querySelector<HTMLButtonElement>(`[data-stamp-index="${pendingFocus}"]`)
      ?.focus()
    setPendingFocus(null)
  }, [pendingFocus, range.end, range.start])

  const focusIndex = (index: number): void => {
    const element = viewportRef.current
    if (!element) return
    setActiveIndex(index)
    setPendingFocus(index)
    const nextOffset = props.horizontal
      ? index * STAMP_CELL_SIZE
      : Math.floor(index / range.columns) * STAMP_CELL_SIZE
    if (props.horizontal) element.scrollLeft = nextOffset
    else element.scrollTop = nextOffset
    setOffset(nextOffset)
  }

  return (
    <div
      ref={viewportRef}
      className={`tb-stamps__grid${props.horizontal ? ' tb-stamps__grid--horizontal' : ''}`}
      role="grid"
      aria-label="Stamp icons"
      onScroll={(event) => {
        const element = event.currentTarget
        if (frameRef.current !== null) return
        frameRef.current = requestAnimationFrame(() => {
          frameRef.current = null
          setOffset(props.horizontal ? element.scrollLeft : element.scrollTop)
        })
      }}
    >
      <div
        className="tb-stamps__virtual"
        role="row"
        style={
          props.horizontal
            ? { width: range.totalSize, height: STAMP_CELL_SIZE }
            : { height: range.totalSize, width: '100%' }
        }
      >
        {visible.map((asset, visibleIndex) => {
          const index = range.start + visibleIndex
          const row = Math.floor(index / range.columns)
          const column = index % range.columns
          return (
            <button
              key={asset.id}
              type="button"
              role="gridcell"
              className="tb-stamp"
              style={{
                transform: props.horizontal
                  ? `translateX(${index * STAMP_CELL_SIZE}px)`
                  : `translate(${column * STAMP_CELL_SIZE}px, ${row * STAMP_CELL_SIZE}px)`
              }}
              aria-pressed={props.selected === asset.id}
              aria-label={asset.name}
              title={asset.name}
              data-stamp-index={index}
              tabIndex={index === tabIndex ? 0 : -1}
              onFocus={() => setActiveIndex(index)}
              onClick={() => props.onChoose(asset.id)}
              onKeyDown={(event) => {
                const key = event.key as StampNavigationKey
                const next = nextStampIndex(
                  index,
                  key,
                  props.assets.length,
                  range.columns,
                  props.horizontal
                )
                if (next === undefined) return
                event.preventDefault()
                focusIndex(next)
              }}
            >
              <StampThumbnail asset={asset} color={props.color} width={props.width} />
            </button>
          )
        })}
      </div>
    </div>
  )
})
