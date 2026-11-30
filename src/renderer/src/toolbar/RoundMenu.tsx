import { memo, useMemo, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { GripVertical, SlidersHorizontal } from 'lucide-react'
import { ROUND_EDGE_INSET, ROUND_HUB_RADIUS, ROUND_SIZE } from '../../../shared/roundPanel'
import {
  ROUND_SEGMENTS,
  hubButtonRect,
  hubDragRect,
  segmentAt,
  segmentCenter,
  wedgePath,
  type RingGeometry,
  type RoundSegment
} from './roundGeometry'

export interface RoundSegmentItem {
  label: string
  title?: string
  /** Renders the icon centered at (x, y) inside the SVG. */
  icon: (x: number, y: number) => ReactNode
  pressed?: boolean
  disabled?: boolean
  danger?: boolean
}

const CENTER = ROUND_SIZE / 2
const RING: RingGeometry = {
  cx: CENTER,
  cy: CENTER,
  inner: ROUND_HUB_RADIUS + 3,
  outer: CENTER - ROUND_EDGE_INSET,
  count: ROUND_SEGMENTS.length
}

/** Radial panel: one wedge per tool around a hub with the drag handle and the options button. */
export const RoundMenu = memo(function RoundMenu(props: {
  segments: Record<RoundSegment, RoundSegmentItem>
  /** Called for a segment that is not disabled; does what the matching panel button does. */
  onActivate: (key: RoundSegment) => void
  optionsOpen: boolean
  onToggleOptions: () => void
}): React.JSX.Element {
  const { segments, onActivate, optionsOpen, onToggleOptions } = props
  const paths = useMemo(() => ROUND_SEGMENTS.map((_, index) => wedgePath(index, RING)), [])
  const drag = hubDragRect(ROUND_HUB_RADIUS)
  const hubButton = hubButtonRect(ROUND_HUB_RADIUS)

  const activate = (key: RoundSegment): void => {
    if (!segments[key].disabled) onActivate(key)
  }

  // One handler for the whole ring, using the same geometry as the tests.
  const handleClick = (event: MouseEvent<SVGSVGElement>): void => {
    const box = event.currentTarget.getBoundingClientRect()
    const scale = box.width > 0 ? ROUND_SIZE / box.width : 1
    const index = segmentAt(
      (event.clientX - box.left) * scale,
      (event.clientY - box.top) * scale,
      RING
    )
    if (index !== null) activate(ROUND_SEGMENTS[index])
  }

  const handleKey = (event: KeyboardEvent<SVGPathElement>, key: RoundSegment): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    activate(key)
  }

  return (
    <div className="tb-round" style={{ width: ROUND_SIZE, height: ROUND_SIZE }}>
      <svg
        className="tb-round__ring"
        width={ROUND_SIZE}
        height={ROUND_SIZE}
        viewBox={`0 0 ${ROUND_SIZE} ${ROUND_SIZE}`}
        role="toolbar"
        aria-label="Annotation tools"
        onClick={handleClick}
      >
        <circle cx={CENTER} cy={CENTER} r={CENTER} className="tb-round__bg" />
        {ROUND_SEGMENTS.map((key, index) => {
          const item = segments[key]
          const center = segmentCenter(index, RING)
          return (
            <g key={key}>
              <path
                d={paths[index]}
                className={`tb-round__seg${item.danger ? ' tb-round__seg--danger' : ''}`}
                role="button"
                tabIndex={item.disabled ? -1 : 0}
                aria-label={item.label}
                aria-pressed={item.pressed ?? undefined}
                aria-disabled={item.disabled || undefined}
                onKeyDown={(event) => handleKey(event, key)}
              >
                <title>{item.title ?? item.label}</title>
              </path>
              <g
                className="tb-round__icon"
                aria-hidden="true"
                data-disabled={item.disabled || undefined}
              >
                {item.icon(center.x, center.y - 7)}
                <text x={center.x} y={center.y + 15} textAnchor="middle">
                  {item.label}
                </text>
              </g>
            </g>
          )
        })}
        <circle cx={CENTER} cy={CENTER} r={ROUND_HUB_RADIUS} className="tb-round__hub" />
      </svg>
      <div
        className="tb-round__drag"
        title="Drag to move the panel"
        aria-hidden="true"
        style={{
          left: CENTER + drag.x,
          top: CENTER + drag.y,
          width: drag.width,
          height: drag.height
        }}
      >
        <GripVertical size={14} style={{ transform: 'rotate(90deg)' }} />
        <span>Premium</span>
      </div>
      <button
        type="button"
        className="tb-round__options"
        aria-pressed={optionsOpen}
        aria-label={optionsOpen ? 'Hide options' : 'Show options'}
        title={optionsOpen ? 'Hide options and panel position' : 'Show options and panel position'}
        style={{
          left: CENTER + hubButton.x,
          top: CENTER + hubButton.y,
          width: hubButton.width,
          height: hubButton.height
        }}
        onClick={onToggleOptions}
      >
        <SlidersHorizontal size={14} />
      </button>
    </div>
  )
})
