import { money } from './daybook.ts'
import { availableSeconds, orderClock, rackPay, straightStackBonus } from './extraWork.ts'
import type { Flight } from './flight.ts'
import { signalling } from './millStation.ts'
import { band, directions, landing, rackScore, rackX, rackY, stackStep, stacks, type Mill } from './lumber.ts'
import { millLayout, type View } from './view.ts'
import { riverside } from './district.ts'
import { sill } from './buildings/rooms.ts'

const white = '#fff9e6', gold = '#ffd16f', mint = '#77ffd1', night = '#092b29', dark = '#071f20ec'
const tape = (bay: number) => bay < 0 ? '#86e6ff' : '#ffab73'
const label = (bay: number) => bay < 0 ? 'Bay 1' : 'Bay 2'

export function signal(m: Mill, assisted = true) {
  const target = landing(m)
  switch (m.stage) {
    case 'empty':
    case 'loaded':
      if (target.ready) return m.stage === 'empty' ? 'Right over the hooks' : 'Set it down here'
      if (target.aligned) return 'Hold still. Let it settle.'
      if (m.signal) return m.signal
      return m.stage === 'empty' ? directions(m) + ' to the rollers' :
        directions(m) + ' to ' + target.label + (target.tier ? ' · Top row' : '')
    case 'hook': return 'Bring the hooks down'
    case 'rig':
    case 'clear': return 'Latches locked'
    case 'hoist': return 'All clear! Up she goes.'
    case 'lower': return 'Easy does it'
    case 'strap': return (m.lastPlacement ?? 0) >= 90 ? assisted ? 'Dead centre. I’ve got it.' : 'Dead centre' : 'Unlatched'
    case 'raise': return m.placed === m.pattern.length ? 'Last one’s on!' : 'Send the hooks back'
    case 'done': return 'Strapped and ready'
  }
}

