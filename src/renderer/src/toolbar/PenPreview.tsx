import { memo, useEffect, useRef } from 'react'
import type { OverlayShape } from '../../../shared/ipc-schemas'
import { drawAnnotation } from '../overlay/drawing'
import type { PenType } from '../overlay/penStyles'

const PREVIEW_WIDTH = 96
const PREVIEW_HEIGHT = 40

/** A sample stroke drawn with the same code as the canvas, so it shows the real pen. */
function samplePoints(): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    points.push({
      x: 12 + t * (PREVIEW_WIDTH - 24),
      y: PREVIEW_HEIGHT / 2 + Math.sin(t * Math.PI * 2) * (PREVIEW_HEIGHT / 2 - 12)
    })
  }
  return points
}

const SAMPLE = samplePoints()

export const PenPreview = memo(function PenPreview(props: {
  color: string
  width: number
  shape: OverlayShape
  penType: PenType
}): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { color, width, shape, penType } = props

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const ratio = Math.max(1, window.devicePixelRatio || 1)
    canvas.width = Math.round(PREVIEW_WIDTH * ratio)
    canvas.height = Math.round(PREVIEW_HEIGHT * ratio)
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.clearRect(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT)
    // Other shapes keep the plain pen look, so they preview as the ballpoint.
    const freehand = shape === 'pen'
    drawAnnotation(context, {
      tool: 'pen',
      color,
      width,
      points: SAMPLE,
      penType: freehand ? penType : 'ballpoint'
    })
  }, [color, width, shape, penType])

  return (
    <canvas
      ref={canvasRef}
      className="tb-pen-preview"
      style={{ width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT }}
      role="img"
      aria-label={`Pen preview: ${shape === 'pen' ? penType : shape}, ${width}px, ${color}`}
      title="Pen preview"
    />
  )
})
