import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  Brush,
  Check,
  Circle,
  CircleAlert,
  CircleDot,
  CircleQuestionMark,
  Eraser,
  Flag,
  Flashlight,
  GripVertical,
  Heart,
  Highlighter,
  Mic,
  MicOff,
  MousePointer2,
  MoveDiagonal,
  MoveUpRight,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Pen,
  PenLine,
  PenTool,
  Pencil,
  Redo2,
  RectangleHorizontal,
  Save,
  Slash,
  Smile,
  Square,
  SquareDashedMousePointer,
  Stamp,
  Star,
  Trash2,
  Type,
  Undo2,
  X,
  Zap,
  type LucideIcon
} from 'lucide-react'
import type {
  MicCommand,
  MicState,
  OverlayCommand,
  OverlayFontFamily,
  OverlayHistoryState,
  OverlayBuiltInStamp,
  OverlayPenType,
  OverlayShape,
  OverlaySpotlightShape,
  OverlayStamp,
  OverlayTool,
  PanelDock,
  PanelLayout,
  PanelRoundSide,
  SpotlightSettings
} from '../../../shared/ipc-schemas'
import { showShortcut } from '../app/platform'
import { DEFAULT_SHORTCUTS } from '../../../shared/shortcuts'
import { cursorEffectSettingsSchema, spotlightSettingsSchema } from '../../../shared/ipc-schemas'
import { defaultCursorEffect, type CursorEffectSettings } from '../overlay/cursorEffect'
import {
  COLORS,
  DEFAULT_COLOR,
  DEFAULT_FONT_FAMILY,
  DEFAULT_FONT_SIZE,
  DEFAULT_SHAPE,
  DEFAULT_STAMP,
  DEFAULT_WIDTH,
  FONT_SIZES,
  PEN_TYPES,
  STAMPS,
  TEXT_FONTS,
  WIDTHS,
  fontStack
} from '../overlay/options'
import { DEFAULT_PEN_TYPE } from '../overlay/penStyles'
import {
  DEFAULT_SPOTLIGHT_SETTINGS,
  SPOTLIGHT_SHAPES,
  SPOTLIGHT_SIZE_PRESETS
} from '../overlay/spotlight'
import { PenPreview } from './PenPreview'
import { STAMP_ASSETS } from '../assets/stamps'
import { addRecentStamp, stampGroupOf, stampSearchResults, type StampGroup } from './stampSearch'
import { VirtualStampGrid } from './VirtualStampGrid'
import { RoundMenu, type RoundSegmentItem } from './RoundMenu'
import { useRoundCollapse } from './useRoundCollapse'
import { shouldExpandForMessage } from './roundCollapse'
import { ROUND_POPOVER_GAP, ROUND_POPOVER_WIDTH, ROUND_SIZE } from '../../../shared/roundPanel'
import type { RoundSegment } from './roundGeometry'

type Panel = 'tool' | 'format' | 'mic' | 'cursor'

const CURSOR_STORAGE_KEY = 'premium-recording.cursorEffect'
const SPOTLIGHT_STORAGE_KEY = 'premium-recording.spotlight'

function loadCursorEffect(): CursorEffectSettings {
  try {
    const raw = window.localStorage.getItem(CURSOR_STORAGE_KEY)
    if (!raw) return defaultCursorEffect
    const parsed = cursorEffectSettingsSchema.safeParse({
      ...defaultCursorEffect,
      ...(JSON.parse(raw) as object)
    })
    return parsed.success ? parsed.data : defaultCursorEffect
  } catch {
    return defaultCursorEffect
  }
}

function loadSpotlightSettings(): SpotlightSettings {
  try {
    const raw = window.localStorage.getItem(SPOTLIGHT_STORAGE_KEY)
    if (!raw) return DEFAULT_SPOTLIGHT_SETTINGS
    const parsed = spotlightSettingsSchema.safeParse({
      ...DEFAULT_SPOTLIGHT_SETTINGS,
      ...(JSON.parse(raw) as object)
    })
    return parsed.success ? parsed.data : DEFAULT_SPOTLIGHT_SETTINGS
  } catch {
    return DEFAULT_SPOTLIGHT_SETTINGS
  }
}
type SaveState = 'idle' | 'saving' | 'saved' | 'failed'

const TOOLS: ReadonlyArray<{ tool: OverlayTool; label: string; Icon: LucideIcon }> = [
  { tool: 'mouse', label: 'Mouse', Icon: MousePointer2 },
  { tool: 'select', label: 'Select', Icon: SquareDashedMousePointer },
  { tool: 'text', label: 'Text', Icon: Type },
  { tool: 'draw', label: 'Draw', Icon: Pencil },
  { tool: 'stamp', label: 'Stamp', Icon: Stamp },
  { tool: 'spotlight', label: 'Spotlight', Icon: Flashlight },
  { tool: 'eraser', label: 'Eraser', Icon: Eraser }
]

