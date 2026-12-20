import { camera, type Camera } from './camera.ts'
import type { Entry } from './directory.ts'

// Fit the selected parcel in the uncovered area next to the directory.
export function guideView(w: number, h: number, entry: Entry, surface?: HTMLCanvasElement) {
  const portrait = w < 620
  const width = portrait ? w : w - Math.min(390, w * 0.44)
  const height = portrait ? h * 0.48 : h
  const size = Math.min(580, Math.max(entry.width, entry.height))
  const scale = Math.min(2.5, width / Math.max(330, size * 1.6), height / Math.max(310, size * 1.6))
  return camera(
    {
      x: entry.point.x + (w - width) / (2 * scale),
      y: entry.point.y + (h - height) / (2 * scale),
    },
    w,
    h,
    scale,
    surface,
  )
}

export function markParcel(c: CanvasRenderingContext2D, entry: Entry, view:Camera) {
  const { width, height } = c.canvas
  const { x, y } = view.project(entry.point)
  c.save()
  c.translate(x + width / 2, y + height / 2)
  c.rotate(entry.angle)
  c.strokeStyle = '#ffec94'
  c.lineWidth = 3
  c.shadowColor = '#142625'
  c.shadowBlur = 3
  for (const u of [-1, 1])
    for (const v of [-1, 1]) {
      const a = u * ((entry.width * view.scale) / 2 + 5),
        b = v * ((entry.height * view.scale) / 2 + 5)
      c.beginPath()
      c.moveTo(a - u * 13, b)
      c.lineTo(a, b)
      c.lineTo(a, b - v * 13)
      c.stroke()
    }
  c.restore()
}
