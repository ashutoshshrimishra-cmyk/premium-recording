import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { loadStampSvg, type StampAsset } from '../assets/stamps'
import { customizeStampSvg, stampSvgDataUrl } from '../overlay/stampSvg'
import {
  horizontalStampRange,
  nextStampIndex,
  STAMP_CELL_SIZE,
  verticalStampRange,
  type StampNavigationKey
} from './stampVirtual'

const StampThumbnail = memo(function StampThumbnail(props: {
  asset: StampAsset
  color: string
  width: number
}): React.JSX.Element {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let alive = true
    const load = loadStampSvg(props.asset.id)
    setSrc('')
    void load
      ?.then((source) => customizeStampSvg(source, props.color, props.width, 28))
      .then((svg) => {
        if (alive) setSrc(stampSvgDataUrl(svg))
      })
      .catch(() => undefined)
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
  const pendingFocusRef = useRef<number | null>(null)
  const [viewport, setViewport] = useState({ width: 240, height: 160 })
  const [offset, setOffset] = useState(0)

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

  useEffect(() => {
    const element = viewportRef.current
    if (element) {
      element.scrollTop = 0
      element.scrollLeft = 0
    }
    setOffset(0)
  }, [props.assets])

  const range = useMemo(
    () =>
      props.horizontal
        ? horizontalStampRange(props.assets.length, viewport.width, offset)
        : verticalStampRange(props.assets.length, viewport.width, viewport.height, offset),
    [offset, props.assets.length, props.horizontal, viewport]
  )
  const visible = props.assets.slice(range.start, range.end)

  useEffect(() => {
    const index = pendingFocusRef.current
    if (index === null || index < range.start || index >= range.end) return
    pendingFocusRef.current = null
    viewportRef.current?.querySelector<HTMLButtonElement>(`[data-stamp-index="${index}"]`)?.focus()
  }, [range.end, range.start])

  const focusIndex = (index: number): void => {
    const element = viewportRef.current
    if (!element) return
    pendingFocusRef.current = index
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
      role="group"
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
