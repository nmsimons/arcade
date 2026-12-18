import type { Vector2 } from '../types'
import { destination, directions } from './directions.ts'
import { distance } from '../navigation.ts'
import { missionTime } from '../mission.ts'
import { gold, mint, paper, red, sky, symbol, panel, playerMarker } from './map.ts'
import { districtAt, labels, level, site, spans } from './region.ts'
import { busArmor, convoyPath, order, streakSeconds, type Operation } from './operation.ts'
import type { Camera } from './camera'

type Context = CanvasRenderingContext2D
type Box = { x: number; y: number; w: number; h: number }
const mono = 'Menlo, Consolas, monospace'
const sans = 'Archivo, Arial, sans-serif'
const meters = (d: number) => Math.round(d / 10) + ' m'
const muted = '#b5c9be'

// Place the label on the bearing, sliding it along the edge to avoid the
// instruments or another marker. Its arrow always points at the real target.
export function placeLabel(w: number, h: number, width: number, dx: number, dy: number, occupied: Box[]) {
  const xLimit = Math.max(1, (w - width) / 2 - 9),
    yLimit = Math.max(1, h / 2 - 58)
  const scale = Math.max(1, Math.abs(dx) / xLimit, Math.abs(dy) / yLimit)
  const left = w / 2 + dx / scale - width / 2,
    top = h / 2 + dy / scale - 14
  const alongX = Math.abs(dx) / xLimit < Math.abs(dy) / yLimit

  for (let step = 0; step <= Math.max(h, w); step += 16) {
    for (const shift of step ? [step, -step] : [0]) {
      for (const horizontal of [alongX, !alongX]) {
        const x = left + (horizontal ? shift : 0),
          y = top + (horizontal ? 0 : shift)
        if (x < 6 || x + width > w - 6 || y < 6 || y + 28 > h - 37) continue
        const box = { x, y, w: width, h: 28 }
        if (!occupied.some((b) => x + width + 5 > b.x && x < b.x + b.w + 5 && y + 33 > b.y && y < b.y + b.h + 5))
          return box
      }
    }
  }
  return { x: left, y: top, w: width, h: 28 }
}

function text(
  c: Context,
  value: string,
  x: number,
  y: number,
  color: string,
  font: string,
  width: number,
  align: CanvasTextAlign = 'left',
) {
  c.fillStyle = color
  c.font = 'bold ' + font
  c.textAlign = align
  c.fillText(value, x, y, width)
}
function bar(c: Context, x: number, y: number, width: number, value: number, max: number, color: string) {
  const step = width / max
  for (let i = 0; i < max; i++) {
    c.fillStyle = i < value ? color : '#425651'
    c.fillRect(x + i * step, y, step - 1.5, 6)
  }
}

function locator(c: Context, s: Operation, aim: Vector2, box: Box) {
  const { x, y, w, h } = box
  panel(c, x, y, w, h)
  c.save()
  c.translate(x + 8, y + 8)
  const scale = (w - 16) / level.width
  c.scale(scale, scale)
  const { north, south } = level.river
  c.fillStyle = '#275267'
  c.fillRect(0, north, level.width, south - north)
  c.fillStyle = '#83958b'
  for (const [x] of spans) c.fillRect(x - 48, north, 96, south - north)
  c.strokeStyle = '#586d63'
  c.lineWidth = 1 / scale
  c.beginPath()
  for (const [x, y, u, v] of s.region.lines) {
    c.moveTo(x, y)
    c.lineTo(u, v)
  }
  c.stroke()
  c.beginPath()
  for (const node of directions(s)) c.lineTo(node.x, node.y)
  c.lineWidth = 2.6 / scale
  c.strokeStyle = gold
  c.stroke()
  if (s.progress.route) {
    c.strokeStyle = sky
    c.setLineDash([3 / scale, 3 / scale])
    c.beginPath()
    for (const p of convoyPath(s.progress.route)) c.lineTo(p.x, p.y)
    c.stroke()
  }
  c.restore()
  const pos = (p: Vector2) => ({ x: x + 8 + p.x * scale, y: y + 8 + p.y * scale })
  const goal = pos(aim),
    jeep = pos(s.jeep.pos)
  symbol(c, goal.x, goal.y, 'goal', gold, 7)
  for (const bus of s.traffic.buses) {
    const a = pos(bus.pos)
    c.fillStyle = s.busAlert[bus.index] > 0 ? red : sky
    c.fillRect(a.x - 3, a.y - 3, 6, 6)
  }
  playerMarker(c, jeep.x, jeep.y, s.jeep.angle, 8)
  text(c, 'N', x + 9, y + 15, paper, '10px ' + mono, 12)
}

