import { instrumentScale } from './instrumentScale.ts'

// One place for the way to the next stop: the bottom right, on foot, at the
// wheel and in the air. It never moves with the camera.
export function finderPlace(w: number, h: number, flying: boolean) {
  const size = instrumentScale(w, h)
  const roomy = w >= 985 && h >= 520
  const half = roomy ? 32 : 22
  // In a smaller window the flight instruments reach the corner, so sit
  // above them and the prompt.
  const above = flying ? w / 2 - 271 * size < 213 : w < 540
  return { x: w - 107, y: above ? h - Math.max(60, 90 * size) - 58 - half : h - (roomy ? 54 : 36), half }
}

export type Finding = {
  name: string
  range?: string
  angle: number
  color: string
  slot?: 'A' | 'B'
  switchKey?: string
}

export function wayFinder(c: CanvasRenderingContext2D, w: number, h: number, flying: boolean, to: Finding) {
  const { x, y, half } = finderPlace(w, h, flying)
  const short = half < 32
  c.save()
  c.translate(x, y)
  c.fillStyle = '#0c201fee'
  c.beginPath()
  c.roundRect(-98, -half, 196, 2 * half, 6)
  c.fill()
  c.strokeStyle = '#ffffff38'
  c.lineWidth = 1
  c.stroke()
  c.textAlign = 'center'
  const centre = to.slot ? 31 : 18
  if (to.slot) {
    c.fillStyle = to.color
    c.beginPath()
    c.roundRect(-54, -11, 22, 22, 5)
    c.fill()
    c.fillStyle = '#102321'
    c.font = '800 14px system-ui, sans-serif'
    c.fillText(to.slot, -43, 5)
  }
  c.font = '600 13px system-ui, sans-serif'
  c.fillStyle = '#fff7df'
  c.fillText(to.name, centre, to.range ? short ? -3 : -6 : 5, to.slot ? 118 : 144)
  if (to.range) {
    c.font = '600 11px system-ui, sans-serif'
    c.fillStyle = '#a9bdb5'
    const detail = to.switchKey ? to.range + '  ·  ' + to.switchKey + ' switch' : to.range
    c.fillText(detail, centre, short ? 13 : 15, 118)
  }
  c.translate(-73, 0)
  c.rotate(to.angle)
  c.beginPath()
  c.moveTo(-5, -10)
  c.lineTo(5, 0)
  c.lineTo(-5, 10)
  c.lineCap = c.lineJoin = 'round'
  c.strokeStyle = '#10201dc9'
  c.lineWidth = 6.5
  c.stroke()
  c.strokeStyle = to.color
  c.lineWidth = 4
  c.stroke()
  c.restore()
}