// The hook is several metres above the floor. Project the actual
// hanging load onto its landing plane, including swing and stack height.
export function millInstruments(c: CanvasRenderingContext2D, v: View, f: Flight, m: Mill, pad: boolean) {
  const book = f.day?.shift?.orders
  const assisted = f.staff.some(a => signalling(a.trip))
  const { w, h, zoom } = v
  const { scale, row, lineHeight, y } = millLayout(w, h)
  const narrow = w < 580, mid = w / 2
  const mark = landing(m)
  const moving = m.stage === 'empty' || m.stage === 'loaded'
  const done = m.stage === 'done'
  const tint = done || moving && mark.ready ? mint : gold
  const mill = riverside.sawmill
  const project = (x: number, y: number, z: number) => v.project(mill.x + x, mill.y + y, mill.lot.z + z + sill)
  const height = m.stage === 'empty' ? mark.z + stackStep : mark.z
  const base = project(m.x + m.swingX, m.y + m.swingY, height)
  const fall = project(m.x + m.swingX, m.y + m.swingY, m.z + .2)
  c.clearRect(0, 0, w, h)
  c.save()
  c.lineJoin = 'round'
  const veil = c.createLinearGradient(0, 0, 0, h)
  veil.addColorStop(0, '#082321bb')
  veil.addColorStop(.26, '#08232100')
  veil.addColorStop(.74, '#08232100')
  veil.addColorStop(1, '#082321ef')
  c.fillStyle = veil
  c.fillRect(0, 0, w, h)
  function plate(x: number, y: number, width: number, height: number, color = dark) {
    c.fillStyle = color
    c.beginPath()
    c.roundRect(x - width / 2, y - height / 2, width, height, 6 * scale)
    c.fill()
  }
  function text(value: string, x: number, y: number, size = 15, color = white, limit = w) {
    c.font = '700 ' + Math.max(11, size * scale) + 'px "Archivo",system-ui,sans-serif'
    c.fillStyle = color
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(value, x, y, limit)
  }
  function line(x: number, y: number, endX: number, endY: number, width: number, color: string) {
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(endX, endY)
    c.stroke()
  }
  for (const bay of [-1, 1]) {
    const active = moving && m.stage === 'loaded' && bay === band(m)
    const point = project(rackX + 2.69, rackY * bay, .55)
    const badge = Math.min(65 * scale, zoom * 2.11)
    plate(point.x, point.y, badge, 25 * scale, active ? tape(bay) : dark)
    text(label(bay), point.x, point.y, 15, active ? night : tape(bay), badge - 5)
    if (active && !mark.ready) {
      const top = project(rackX, rackY * bay, .15 + stackStep * stacks(m, bay))
      const left = top.x - 1.9 * zoom, dy = .77 * zoom * v.sin
      c.strokeStyle = tape(bay)
      c.lineWidth = 3
      c.setLineDash([8 * scale, 5 * scale])
      c.strokeRect(left, top.y - dy, zoom * 3.8, dy * 2)
      c.setLineDash([])
    }
  }
  if (moving) {
    const { tolerance } = mark
    const point = project(mark.x, mark.y, height)
    const radius = Math.max(6, .25 * zoom)
    c.strokeStyle = mark.ready ? mint : white
    c.lineWidth = 2 * scale
    c.fillStyle = mark.ready ? '#5effb050' : '#193b3c44'
    c.beginPath()
    c.ellipse(point.x, point.y, tolerance.x * zoom, tolerance.y * zoom * v.sin, 0, 0, Math.PI * 2)
    c.fill()
    c.stroke()
    // A footprint for the entire bundle so the load never appears to
    // fit merely because the elevated sling crosses the rack on screen.
    if (m.stage === 'loaded') {
      const dx = zoom * 1.65, dy = zoom * .55 * v.sin
      c.fillStyle = mark.ready ? '#63ffb959' : '#12282d5a'
      c.fillRect(base.x - dx, base.y - dy, 2 * dx, 2 * dy)
      c.strokeStyle = tint
      c.lineWidth = Math.max(1.5, 2 * scale)
      c.strokeRect(base.x - dx, base.y - dy, 2 * dx, 2 * dy)
    }
    line(fall.x, fall.y, base.x, base.y, 3.2 * scale, night)
    c.setLineDash([4 * scale, 3 * scale])
    line(fall.x, fall.y, base.x, base.y, 1.9 * scale, white)
    c.setLineDash([])
    c.fillStyle = tint
    c.strokeStyle = night
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(base.x, base.y - radius)
    c.lineTo(base.x + radius, base.y)
    c.lineTo(base.x, base.y + radius)
    c.lineTo(base.x - radius, base.y)
    c.closePath()
    c.fill()
    c.stroke()
    if (mark.ready) {
      const action = (pad ? 'X / □' : 'E') + (m.stage === 'empty' ? '   Lift' : '   Stack')
      plate(base.x, base.y + radius + 22 * scale, 116 * scale, 30 * scale, mint)
      text(action, base.x, base.y + radius + 22 * scale, 17, night)
    } else if (!mark.aligned) {
      // One short pair of chevrons belongs to the actual landing point.
      // Keep the rack and Leon visible through the rest of the move.
      const dx = point.x - base.x, dy = point.y - base.y
      if (Math.hypot(dx, dy) > radius * 3.5 + 18) {
        c.save()
        c.translate(base.x, base.y)
        c.rotate(Math.atan2(dy, dx))
        for (let i = 0; i < 2; i++) {
          const x = radius + (10 + 8 * i + Math.sin(5 * m.elapsed) * 2) * scale
          for (const y of [-5, 5]) {
            line(x - 5 * scale, y * scale, x, 0, 4 * scale, night)
            line(x - 5 * scale, y * scale, x, 0, 2 * scale, gold)
          }
        }
        c.restore()
      }
    }
  }
  const practice = !book || book.practice
  const clock = practice ? Infinity : availableSeconds(book)
  const countdown = practice ? 'Practice' : orderClock(book)
  const length = Math.min(w - 24, 415 * scale)
  plate(mid, row, length, 40 * scale)
  text('COLE TIMBER', mid - length * .32, row, 14, white, length * .28)
  for (let i = 0; i < m.pattern.length; i++) {
    const x = mid + (i - 1) * length * .111
    const color = i < m.placed ? mint : tape(m.pattern[i])
    plate(x, row, length * .089, 26 * scale, i <= m.placed ? color : '#375452')
    text(i < m.placed ? '✓' : String(m.pattern[i] < 0 ? 1 : 2), x, row, 16, i <= m.placed ? night : color)
  }
  text(countdown, mid + length * .345, row, 16, clock <= 30 ? gold : white, length * .255)
  const panel = Math.min(w - 16, 567 * scale)
  plate(mid, y, panel, lineHeight * 2)
  const score = rackScore(m)
  const price = practice ? '' : '  +' + money(rackPay(score))
  text(assisted ? 'LEON' : 'CRANE', mid - panel * .403, y - lineHeight * .42, 15, gold)
  text(signal(m, assisted) + (done ? price : ''), mid + panel * .062, y - lineHeight * .42, 20, tint, panel * .77)
  const exit = (pad ? 'B / ○' : 'Q') + '  Leave controls'
  const controls = done ? 'Placement  ' + score + ' / 100' +
    (!practice && score >= 90 ? '   ·   Includes ' + money(straightStackBonus) + ' bonus' : '') :
    (m.stage === 'lower' || m.stage === 'strap' || m.stage === 'raise') && m.lastPlacement !== undefined ? 'That stack  ' + m.lastPlacement + ' / 100' :
    m.stage === 'loaded' && mark.aligned ? 'Alignment  ' + Math.round(mark.precision * 100) + ' / 100' :
    (pad ? 'Left stick' : 'WASD') + '  Move   ·   ' + (pad ? 'X / □' : 'E') + (narrow ? '  Lift / stack' : '  Lift or stack')
  text(book?.alert?.message ?? controls + '    ·    ' + exit, mid, y + lineHeight * .43,
    book?.alert ? 17 : 15, book?.alert ? gold : white, panel - 21)
  c.restore()
}