export function drawNavigation(c: Context, s: Operation, view: Camera, mapKey: string, pin: Vector2 | null) {
  const { width: w, height: h } = c.canvas
  const { target, title, detail } = order(s)
  const { progress: p, jeep: j } = s
  const aim = destination(target)
  const compact = w < 780 || h < 530
  const narrow = w < 520
  const a = compact ? 8 : 16,
    rightWidth = narrow ? 106 : compact ? 156 : 210
  const rx = w - rightWidth - a
  const width = Math.min(440, rx - 2 * a),
    height = compact ? 55 : 83
  const rightHeight = (compact ? 43 : 63) + (p.stage === 'brief' ? 0 : 46)
  const occupied: Box[] = [
    { x: w / 2 - 28, y: h / 2 - 27, w: 56, h: 54 },
    { x: a, y: a, w: width, h: height },
    { x: rx, y: a, w: rightWidth, h: rightHeight + (s.streak.count ? 26 : 0) },
  ]
  c.save()
  c.textBaseline = 'alphabetic'
  panel(c, a, a, width, height)
  symbol(c, a + 19, a + 17, 'goal', gold, 8)
  text(
    c,
    labels[target].toUpperCase() + '   ' + meters(distance(j.pos, aim)),
    a + 34,
    a + 21,
    gold,
    '12px ' + mono,
    width - 45,
  )
  text(c, title, a + 13, a + (compact ? 43 : 45), paper, (compact ? '15' : '19') + 'px ' + sans, width - 25)
  if (!compact) text(c, detail, a + 13, a + 66, muted, '13px ' + sans, width - 26)
  panel(c, rx, a, rightWidth, rightHeight)
  text(c, 'ARMOR ' + j.health + '/' + p.armor, rx + 10, a + 17, j.health <= 2 ? red : mint, '12px ' + mono, 80)
  if (!narrow) text(c, 'GUN ' + (p.weapon + 1), w - a - 10, a + 17, paper, '11px ' + mono, 55, 'right')
  if (!compact) {
    bar(c, rx + 10, a + 25, rightWidth - 18, j.health, p.armor, mint)
    text(
      c,
      missionTime(p.elapsed) + '  ' + String(p.points).padStart(6, '0'),
      rx + 10,
      a + 51,
      muted,
      '11px ' + mono,
      110,
    )
  }
  text(
    c,
    mapKey + ' MAP',
    w - a - 10,
    a + (compact ? 34 : 51),
    paper,
    '11px ' + mono,
    compact ? rightWidth - 16 : 92,
    'right',
  )
  if (p.stage !== 'brief') {
    const top = a + rightHeight - 46
    c.fillStyle = '#ffffff27'
    c.fillRect(rx + 9, top, rightWidth - 18, 1)
    p.busHealth.forEach((hp, i) => {
      const bus = s.traffic.buses.find((b) => b.index === i)
      const y = top + 17 + i * 19,
        color = hp <= 3 || s.busAlert[i] > 0 ? red : sky
      text(c, 'BUS ' + (i + 1), rx + 10, y, color, '11px ' + mono, 38)
      if (!bus) text(c, 'LOST', rx + 55, y, red, '11px ' + mono, 38)
      else {
        bar(c, rx + 52, y - 7, rightWidth - (narrow ? 59 : 108), hp, busArmor, color)
        if (!narrow)
          text(
            c,
            bus.pos.x >= level.width - 480 ? 'SAFE' : meters(distance(j.pos, bus.pos)),
            w - a - 9,
            y,
            color,
            '11px ' + mono,
            47,
            'right',
          )
      }
    })
  }
  if (s.streak.count) {
    const y = a + rightHeight + 2
    panel(c, rx, y, rightWidth, 23)
    text(
      c,
      (compact ? '' : 'STREAK ') + '×' + Math.min(4, s.streak.count) + '  +' + s.streak.award,
      rx + rightWidth / 2,
      y + 16,
      gold,
      '12px ' + mono,
      rightWidth - 12,
      'center',
    )
    c.fillStyle = gold
    c.fillRect(rx, y + 21, (rightWidth * (s.streak.until - p.elapsed)) / streakSeconds, 2)
  }
  if (!compact) {
    const width = w < 1024 ? 144 : 188,
      height = 16 + ((width - 16) * level.height) / level.width
    const box = { x: a, y: h - a - height - 22, w: width, h: height }
    locator(c, s, aim, box)
    panel(c, a, h - a - 21, width, 21)
    text(
      c,
      String(districtAt(j.pos)).toUpperCase(),
      a + width / 2,
      h - a - 7,
      mint,
      '11px ' + mono,
      width - 12,
      'center',
    )
    occupied.push({ ...box, h: height + 22 })
  }

  function mark(pos: Vector2, label: string, kind: 'goal' | 'bus' | 'pin', color: string, lift: number) {
    const d = view.project(pos)
    const font = (narrow ? 10 : 12) + 'px ' + mono
    c.font = 'bold ' + font
    const width = Math.min(w - 20, c.measureText(label).width + 42)
    const onField = Math.abs(d.x) < w / 2 - 18 && d.y > -h / 2 + height + a + 20 && d.y < h / 2 - 55
    const raise = onField ? Math.min(lift, h / 2 + d.y - height - a - 20) : 0
    const box = placeLabel(w, h, width, d.x, d.y - raise, occupied)
    occupied.push(box)
    const { x, y } = box
    const cx = x + width / 2,
      cy = y + 14
    if (onField) {
      c.beginPath()
      c.moveTo(cx, cy)
      const endX = w / 2 + d.x,
        endY = h / 2 + d.y
      const to = Math.atan2(cy - endY, cx - endX)
      const radius = Math.min(Math.hypot(cx - endX, cy - endY), lift * 0.55)
      c.lineTo(endX + Math.cos(to) * radius, endY + Math.sin(to) * radius)
      c.strokeStyle = color
      c.lineWidth = 1.5
      c.stroke()
    }
    panel(c, x, y, width, 28, color)
    if (onField) symbol(c, x + 15, cy, kind, color, 8)
    else {
      c.save()
      c.translate(x + 15, cy)
      c.rotate(Math.atan2(d.y, d.x))
      c.fillStyle = color
      c.beginPath()
      c.moveTo(8, 0)
      c.lineTo(-6, -7)
      c.lineTo(-3, 0)
      c.lineTo(-6, 7)
      c.fill()
      c.restore()
    }
    text(c, label, x + 29, y + 18, color, font, width - 35)
  }

  const buses = s.traffic.buses
  // Leave the body of each coach visible when they are side by side.
  for (const b of buses) {
    const d = view.project(b.pos)
    const r = Math.max(14, 27 * view.scale)
    occupied.push({ x: w / 2 + d.x - r, y: h / 2 + d.y - r, w: 2 * r, h: 2 * r })
  }
  const far = buses.filter((bus) => {
    const d = view.project(bus.pos)
    return Math.abs(d.x) > w / 2 - 30 || Math.abs(d.y) > h / 2 - 60
  })
  const grouped = far.length === 2 && distance(far[0].pos, far[1].pos) < 250
  for (const b of buses) {
    if (grouped && b === far[1]) continue
    const danger = grouped ? s.busAlert.some((t) => t > 0) : s.busAlert[b.index] > 0
    const label = grouped ? 'BUSES' : 'BUS ' + (b.index + 1)
    const d = distance(b.pos, j.pos)
    mark(
      b.pos,
      label + (danger ? ' !' : '') + (far.includes(b) ? '  ' + meters(d) : ''),
      'bus',
      danger ? red : sky,
      31 * view.scale + 20,
    )
  }
  if (distance(j.pos, aim) > 70) mark(aim, labels[target], 'goal', gold, 60 * view.scale + 15)
  if (target === 'checkpoint' && j.pos.y < level.river.north && !compact)
    mark(site('west'), 'West Locks', 'pin', mint, 52)
  if (pin) mark(pin, 'PIN  ' + meters(distance(j.pos, pin)), 'pin', paper, 26)
  c.restore()
}
