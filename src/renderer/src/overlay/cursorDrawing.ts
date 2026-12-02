import {
  haloRingAlpha,
  haloStops,
  parseColor,
  rippleRings,
  type ActiveRipple,
  type CursorEffectSettings,
  type Position
} from './cursorEffect'

export interface CursorLayerFrame {
  settings: CursorEffectSettings
  position: Position | undefined
  ripples: ActiveRipple[]
}

function drawPointerArrow(context: CanvasRenderingContext2D, x: number, y: number): void {
  context.save()
  context.translate(x, y)
  context.beginPath()
  context.moveTo(0, 0)
  context.lineTo(0, 17)
  context.lineTo(4.5, 13)
  context.lineTo(7.5, 20)
  context.lineTo(10, 19)
  context.lineTo(7, 12)
  context.lineTo(13, 12)
  context.closePath()
  context.fillStyle = '#ffffff'
  context.strokeStyle = 'rgba(20, 20, 24, 0.85)'
  context.lineWidth = 1
  context.lineJoin = 'round'
  context.fill()
  context.stroke()
  context.restore()
}

function drawHalo(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colorText: string
): void {
  const color = parseColor(colorText)
  const rgb = `${color.r}, ${color.g}, ${color.b}`
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
  for (const stop of haloStops(color.a)) {
    gradient.addColorStop(stop.offset, `rgba(${rgb}, ${stop.alpha.toFixed(4)})`)
  }
  context.beginPath()
  context.arc(x, y, radius, 0, Math.PI * 2)
  context.fillStyle = gradient
  context.fill()
  context.beginPath()
  context.arc(x, y, radius * 0.5, 0, Math.PI * 2)
  context.strokeStyle = `rgba(${rgb}, ${haloRingAlpha(color.a).toFixed(3)})`
  context.lineWidth = 1.25
  context.stroke()
}

/** Draws the halo, click ripples and optional pointer. Ripples are drawn even outside the display. */
export function drawCursorLayer(context: CanvasRenderingContext2D, frame: CursorLayerFrame): void {
  const { settings, position, ripples } = frame
  if (settings.highlight && position) {
    drawHalo(context, position.x, position.y, settings.radius, settings.highlightColor)
  }
  if (settings.ripple) {
    const color = parseColor(settings.highlightColor)
    for (const ripple of ripples) {
      for (const ring of rippleRings(ripple.progress, settings.radius)) {
        context.beginPath()
        context.arc(ripple.x, ripple.y, ring.radius, 0, Math.PI * 2)
        context.strokeStyle = `rgba(255, 255, 255, ${ring.alpha.toFixed(3)})`
        context.lineWidth = ring.lineWidth + 1.5
        context.stroke()
        context.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${Math.min(1, ring.alpha * 1.3).toFixed(3)})`
        context.lineWidth = ring.lineWidth
        context.stroke()
      }
    }
  }
  if (settings.drawPointer && position) drawPointerArrow(context, position.x, position.y)
}