const SHAPES: ReadonlyArray<{ shape: OverlayShape; label: string; Icon: LucideIcon }> = [
  { shape: 'pen', label: 'Pen', Icon: Pencil },
  { shape: 'line', label: 'Line', Icon: Slash },
  { shape: 'arrow', label: 'Arrow', Icon: MoveUpRight },
  { shape: 'doubleArrow', label: 'Double arrow', Icon: MoveDiagonal },
  { shape: 'rect', label: 'Rectangle', Icon: Square },
  { shape: 'roundRect', label: 'Rounded', Icon: RectangleHorizontal },
  { shape: 'ellipse', label: 'Ellipse', Icon: Circle }
]

const PEN_TYPE_ICONS: Record<OverlayPenType, LucideIcon> = {
  ballpoint: Pen,
  nib: PenTool,
  gel: PenLine,
  marker: Brush,
  highlighter: Highlighter
}

const STAMP_ICONS: Record<OverlayBuiltInStamp, LucideIcon> = {
  check: Check,
  cross: X,
  star: Star,
  heart: Heart,
  question: CircleQuestionMark,
  arrow: ArrowRight,
  exclamation: CircleAlert,
  lightning: Zap,
  flag: Flag,
  smiley: Smile
}

const DOCKS: ReadonlyArray<{ dock: PanelDock; label: string; Icon: LucideIcon }> = [
  { dock: 'left', label: 'Dock left', Icon: PanelLeft },
  { dock: 'right', label: 'Dock right', Icon: PanelRight },
  { dock: 'top', label: 'Dock top', Icon: PanelTop },
  { dock: 'bottom', label: 'Dock bottom', Icon: PanelBottom },
  { dock: 'round', label: 'Round panel', Icon: CircleDot }
]

const ROUND_ICON = 20

/** A lucide icon centered at (x, y) inside the round panel SVG. */
function ringIcon(Icon: LucideIcon): (x: number, y: number) => React.JSX.Element {
  return function renderRingIcon(x: number, y: number): React.JSX.Element {
    return (
      <Icon size={ROUND_ICON} strokeWidth={1.5} x={x - ROUND_ICON / 2} y={y - ROUND_ICON / 2} />
    )
  }
}

const INITIAL_MIC: MicState = {
  muted: false,
  level: 0,
  denoised: false,
  bypassed: false,
  available: false
}

function ToolButton(props: {
  label: string
  icon: ReactNode
  pressed?: boolean
  disabled?: boolean
  title?: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="tb-button"
      aria-pressed={props.pressed}
      disabled={props.disabled}
      title={props.title ?? props.label}
      onClick={props.onClick}
    >
      <span className="tb-button__icon" aria-hidden="true">
        {props.icon}
      </span>
      <span className="tb-button__label">{props.label}</span>
    </button>
  )
}

const STAMP_GROUPS: ReadonlyArray<{ key: StampGroup; label: string }> = [
  { key: 'basic', label: 'Basic' },
  { key: 'icon', label: 'Icons' },
  { key: 'annotation', label: 'Annotation' }
]

const RECENT_STAMPS_KEY = 'premium-recording.recentStamps'

function loadRecentStamps(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(RECENT_STAMPS_KEY) ?? '[]')
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string').slice(0, 16)
      : []
  } catch {
    return []
  }
}

