import { composition, exposureTime, cameraSubjects as subjects, type Exposure } from './aerial.ts'
import { cameraTarget, latestPrint, orderClock, type OrderBook } from './extraWork.ts'
import { criticalLitres, reserveLitres } from './engine.ts'
import type { Flight } from './flight.ts'
import type { View } from './view.ts'

const gold = '#ffd176', mint = '#72ffd1', white = '#fff9e7'
const film = (v: View) => {
  const h = .65 * Math.min(v.h, v.w * .84)
  const w = h * 1.5
  const x = v.w / 2, y = v.h * .48
  return { x, y, w, h, left: x - w / 2, top: y - h / 2 }
}

// Read back the art layer exactly once, before painting the instrument
// canvas. The browser may clear its WebGL drawing buffer after this frame.
export function printPhoto(canvas: HTMLCanvasElement, view: View, exposure: Pick<Exposure, 'image'>) {
  if (exposure.image) return
  const { left, top, w, h } = film(view)
  const sx = canvas.width / view.w, sy = canvas.height / view.h
  const print = document.createElement('canvas')
  print.width = 288
  print.height = 192
  const c = print.getContext('2d')
  if (!c) return
  c.imageSmoothingEnabled = canvas.width * (w / view.w) > print.width
  c.drawImage(canvas, left * sx, top * sy, w * sx, h * sy, 0, 0, print.width, print.height)
  // Even three prints and the season's favourite fit a small save slot.
  exposure.image = print.toDataURL('image/jpeg', .81)
}

export function viewfinder(c: CanvasRenderingContext2D, v: View, f: Flight, book: OrderBook, pad: boolean) {
  const { camera, prints } = book
  const clicked = camera.shutter !== undefined
  const id = clicked ? camera.at! : cameraTarget(book)
  const target = subjects[id]
  const frame = composition(f, id, camera)
  const { left, top, w, h, x, y } = film(v)
  const right = left + w, bottom = top + h
  const ready = !frame.advice || clicked
  const ink = ready ? mint : gold
  const scale = Math.min(1, v.w / 680, v.h / 440)
  const point = v.project(target.x, target.y, target.z)
  c.save()
  c.clearRect(0, 0, v.w, v.h)
  c.fillStyle = '#031919aa'
  c.beginPath()
  c.rect(0, 0, v.w, v.h)
  c.rect(left, top, w, h)
  c.fill('evenodd')
  c.shadowBlur = 3
  c.shadowColor = '#081518'
  function line(x0: number, y0: number, x1: number, y1: number, color: string, width = 1) {
    c.lineWidth = width
    c.strokeStyle = color
    c.beginPath()
    c.moveTo(x0, y0)
    c.lineTo(x1, y1)
    c.stroke()
  }
  function corners(x: number, y: number, dx: number, dy: number, len: number, color: string) {
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const u = x + s * dx, v = y + t * dy
      line(u, v, u - len * s, v, color, 2.5)
      line(u, v, u, v - len * t, color, 2.5)
    }
  }
  function text(value: string, x: number, y: number, color = white, align: CanvasTextAlign = 'left', size = 14, maxWidth = w) {
    c.font = '700 ' + Math.max(11, size * scale) + 'px "Archivo",system-ui,sans-serif'
    c.textBaseline = 'middle'
    c.fillStyle = color
    c.textAlign = align
    c.fillText(value, x, y, maxWidth)
  }
  c.strokeStyle = '#fff4cfab'
  c.strokeRect(left, top, w, h)
  for (const a of [1 / 3, 2 / 3]) {
    line(left + a * w, top, left + a * w, bottom, '#ffffff50')
    line(left, top + a * h, right, top + a * h, '#ffffff50')
  }
  corners(x, y, w / 2, h / 2, 24 * scale, white)
  corners(x, y, w * .243, h * .249, 16 * scale, ink)
  line(x - 6, y, x + 6, y, white, 1.5)
  line(x, y - 6, x, y + 6, white, 1.5)
  // Point towards the assigned subject even if it is outside the film.
  const dx = point.x - x, dy = point.y - y
  const span = Math.max(1, Math.abs(dx) / (w / 2 - 16), Math.abs(dy) / (h / 2 - 16))
  if (!clicked) {
    c.save()
    c.translate(x + dx / span, y + dy / span)
    c.rotate(Math.atan2(dy, dx))
    c.fillStyle = ink
    c.strokeStyle = ink
    c.lineWidth = 2
    c.beginPath()
    if (span > 1) {
      c.moveTo(9, 0)
      c.lineTo(-8, -8)
      c.lineTo(-4, 0)
      c.lineTo(-8, 8)
      c.closePath()
      c.fill()
    } else {
      c.arc(0, 0, Math.max(11, 18 * scale), 0, Math.PI * 2)
      c.stroke()
    }
    c.restore()
  }
  const focus = clicked ? 1 : Math.min(1, camera.steady / exposureTime)
  const row = 22 * scale
  const number = prints.length + (clicked ? 0 : 1)
  const shot = id === 'approach' ? 'PIKE' : book.practice ? 'PRACTICE' : number === 3 ? 'BONUS' : '0' + number + ' / 02'
  const speed = Math.hypot(f.vx, f.vy)
  const topLine = v.h < 390 ? top + 17 : top - Math.max(13, row)
  if (book.alert) {
    text(book.alert.message, x, topLine, gold, 'center', 17, w - 12)
  } else {
    text(shot + '    ' + target.name, left + 6, topLine, white, 'left', 17, w * .61)
    const time = book.practice || w < 447 ? '' : '    ' + orderClock(book)
    const range = (w > 540 ? 'Range ' : '') + Math.round(frame.distance) + ' m'
    text(range + '   ' + Math.round(speed) + ' m/s' + time, right - 6, topLine, ink, 'right', 15, w * .36)
  }
  line(left, bottom + 7, right, bottom + 7, '#061d20da', 5)
  if (focus) line(left, bottom + 7, left + w * focus, bottom + 7, ink, 5)
  const score = camera.steady ? Math.round(camera.quality / camera.steady) : frame.score
  const prompt = clicked ? 'Captured  ·  ' + latestPrint(book)!.score + ' / 100' :
    frame.advice || 'Hold steady  ·  ' + score + ' / 100'
  const base = bottom + Math.max(22, row * 1.55)
  text(prompt, x, base, ink, 'center', 19, w * .62)
  text(Math.round(frame.height) + ' m', left, base, white, 'left', 15, w * .18)
  text((pad ? 'A / ×' : 'Space') + '  Exit', right, base, white, 'right', 14, w * .18)
  const fuel = f.engine.fuel
  const warning = fuel <= criticalLitres ? 'Fuel critical · ' : fuel <= reserveLitres ? 'Low fuel · ' : ''
  const control = f.autoHover ? (pad ? 'Left stick' : 'Arrows') + '  Aim' : (pad ? 'LB / L1' : 'H') + '  Hover'
  text('Target ' + target.height + ' m   ·   ' + warning + Math.ceil(fuel) + ' L   ·   ' + control,
    x, Math.min(v.h - 11, base + Math.max(17, row)), warning ? gold : white, 'center', 14)
  if (clicked && camera.shutter !== undefined) {
    c.globalAlpha = .72 * Math.max(0, 1 - (f.time - camera.shutter) / .18)
    c.fillStyle = '#ffffe6'
    c.fillRect(left, top, w, h)
  }
  c.restore()
}
