import { memo, useMemo, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { GripVertical, SlidersHorizontal } from 'lucide-react'
import { ROUND_EDGE_INSET, ROUND_HUB_RADIUS, ROUND_SIZE } from '../../../shared/roundPanel'
import { collapseFrame, isRoundAnimating, type RoundPhase } from './roundCollapse'
import {
  ROUND_SEGMENTS,
  activeArcPath,
  hubButtonRect,
  hubCollapseRect,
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
  inner: ROUND_HUB_RADIUS + 4,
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
  /** Collapse state and animation progress (0 = full menu, 1 = dot). */
  phase: RoundPhase
  progress: number
  /** Collapses the menu to a dot, or expands the dot again. */
  onToggleCollapse: () => void
}): React.JSX.Element {
  const { segments, onActivate, optionsOpen, onToggleOptions, phase, progress, onToggleCollapse } =
    props
  const paths = useMemo(() => ROUND_SEGMENTS.map((_, index) => wedgePath(index, RING, 0)), [])
  const arcs = useMemo(() => ROUND_SEGMENTS.map((_, index) => activeArcPath(index, RING)), [])
  const drag = hubDragRect(ROUND_HUB_RADIUS)
  const hubButton = hubButtonRect(ROUND_HUB_RADIUS)
  const collapse = hubCollapseRect(ROUND_HUB_RADIUS)
  /** Segment that is hovered or focused; its name is shown in the middle. */
  const [hovered, setHovered] = useState<number | null>(null)
  const frame = collapseFrame(progress)
  const resting = phase === 'expanded'
  const showDot = phase === 'collapsed' || progress > 0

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

  const handleMove = (event: MouseEvent<SVGSVGElement>): void => {
    const box = event.currentTarget.getBoundingClientRect()
    const scale = box.width > 0 ? ROUND_SIZE / box.width : 1
    setHovered(
      segmentAt((event.clientX - box.left) * scale, (event.clientY - box.top) * scale, RING)
    )
  }

  const handleKey = (event: KeyboardEvent<SVGPathElement>, key: RoundSegment): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    activate(key)
  }

  const hoveredItem = hovered === null ? undefined : segments[ROUND_SEGMENTS[hovered]]
  const spinning = isRoundAnimating(phase) || phase === 'collapsed'

  return (
    <div className="tb-round-wrap" style={{ width: ROUND_SIZE, height: ROUND_SIZE }}>
      <div
        className="tb-round"
        data-resting={resting || undefined}
        style={{
          width: ROUND_SIZE,
          height: ROUND_SIZE,
          transform: spinning ? `rotate(${frame.rotation}deg) scale(${frame.scale})` : undefined
        }}
      >
        <svg
          className="tb-round__ring"
          width={ROUND_SIZE}
          height={ROUND_SIZE}
          viewBox={`0 0 ${ROUND_SIZE} ${ROUND_SIZE}`}
          role="toolbar"
          aria-label="Annotation tools"
          onClick={handleClick}
          onMouseMove={handleMove}
          onMouseLeave={() => setHovered(null)}
        >
          <circle cx={CENTER} cy={CENTER} r={CENTER - 0.5} className="tb-round__bg" />
          <circle cx={CENTER} cy={CENTER} r={CENTER - 2} className="tb-round__rim" />
          <g className="tb-round__content" style={{ opacity: spinning ? frame.contentOpacity : 1 }}>
            {ROUND_SEGMENTS.map((key, index) => {
              const item = segments[key]
              const center = segmentCenter(index, RING)
              return (
                <g key={key}>
                  <path
                    d={paths[index]}
                    className="tb-round__seg"
                    role="button"
                    tabIndex={item.disabled || !resting ? -1 : 0}
                    aria-label={item.label}
                    aria-pressed={item.pressed ?? undefined}
                    aria-disabled={item.disabled || undefined}
                    onKeyDown={(event) => handleKey(event, key)}
                    onFocus={() => setHovered(index)}
                    onBlur={() => setHovered(null)}
                  >
                    <title>{item.title ?? item.label}</title>
                  </path>
                  {item.pressed && <path d={arcs[index]} className="tb-round__arc" />}
                  <g
                    className={`tb-round__icon${item.danger ? ' tb-round__icon--danger' : ''}`}
                    aria-hidden="true"
                    data-disabled={item.disabled || undefined}
                  >
                    {item.icon(center.x, center.y)}
                  </g>
                </g>
              )
            })}
            <circle cx={CENTER} cy={CENTER} r={ROUND_HUB_RADIUS} className="tb-round__hub" />
            {hoveredItem && (
              <text
                x={CENTER}
                y={CENTER + 4}
                textAnchor="middle"
                className="tb-round__label"
                aria-hidden="true"
              >
                {hoveredItem.label}
              </text>
            )}
          </g>
        </svg>
        {resting && (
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
          </div>
        )}
        {resting && (
          <button
            type="button"
            className="tb-round__collapse"
            aria-label="Shrink to a dot"
            title="Shrink to a dot"
            style={{
              left: CENTER + collapse.x,
              top: CENTER + collapse.y,
              width: collapse.width,
              height: collapse.height
            }}
            onClick={onToggleCollapse}
          >
            {!hoveredItem && <span className="tb-round__collapse-dot" />}
          </button>
        )}
        {resting && (
          <button
            type="button"
            className="tb-round__options"
            aria-pressed={optionsOpen}
            aria-label={optionsOpen ? 'Hide options' : 'Show options'}
            title={
              optionsOpen ? 'Hide options and panel position' : 'Show options and panel position'
            }
            style={{
              left: CENTER + hubButton.x,
              top: CENTER + hubButton.y,
              width: hubButton.width,
              height: hubButton.height
            }}
            onClick={onToggleOptions}
          >
            <SlidersHorizontal size={13} />
          </button>
        )}
      </div>
      {showDot && (
        <div
          className="tb-round__dot"
          data-active={phase === 'collapsed' || undefined}
          style={{ opacity: frame.dotOpacity }}
        >
          {phase === 'collapsed' && (
            <button
              type="button"
              className="tb-round__dot-button"
              aria-label="Open the tools"
              title="Open the tools"
              onClick={onToggleCollapse}
            />
          )}
        </div>
      )}
    </div>
  )
})