/** Stamp tool options: built-ins plus two lazy, searchable and virtualized SVG packs. */
function StampPicker(props: {
  stamp: OverlayStamp
  color: string
  width: number
  horizontal: boolean
  onChoose: (next: OverlayStamp) => void
}): React.JSX.Element {
  const [group, setGroup] = useState<StampGroup>(() => stampGroupOf(props.stamp))
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [recent, setRecent] = useState(loadRecentStamps)
  const searchRef = useRef<HTMLInputElement>(null)
  const shortcutsSuspendedRef = useRef(false)
  const chooseRef = useRef(props.onChoose)
  useEffect(() => {
    chooseRef.current = props.onChoose
  })
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 150)
    return () => clearTimeout(timer)
  }, [query])
  const suspendSearchShortcuts = useCallback((suspended: boolean): void => {
    if (shortcutsSuspendedRef.current === suspended) return
    shortcutsSuspendedRef.current = suspended
    void window.api.shortcutsSuspend(suspended).catch(() => undefined)
  }, [])
  useEffect(
    () => () => {
      if (shortcutsSuspendedRef.current) suspendSearchShortcuts(false)
    },
    [suspendSearchShortcuts]
  )

  const choose = useCallback((id: string): void => {
    setRecent((current) => {
      const next = addRecentStamp(current, id)
      try {
        window.localStorage.setItem(RECENT_STAMPS_KEY, JSON.stringify(next))
      } catch {
        // Recent ordering is optional.
      }
      return next
    })
    chooseRef.current(id)
  }, [])
  const items = useMemo(() => {
    if (group === 'basic') return []
    return stampSearchResults(STAMP_ASSETS, group, debouncedQuery, recent)
  }, [debouncedQuery, group, recent])
  // Enter must use what is visibly typed, not the result from 150 ms ago.
  const firstImmediateItem = useMemo(() => {
    if (group === 'basic') return undefined
    return stampSearchResults(STAMP_ASSETS, group, query, recent)[0]
  }, [group, query, recent])

  return (
    <div className="tb-stamps">
      <div className="tb-stamps__bar" role="group" aria-label="Stamp type">
        {STAMP_GROUPS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            className="tb-chip"
            aria-pressed={group === key}
            onClick={() => {
              setGroup(key)
              if (key !== 'basic') requestAnimationFrame(() => searchRef.current?.focus())
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {group === 'basic' ? (
        <div className="tb-group tb-group--stamps tb-stamps__basic" role="group" aria-label="Stamp">
          {STAMPS.map(({ stamp: item, label }) => {
            const Icon = STAMP_ICONS[item]
            return (
              <button
                key={item}
                type="button"
                className="tb-chip tb-chip--icon"
                aria-pressed={props.stamp === item}
                aria-label={label}
                title={label}
                onClick={() => props.onChoose(item)}
              >
                <Icon size={17} />
              </button>
            )
          })}
        </div>
      ) : (
        <>
          <div className="tb-stamps__search-wrap">
            <input
              ref={searchRef}
              type="search"
              className="tb-stamps__search"
              aria-label="Search stamps"
              placeholder="Search name or category"
              value={query}
              onFocus={() => suspendSearchShortcuts(true)}
              onBlur={() => suspendSearchShortcuts(false)}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault()
                  event.stopPropagation()
                  if (query !== '') setQuery('')
                  else event.currentTarget.blur()
                } else if (event.key === 'Enter' && firstImmediateItem) {
                  event.preventDefault()
                  event.stopPropagation()
                  choose(firstImmediateItem.id)
                }
              }}
            />
            {query !== '' && (
              <button
                type="button"
                className="tb-stamps__clear"
                aria-label="Clear stamp search"
                title="Clear search"
                onClick={() => {
                  setQuery('')
                  searchRef.current?.focus()
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>
          {items.length > 0 ? (
            <VirtualStampGrid
              assets={items}
              selected={props.stamp}
              color={props.color}
              width={props.width}
              horizontal={props.horizontal}
              onChoose={choose}
            />
          ) : (
            <p className="tb-hint tb-stamps__empty">No matching stamps</p>
          )}
        </>
      )}
    </div>
  )
}

function ChipButton(props: {
  label: string
  icon?: ReactNode
  pressed: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="tb-chip"
      aria-pressed={props.pressed}
      title={props.label}
      onClick={props.onClick}
    >
      {props.icon}
      <span>{props.label}</span>
    </button>
  )
}

const ToolbarApp = memo(function ToolbarApp(): React.JSX.Element {
  const [tool, setTool] = useState<OverlayTool>('draw')
  const lastDrawingTool = useRef<OverlayTool>('draw')
  const [panel, setPanel] = useState<Panel>('tool')
  const [shape, setShape] = useState<OverlayShape>(DEFAULT_SHAPE)
  const [stamp, setStamp] = useState<OverlayStamp>(DEFAULT_STAMP)
  const [color, setColor] = useState(DEFAULT_COLOR)
  const [width, setWidth] = useState(DEFAULT_WIDTH)
  const [fontSize, setFontSize] = useState(DEFAULT_FONT_SIZE)
  const [penType, setPenType] = useState<OverlayPenType>(DEFAULT_PEN_TYPE)
  const [fontFamily, setFontFamily] = useState<OverlayFontFamily>(DEFAULT_FONT_FAMILY)
  const [history, setHistory] = useState<OverlayHistoryState>({
    canUndo: false,
    canRedo: false,
    hasAnnotations: false
  })
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [stopping, setStopping] = useState(false)
  const [message, setMessage] = useState('')
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [dock, setDock] = useState<PanelDock>('right')
  const [expanded, setExpanded] = useState(false)
  const [roundSide, setRoundSide] = useState<PanelRoundSide>('right')
  /** Round layout: whether the options popover next to the circle is open. */
  const [roundOpen, setRoundOpen] = useState(true)
  const applyLayout = useCallback((layout: PanelLayout): void => {
    setExpanded(layout.expanded)
    setRoundSide(layout.roundSide)
  }, [])
  const roundCollapse = useRoundCollapse(applyLayout)
  const [mic, setMic] = useState<MicState>(INITIAL_MIC)
  const [cursorEffect, setCursorEffect] = useState<CursorEffectSettings>(loadCursorEffect)
  const [spotlightSettings, setSpotlightSettings] =
    useState<SpotlightSettings>(loadSpotlightSettings)
  const [shortcuts, setShortcuts] = useState(DEFAULT_SHORTCUTS)
  const vertical = dock === 'left' || dock === 'right'
  const round = dock === 'round'

  // Shortcut hints and the cursor effect default come from the saved settings.
  useEffect(() => {
    window.api
      .getSettings()
      .then((settings) => {
        setShortcuts(settings.shortcuts)
        if (!settings.cursorEffect) {
          setCursorEffect((current) => ({ ...current, highlight: false, ripple: false }))
        }
      })
      .catch(() => undefined)
  }, [])

  const sendMic = useCallback((command: MicCommand): void => {
    window.api.panelSendMicCommand(command).catch((error: unknown) => {
      console.error('Microphone command failed', error)
      setMessage('Microphone did not respond.')
    })
  }, [])

  const send = useCallback((command: OverlayCommand): void => {
    window.api.overlaySendCommand(command).catch((error: unknown) => {
      console.error('Annotation command failed', error)
      setMessage('That did not work.')
    })
  }, [])

  useEffect(() => {
    const offHistory = window.api.onOverlayHistoryChanged(setHistory)
    const offMicState = window.api.onPanelMicState(setMic)
    window.api
      .panelGetLayout()
      .then((layout) => {
        setDock(layout.dock)
        setExpanded(layout.expanded)
        setRoundSide(layout.roundSide)
      })
      .catch(() => undefined)
    // Ctrl/Cmd+Shift+A or Escape on the canvas can switch modes without the toolbar.
    const offMode = window.api.onOverlayInteractiveChanged((interactive) => {
      if (!interactive) {
        setTool('mouse')
      } else {
        setTool((current) => (current === 'mouse' ? lastDrawingTool.current : current))
      }
    })
    return () => {
      offHistory()
      offMicState()
      offMode()
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [])

  // Push the saved cursor effect to the canvas once it is running, and after each change.
  useEffect(() => {
    window.api
      .overlaySendCommand({ type: 'cursorEffect', settings: cursorEffect })
      .catch((error: unknown) => console.error('Cursor effect command failed', error))
    try {
      window.localStorage.setItem(CURSOR_STORAGE_KEY, JSON.stringify(cursorEffect))
    } catch {
      // Persistence is optional.
    }
  }, [cursorEffect])

  useEffect(() => {
    window.api
      .overlaySendCommand({ type: 'spotlightSettings', settings: spotlightSettings })
      .catch((error: unknown) => console.error('Spotlight settings command failed', error))
    try {
      window.localStorage.setItem(SPOTLIGHT_STORAGE_KEY, JSON.stringify(spotlightSettings))
    } catch {
      // Persistence is optional.
    }
  }, [spotlightSettings])

  const toggleCursor = (key: 'highlight' | 'ripple' | 'drawPointer'): void => {
    setCursorEffect((current) => ({ ...current, [key]: !current[key] }))
  }

  const chooseSpotlightShape = (shape: OverlaySpotlightShape): void => {
    setSpotlightSettings((current) => ({ ...current, shape }))
  }

  const chooseSpotlightSize = (size: number): void => {
    setSpotlightSettings((current) => ({ ...current, size }))
  }

  const chooseTool = (next: OverlayTool): void => {
    setMessage('')
    setPanel('tool')
    setTool(next)
    if (next !== 'mouse') lastDrawingTool.current = next
    // Tools with options open the round panel's popover right away.
    if (next === 'draw' || next === 'text' || next === 'stamp' || next === 'spotlight')
      setRoundOpen(true)
    send({ type: 'tool', tool: next })
  }

  const changeDock = (next: PanelDock): void => {
    window.api
      .panelSetLayout({ dock: next })
      .then((layout) => {
        setDock(layout.dock)
        setExpanded(layout.expanded)
        setRoundSide(layout.roundSide)
      })
      .catch((error: unknown) => {
        console.error('Panel layout failed', error)
        setMessage('Panel could not be moved.')
      })
  }

  const chooseShape = (next: OverlayShape): void => {
    setShape(next)
    send({ type: 'shape', shape: next })
  }

  const chooseStamp = (next: OverlayStamp): void => {
    if (next === stamp) return
    setStamp(next)
    send({ type: 'stamp', stamp: next })
  }

  const chooseColor = (next: string): void => {
    if (next === color) return
    setColor(next)
    send({ type: 'color', color: next })
  }

  const chooseWidth = (next: number): void => {
    if (next === width) return
    setWidth(next)
    send({ type: 'width', width: next })
  }

  const chooseFontSize = (next: number): void => {
    setFontSize(next)
    send({ type: 'fontSize', fontSize: next })
  }

  const choosePenType = (next: OverlayPenType): void => {
    setPenType(next)
    send({ type: 'penType', penType: next })
  }

  const chooseFontFamily = (next: OverlayFontFamily): void => {
    setFontFamily(next)
    send({ type: 'fontFamily', fontFamily: next })
  }

  const requestStop = (): void => {
    if (stopping) return
    setStopping(true)
    setMessage('')
    window.api
      .overlayRequestStop()
      .then((requested) => {
        if (!requested) {
          setStopping(false)
          setMessage('Recording is not running.')
        }
      })
      .catch((error: unknown) => {
        setStopping(false)
        console.error('Stop request failed', error)
        setMessage('Could not stop the recording.')
      })
  }

  const saveScreenshot = (): void => {
    if (saveState === 'saving') return
    setSaveState('saving')
    setMessage('')
    window.api
      .overlaySaveScreenshot()
      .then((result) => {
        setSaveState('saved')
        setMessage(`Saved ${result.filePath.split(/[\\/]/).pop() || result.filePath}`)
      })
      .catch((error: unknown) => {
        setSaveState('failed')
        console.error('Screenshot failed', error)
        setMessage('Screenshot could not be saved.')
      })
      .finally(() => {
        if (saveTimer.current) clearTimeout(saveTimer.current)
        saveTimer.current = setTimeout(() => {
          setSaveState('idle')
          setMessage('')
        }, 3000)
      })
  }

  const saveLabel =
    saveState === 'saving'
      ? 'Saving'
      : saveState === 'saved'
        ? 'Saved'
        : saveState === 'failed'
          ? 'Failed'
          : 'Save'

  const colorGroup = (
    <div className="tb-group" role="group" aria-label="Color">
      {COLORS.map((item) => (
        <button
          key={item}
          type="button"
          className="tb-swatch"
          style={{ backgroundColor: item }}
          aria-label={`Color ${item}`}
          aria-pressed={color.toLowerCase() === item.toLowerCase()}
          onClick={() => chooseColor(item)}
        />
      ))}
      <input
        className="tb-color-input"
        type="color"
        value={color}
        aria-label="Custom color"
        title="Custom color"
        onChange={(event) => chooseColor(event.target.value)}
      />
    </div>
  )

  const widthGroup = (
    <div className="tb-group" role="group" aria-label="Stroke width">
      {WIDTHS.map((item) => (
        <button
          key={item}
          type="button"
          className="tb-width"
          aria-pressed={width === item}
          aria-label={`Stroke width ${item}`}
          title={`${item}px`}
          onClick={() => chooseWidth(item)}
        >
          <span
            style={{
              height: item,
              background: width === item ? 'var(--tb-text-strong)' : 'var(--tb-drag)'
            }}
          />
        </button>
      ))}
    </div>
  )

  const formatOptions = (
    <>
      {colorGroup}
      {widthGroup}
      <div className="tb-group" role="group" aria-label="Text size">
        {FONT_SIZES.map((item) => (
          <button
            key={item.size}
            type="button"
            className="tb-chip tb-chip--compact"
            aria-pressed={fontSize === item.size}
            title={`Text size ${item.size}px`}
            onClick={() => chooseFontSize(item.size)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </>
  )

  // Shown as soon as the Draw tool is selected: pen style, color, thickness and a live preview.
  const penControls = (
    <div className="tb-pen" role="group" aria-label="Pen">
      {shape === 'pen' && (
        <div className="tb-group" role="group" aria-label="Pen type">
          {PEN_TYPES.map(({ penType: item, label }) => {
            const Icon = PEN_TYPE_ICONS[item]
            return (
              <ChipButton
                key={item}
                label={label}
                icon={<Icon size={15} />}
                pressed={penType === item}
                onClick={() => choosePenType(item)}
              />
            )
          })}
        </div>
      )}
      {colorGroup}
      {widthGroup}
      <PenPreview color={color} width={width} shape={shape} penType={penType} />
    </div>
  )

  const fontGroup = (
    <div className="tb-group" role="group" aria-label="Text font">
      {TEXT_FONTS.map(({ fontFamily: item, label }) => (
        <button
          key={item}
          type="button"
          className="tb-chip tb-font"
          aria-pressed={fontFamily === item}
          title={`Text font ${label}`}
          style={{ fontFamily: fontStack(item) }}
          onClick={() => chooseFontFamily(item)}
        >
          {label}
        </button>
      ))}
    </div>
  )

  const micOptions = (
    <div className="tb-mic" role="group" aria-label="Microphone">
      <button
        type="button"
        className="tb-chip"
        aria-pressed={mic.muted}
        title={mic.muted ? 'Unmute the microphone' : 'Mute the microphone'}
        onClick={() => sendMic({ type: 'mute', muted: !mic.muted })}
      >
        {mic.muted ? <MicOff size={15} /> : <Mic size={15} />}
        <span>{mic.muted ? 'Muted' : 'Mute'}</span>
      </button>
      <div
        className="tb-meter"
        role="meter"
        aria-label="Microphone level"
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={mic.level}
      >
        <div className="tb-meter__fill" style={{ width: `${Math.round(mic.level * 100)}%` }} />
      </div>
      <button
        type="button"
        className="tb-chip"
        role="switch"
        aria-checked={mic.denoised}
        aria-pressed={mic.denoised}
        disabled={!mic.available || mic.bypassed}
        title={
          !mic.available
            ? 'AI noise removal is not available for this recording'
            : mic.bypassed
              ? 'AI noise removal was bypassed because it produced no sound'
              : 'Switch AI noise removal on or off'
        }
        onClick={() => sendMic({ type: 'denoise', active: !mic.denoised })}
      >
        <span>AI noise removal {mic.denoised ? 'on' : 'off'}</span>
      </button>
    </div>
  )

  const cursorOptions = (
    <div className="tb-group" role="group" aria-label="Cursor">
      <button
        type="button"
        className="tb-chip"
        role="switch"
        aria-checked={cursorEffect.highlight}
        aria-pressed={cursorEffect.highlight}
        title="Yellow halo that follows the mouse"
        onClick={() => toggleCursor('highlight')}
      >
        <span>Highlight</span>
      </button>
      <button
        type="button"
        className="tb-chip"
        role="switch"
        aria-checked={cursorEffect.ripple}
        aria-pressed={cursorEffect.ripple}
        title="Ring that expands on every click"
        onClick={() => toggleCursor('ripple')}
      >
        <span>Click effect</span>
      </button>
      <button
        type="button"
        className="tb-chip"
        role="switch"
        aria-checked={cursorEffect.drawPointer}
        aria-pressed={cursorEffect.drawPointer}
        title="Draw an arrow pointer. Use this when the cursor is missing in the video."
        onClick={() => toggleCursor('drawPointer')}
      >
        <span>Show pointer</span>
      </button>
    </div>
  )

  const spotlightOptions = (
    <div className="tb-spotlight" role="group" aria-label="Spotlight settings">
      <div className="tb-group" role="group" aria-label="Spotlight shape">
        {SPOTLIGHT_SHAPES.map(({ shape: item, label }) => (
          <ChipButton
            key={item}
            label={label}
            icon={
              item === 'round' ? (
                <Circle size={15} />
              ) : item === 'ellipse' ? (
                <Circle size={15} style={{ transform: 'scaleX(1.35)' }} />
              ) : (
                <RectangleHorizontal size={15} />
              )
            }
            pressed={spotlightSettings.shape === item}
            onClick={() => chooseSpotlightShape(item)}
          />
        ))}
      </div>
      <label className="tb-spotlight__size">
        <span>Size</span>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={spotlightSettings.size}
          aria-label="Spotlight size from point to full window"
          onChange={(event) => chooseSpotlightSize(Number(event.target.value))}
        />
        <output>{spotlightSettings.size}%</output>
      </label>
      <div
        className="tb-group tb-spotlight__presets"
        role="group"
        aria-label="Spotlight size preset"
      >
        {SPOTLIGHT_SIZE_PRESETS.map(({ label, size }) => (
          <button
            key={label}
            type="button"
            className="tb-chip tb-chip--compact"
            aria-pressed={spotlightSettings.size === size}
            title={`${label} spotlight size`}
            onClick={() => chooseSpotlightSize(size)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )

  const needsOptions =
    message !== '' ||
    panel === 'format' ||
    panel === 'cursor' ||
    panel === 'mic' ||
    (panel === 'tool' &&
      (tool === 'draw' || tool === 'stamp' || tool === 'text' || tool === 'spotlight'))
  // Horizontal docks get an extra row with the pen controls while Draw is selected.
  const penRow = !vertical && panel === 'tool' && tool === 'draw'
  // The round panel opens its popover on demand (hub button, tools with options, messages).
  const wantExpanded = round
    ? roundCollapse.phase === 'expanded' && (roundOpen || message !== '')
    : vertical
      ? needsOptions
      : penRow

  const { phase: roundPhase, toggle: toggleRoundCollapse } = roundCollapse
  // A message showing when the user collapses the panel must not reopen it.
  const dismissedMessage = useRef('')
  useEffect(() => {
    if (message === '' || roundPhase === 'collapsing') dismissedMessage.current = message
  }, [roundPhase, message])
  useEffect(() => {
    if (round && shouldExpandForMessage(roundPhase, message, dismissedMessage.current))
      toggleRoundCollapse()
  }, [round, roundPhase, message, toggleRoundCollapse])

  useEffect(() => {
    if (wantExpanded === expanded) return
    window.api
      .panelSetLayout({ expanded: wantExpanded })
      .then((layout) => {
        setExpanded(layout.expanded)
        setRoundSide(layout.roundSide)
      })
      .catch(() => undefined)
  }, [wantExpanded, expanded])

  let options: ReactNode
  if (message) {
    options = (
      <p className="tb-hint tb-hint--status" role="status" title={message}>
        {message}
      </p>
    )
  } else if (panel === 'format') {
    options = formatOptions
  } else if (panel === 'mic') {
    options = micOptions
  } else if (panel === 'cursor') {
    options = cursorOptions
  } else if (tool === 'spotlight') {
    options = spotlightOptions
  } else if (tool === 'draw') {
    const shapes = (
      <div className="tb-group" role="group" aria-label="Drawing shape">
        {SHAPES.map(({ shape: item, label, Icon }) => (
          <ChipButton
            key={item}
            label={label}
            icon={<Icon size={15} />}
            pressed={shape === item}
            onClick={() => chooseShape(item)}
          />
        ))}
      </div>
    )
    // Horizontal docks show the pen controls in their own row below.
    options =
      vertical || round ? (
        <>
          {shapes}
          {penControls}
        </>
      ) : (
        shapes
      )
  } else if (tool === 'text') {
    options = (
      <>
        {fontGroup}
        <p className="tb-hint">
          Click on the screen, type, then press Enter to place the text. Esc cancels.
        </p>
      </>
    )
  } else if (tool === 'stamp') {
    options = (
      <StampPicker
        stamp={stamp}
        color={color}
        width={width}
        horizontal={!vertical && !round}
        onChoose={chooseStamp}
      />
    )
  } else {
    const hints: Record<OverlayTool, string> = {
      mouse: `Mouse mode: use your desktop. Press ${showShortcut(shortcuts.toggleAnnotation)} or pick a tool to draw again.`,
      select: 'Click an annotation and drag to move it. Press Delete to remove it.',
      text: 'Click on the screen, type, then press Enter to place the text. Esc cancels.',
      draw: '',
      stamp: '',
      spotlight: 'The screen is dimmed except around your cursor.',
      eraser: 'Click or drag over an annotation to erase it.'
    }
    options = <p className="tb-hint">{hints[tool]}</p>
  }

  const toolButtons = (
    <>
      {TOOLS.map(({ tool: item, label, Icon }) => (
        <ToolButton
          key={item}
          label={label}
          icon={<Icon size={vertical ? 20 : 22} />}
          pressed={tool === item && panel === 'tool'}
          onClick={() => chooseTool(item)}
        />
      ))}
      <ToolButton
        label="Format"
        title="Color, stroke width and text size"
        icon={<span className="tb-format-swatch" style={{ backgroundColor: color }} />}
        pressed={panel === 'format'}
        onClick={() => setPanel((current) => (current === 'format' ? 'tool' : 'format'))}
      />
      <ToolButton
        label="Cursor"
        title="Cursor highlight, click effect and pointer in the recording"
        icon={<MousePointer2 size={vertical ? 20 : 22} />}
        pressed={panel === 'cursor'}
        onClick={() => setPanel((current) => (current === 'cursor' ? 'tool' : 'cursor'))}
      />
      <ToolButton
        label={mic.muted ? 'Muted' : 'Mic'}
        title="Microphone: mute, level and AI noise removal"
        icon={
          <span className="tb-mic-icon">
            {mic.muted ? <MicOff size={vertical ? 20 : 22} /> : <Mic size={vertical ? 20 : 22} />}
            <span
              className="tb-mic-icon__level"
              style={{ width: `${Math.round(mic.level * 100)}%` }}
            />
          </span>
        }
        pressed={panel === 'mic'}
        onClick={() => setPanel((current) => (current === 'mic' ? 'tool' : 'mic'))}
      />
      <span className="tb-divider" aria-hidden="true" />
      <ToolButton
        label="Undo"
        title="Undo (Ctrl+Z)"
        icon={<Undo2 size={vertical ? 20 : 22} />}
        disabled={!history.canUndo}
        onClick={() => send({ type: 'undo' })}
      />
      <ToolButton
        label="Redo"
        title="Redo (Ctrl+Shift+Z)"
        icon={<Redo2 size={vertical ? 20 : 22} />}
        disabled={!history.canRedo}
        onClick={() => send({ type: 'redo' })}
      />
      <ToolButton
        label="Clear"
        title="Clear all annotations (can be undone)"
        icon={<Trash2 size={vertical ? 20 : 22} />}
        disabled={!history.hasAnnotations}
        onClick={() => send({ type: 'clear' })}
      />
      <ToolButton
        label={saveLabel}
        title={`Save a screenshot of the screen with your annotations (${showShortcut(shortcuts.screenshot)})`}
        icon={
          saveState === 'saved' ? (
            <Check size={vertical ? 20 : 22} />
          ) : (
            <Save size={vertical ? 20 : 22} />
          )
        }
        disabled={saveState === 'saving'}
        pressed={saveState === 'saved'}
        onClick={saveScreenshot}
      />
    </>
  )

  const closeButton = (
    <button
      type="button"
      className="tb-close"
      aria-label="Stop recording and close annotation tools"
      title="Stop recording"
      disabled={stopping}
      onClick={requestStop}
    >
      <X size={20} strokeWidth={3} />
    </button>
  )

  const dockButtons = (
    <div className="tb-docks" role="group" aria-label="Panel position">
      {DOCKS.map(({ dock: item, label, Icon }) => (
        <button
          key={item}
          type="button"
          className="tb-dock"
          aria-pressed={dock === item}
          aria-label={label}
          title={label}
          onClick={() => changeDock(item)}
        >
          <Icon size={14} />
        </button>
      ))}
    </div>
  )

  const activateRound = (key: RoundSegment): void => {
    switch (key) {
      case 'format':
        setRoundOpen(true)
        setPanel((current) => (current === 'format' ? 'tool' : 'format'))
        break
      case 'undo':
      case 'redo':
      case 'clear':
        send({ type: key })
        break
      case 'save':
        saveScreenshot()
        break
      case 'stop':
        requestStop()
        break
      default:
        chooseTool(key)
    }
  }

  if (round) {
    const toolSegment = (item: OverlayTool, label: string, Icon: LucideIcon): RoundSegmentItem => ({
      label,
      icon: ringIcon(Icon),
      pressed: tool === item && panel === 'tool'
    })
    const segments: Record<RoundSegment, RoundSegmentItem> = {
      mouse: toolSegment('mouse', 'Mouse', MousePointer2),
      select: toolSegment('select', 'Select', SquareDashedMousePointer),
      text: toolSegment('text', 'Text', Type),
      draw: toolSegment('draw', 'Draw', Pencil),
      stamp: toolSegment('stamp', 'Stamp', Stamp),
      spotlight: toolSegment('spotlight', 'Spotlight', Flashlight),
      eraser: toolSegment('eraser', 'Eraser', Eraser),
      format: {
        label: 'Format',
        title: 'Color, stroke width and text size',
        icon: (x, y) => (
          <circle
            cx={x}
            cy={y}
            r={9}
            fill={color}
            style={{ stroke: 'var(--tb-swatch-edge)' }}
            strokeWidth={2}
          />
        ),
        pressed: panel === 'format'
      },
      undo: {
        label: 'Undo',
        title: 'Undo (Ctrl+Z)',
        icon: ringIcon(Undo2),
        disabled: !history.canUndo
      },
      redo: {
        label: 'Redo',
        title: 'Redo (Ctrl+Shift+Z)',
        icon: ringIcon(Redo2),
        disabled: !history.canRedo
      },
      clear: {
        label: 'Clear',
        title: 'Clear all annotations (can be undone)',
        icon: ringIcon(Trash2),
        disabled: !history.hasAnnotations
      },
      save: {
        label: saveLabel,
        title: `Save a screenshot of the screen with your annotations (${showShortcut(shortcuts.screenshot)})`,
        icon: ringIcon(saveState === 'saved' ? Check : Save),
        disabled: saveState === 'saving',
        pressed: saveState === 'saved'
      },
      stop: {
        label: stopping ? 'Stopping' : 'Stop',
        title: `Stop recording (${showShortcut(shortcuts.startStop)})`,
        icon: ringIcon(X),
        disabled: stopping,
        danger: true
      }
    }
    return (
      <div
        className={`tb-root tb-root--round${roundSide === 'left' ? ' tb-root--round-left' : ''}${
          roundCollapse.phase === 'collapsed' || roundCollapse.phase === 'expanding'
            ? ' tb-root--dot'
            : ''
        }`}
        style={{ gap: ROUND_POPOVER_GAP }}
      >
        <RoundMenu
          segments={segments}
          onActivate={activateRound}
          optionsOpen={roundOpen}
          onToggleOptions={() => setRoundOpen((current) => !current)}
          phase={roundCollapse.phase}
          progress={roundCollapse.progress}
          onToggleCollapse={() => {
            // The popover closes with the menu.
            if (roundCollapse.phase === 'expanded') setRoundOpen(false)
            roundCollapse.toggle()
          }}
        />
        {expanded && roundCollapse.phase === 'expanded' && (
          <div className="tb-round-pop" style={{ width: ROUND_POPOVER_WIDTH, height: ROUND_SIZE }}>
            {dockButtons}
            <div className="tb-options tb-options--side">{options}</div>
          </div>
        )}
      </div>
    )
  }

  if (vertical) {
    return (
      <div className="tb-root tb-root--vertical">
        <div className="tb-col" role="toolbar" aria-label="Annotation tools">
          <div className="tb-drag tb-drag--bar" title="Drag to move the panel" aria-hidden="true">
            <GripVertical size={16} style={{ transform: 'rotate(90deg)' }} />
          </div>
          {dockButtons}
          <div className="tb-col__tools">{toolButtons}</div>
          {closeButton}
        </div>
        {expanded && (
          <div className="tb-side">
            <div className="tb-options tb-options--side">{options}</div>
            <button
              type="button"
              className="tb-stop"
              title={`Stop recording (${showShortcut(shortcuts.startStop)})`}
              disabled={stopping}
              onClick={requestStop}
            >
              <Square size={14} fill="currentColor" aria-hidden="true" />
              {stopping ? 'Stopping…' : 'Stop recording'}
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="tb-root">
      <div className="tb-row tb-row--main" role="toolbar" aria-label="Annotation tools">
        <div className="tb-drag" title="Drag to move the panel" aria-hidden="true">
          <GripVertical size={18} />
        </div>
        {toolButtons}
        {closeButton}
      </div>

      <div className="tb-row tb-row--options">
        {dockButtons}
        <div className="tb-options">{options}</div>
        <button
          type="button"
          className="tb-stop"
          title={`Stop recording (${showShortcut(shortcuts.startStop)})`}
          disabled={stopping}
          onClick={requestStop}
        >
          <Square size={14} fill="currentColor" aria-hidden="true" />
          {stopping ? 'Stopping…' : 'Stop recording'}
        </button>
      </div>
      {expanded && penRow && <div className="tb-row tb-row--pen">{penControls}</div>}
    </div>
  )
})

export default ToolbarApp
