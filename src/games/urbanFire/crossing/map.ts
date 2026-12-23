import { destination, directions } from './directions.ts'
import { bayPose, benefit } from './garages.ts'
import { busArmor, convoyPath, order } from './operation.ts'
import type { Operation } from './operation'
import { coast, labels, level, site, sites, spans } from './region.ts'
import type { Site } from './region'
import { clamp, distance } from '../navigation.ts'
import type { Vector2 } from '../types'

export const ink = '#101e20',
  sky = '#76dafa',
  paper = '#fff7de',
  gold = '#ffcc65',
  mint = '#9bf4d4',
  amber = '#ffac5a',
  red = '#ff9577'
type Context = CanvasRenderingContext2D

export function panel(c: Context, x: number, y: number, w: number, h: number, outline = '#68817c85') {
  c.beginPath()
  c.roundRect(x, y, w, h, 6)
  c.fillStyle = '#0b191df2'
  c.fill()
  c.lineWidth = 1
  c.strokeStyle = outline
  c.stroke()
}

export function playerMarker(c: Context, x: number, y: number, angle: number, r: number) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.beginPath()
  c.moveTo(r, 0)
  c.lineTo(-r * 0.8, -r * 0.72)
  c.lineTo(-r * 0.45, 0)
  c.lineTo(-r * 0.8, r * 0.72)
  c.closePath()
  c.lineWidth = 3
  c.strokeStyle = ink
  c.stroke()
  c.fillStyle = mint
  c.fill()
  c.restore()
}

export function symbol(c: Context, x: number, y: number, kind: 'goal' | 'bus' | 'pin', color: string, r: number) {
  c.save()
  c.translate(x, y)
  c.fillStyle = color
  if (kind === 'bus') {
    c.beginPath()
    c.roundRect(-r * 0.8, -r, r * 1.6, r * 1.82, 2)
    c.fill()
    c.fillRect(-r * 0.6, r * 0.7, r * 0.3, r * 0.32)
    c.fillRect(r * 0.3, r * 0.7, r * 0.3, r * 0.32)
    c.fillStyle = ink
    c.fillRect(-r * 0.58, -r * 0.68, r * 1.16, r * 0.72)
    for (const sign of [-1, 1]) c.fillRect(sign * r * 0.48 - 1, r * 0.32, 2, 2)
  } else {
    c.rotate(Math.PI / 4)
    c.fillRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44)
    c.fillStyle = ink
    c.fillRect(-r * 0.31, -r * 0.31, r * 0.62, r * 0.62)
  }
  c.restore()
}

export function tag(c: Context, x: number, y: number, text: string, color: string, size = 12) {
  c.font = 'bold ' + size + 'px ui-monospace,monospace'
  const w = c.measureText(text).width + 14
  x = clamp(x, w / 2 + 2, c.canvas.width - w / 2 - 2)
  panel(c, x - w / 2, y - size, w, size + 9)
  c.textAlign = 'center'
  c.fillStyle = color
  c.fillText(text, x, y + 2)
}

export function padVisible(s: Operation, id: Site) {
  if (id === 'quay' || id === 'garage') return false
  if (id === 'clinic') return s.progress.found.includes(id) || distance(site(id), s.jeep.pos) < 720
  if (id === 'controls')
    return s.progress.found.includes('west') || s.progress.route === 'east' || distance(site(id), s.jeep.pos) < 700
  return true
}
export function requiredGroup(s: Operation) {
  switch (s.progress.stage) {
    case 'cross':
      return order(s).target === 'checkpoint' ? 'bridge' : null
    case 'depot':
      return 'depot'
    case 'port':
      return 'port'
    case 'defend':
      return 'counter'
    default:
      return null
  }
}
export function mapFrame(w: number, h: number) {
  const scale = Math.max(0.001, Math.min((w - 32) / level.width, (h - 125) / level.height))
  return { scale, left: (w - level.width * scale) / 2, top: (h - level.height * scale) / 2 + 10 }
}

export function drawMap(
  c: Context,
  s: Operation,
  pin: Vector2 | null,
  controls: {
    cursor?: Vector2
    action: string
    button: string
    select?: string
  },
) {
  const { width: w, height: h } = c.canvas
  const { left, top, scale } = mapFrame(w, h)
  const { target, title, detail } = order(s)
  const { progress: p, jeep } = s
  const px = (x: number) => left + x * scale,
    py = (y: number) => top + y * scale
  c.save()
  c.fillStyle = ink
  c.fillRect(0, 0, w, h)
  c.translate(left, top)
  c.scale(scale, scale)
  c.fillStyle = '#293f37'
  c.fillRect(0, 0, level.width, level.height)
  c.fillStyle = '#52553f'
  for (const [x, y, width, height] of level.orchards) c.fillRect(x, y, width, height)
  c.fillStyle = '#354a49'
  c.fillRect(5330, 3560, coast - 5330, 2480)
  c.fillStyle = '#697061'
  for (const b of s.region.blocks) {
    c.fillStyle = b.kind === 'pine' ? '#304937' : '#52665d'
    if (!b.angle) c.fillRect(b.x, b.y, b.width, b.height)
    else {
      c.save()
      c.translate(b.x + b.width / 2, b.y + b.height / 2)
      c.rotate(b.angle)
      c.fillRect(-b.width / 2, -b.height / 2, b.width, b.height)
      c.restore()
    }
  }
  for (const { body } of s.traffic.models) {
    c.save()
    c.translate(body.pos.x, body.pos.y)
    c.rotate(body.angle)
    c.fillStyle = '#52665d'
    c.fillRect(-body.length / 2, -body.width / 2, body.length, body.width)
    c.restore()
  }
  for (const [i, r] of s.region.roads.entries()) {
    c.fillStyle = s.region.dirtLines.has(s.region.lines[i]) ? '#b98b57' : '#bdb69b'
    c.save()
    c.translate(r.x + r.width / 2, r.y + r.height / 2)
    c.rotate(r.angle ?? 0)
    c.fillRect(-r.width / 2, -r.height / 2, r.width, r.height)
    c.restore()
  }
  const { north, south, east } = level.river
  c.fillStyle = '#194863'
  c.fillRect(0, north, level.width, south - north)
  for (const [x, y, rx, ry] of level.ponds) {
    c.beginPath()
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    c.fill()
  }
  c.fillRect(coast, 0, level.width - coast, level.height)
  for (const [x, width] of spans) {
    c.fillStyle = x === east && p.route !== 'east' ? red : paper
    c.fillRect(x - width / 2, north, width, south - north)
  }
  c.fillStyle = '#c2bfb1'
  c.fillRect(9120, 5360, 180, 480)
  c.fillRect(8980, 5564, 150, 76)
  c.fillStyle = '#ffffff12'
  for (let x = 0; x < level.width; x += 600) c.fillRect(x, 0, 1 / scale, level.height)
  for (let y = 0; y < level.height; y += 600) c.fillRect(0, y, level.width, 1 / scale)
  function path(nodes: Vector2[], color: string) {
    c.beginPath()
    for (const node of nodes) c.lineTo(node.x, node.y)
    c.strokeStyle = color
    c.lineWidth = 2.5 / scale
    c.stroke()
  }
  path(s.trail, '#9bf4d4aa')
  path(directions(s), gold)
  if (p.route) {
    c.setLineDash([8 / scale, 5 / scale])
    path(convoyPath(p.route), sky)
    c.setLineDash([])
  }
  c.restore()
  const small = scale < 0.065
  for (const bay of s.region.garages) {
    const pad = bayPose(s, bay)
    const upgrade = benefit(s, bay)
    const mobile = bay.truck !== undefined
    const x = px(pad.x),
      y = py(pad.y)
    const r = small ? 4 : 6
    c.fillStyle = mobile ? amber : mint
    c.strokeStyle = ink
    c.lineWidth = 1.5
    c.fillRect(x - r, y - r, 2 * r, 2 * r)
    c.strokeRect(x - r, y - r, 2 * r, 2 * r)
    c.fillStyle = ink
    c.font = 'bold ' + (small ? 7 : 10) + 'px monospace'
    c.textAlign = 'center'
    c.fillText(upgrade ? (mobile ? 'W' : 'A') : '+', x, y + (small ? 2 : 3))
  }
  for (const id of sites) {
    if (!padVisible(s, id) || (id === 'base' && distance(jeep.pos, site(id)) < 350)) continue
    if (
      small &&
      id !== target &&
      !['hospital', 'west', 'controls', 'terminal', 'relay', 'checkpoint', 'freight'].includes(id)
    )
      continue
    const { x, y } = site(id)
    const color = id === target ? gold : p.found.includes(id) ? mint : paper
    c.fillStyle = color
    c.fillRect(px(x) - 3, py(y) - 3, 6, 6)
    const offset = small ? 12 : 18
    const label = small
      ? id === 'relay'
        ? 'Relay'
        : labels[id].split(' ').at(-1)!
      : id === 'relay' && !p.found.includes('relay')
        ? 'Signal Hill · ground gunship'
        : labels[id]
    const alongside =
      id === 'hospital' || (!small && ['checkpoint', 'west', 'controls', 'freight', 'terminal'].includes(id))
    const labelX = alongside ? px(x) - (label.length * 3.65 + 23) : px(x)
    const labelY = py(y) + (id === 'freight' || id === 'controls' || id === 'terminal' ? offset : -offset)
    tag(c, labelX, labelY, label, color, small ? 10 : 12)
  }
  const group = requiredGroup(s)
  for (const t of [...s.tanks, ...s.helicopters]) {
    const priority = 'group' in t ? t.group === group : p.stage === 'defend'
    const nearConvoy = s.traffic.buses.some((b) => distance(t.pos, b.pos) < 400)
    if (t.state !== 'active' || ('group' in t && !priority && !nearConvoy && distance(t.pos, jeep.pos) > 660)) continue
    if (priority) symbol(c, px(t.pos.x), py(t.pos.y), 'goal', gold, 10)
    c.fillStyle = red
    c.fillRect(px(t.pos.x) - 4, py(t.pos.y) - 4, 8, 8)
  }
  const goal = destination(target)
  const gx = px(goal.x),
    gy = py(goal.y)
  c.beginPath()
  c.arc(gx, gy, small ? 10 : 14, 0, Math.PI * 2)
  c.fillStyle = ink
  c.fill()
  c.strokeStyle = gold
  c.lineWidth = 2
  c.stroke()
  symbol(c, gx, gy, 'goal', gold, small ? 7 : 10)
  const buses = s.traffic.buses
  for (const b of buses) {
    const x = px(b.pos.x),
      y = py(b.pos.y)
    const color = s.busAlert[b.index] > 0 ? red : sky
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, 4, 0, 2 * Math.PI)
    c.fill()
    const dx = x > w - 118 ? -1 : 1
    const bx = x + dx * (small ? 52 : 68)
    const vertical = buses.length === 2 ? Math.sign(buses[0].pos.y - buses[1].pos.y) || 1 : 1
    const by = y + (b.index ? -1 : 1) * vertical * (small ? 14 : 18)
    c.strokeStyle = color
    c.lineWidth = 1.5
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(bx, by)
    c.stroke()
    const width = small ? 58 : 80
    panel(c, bx - width / 2, by - 11, width, 22, color)
    symbol(c, bx - width / 2 + 11, by, 'bus', color, 7)
    c.font = 'bold 11px ui-monospace,monospace'
    c.fillStyle = color
    c.textAlign = 'left'
    c.fillText('BUS ' + (b.index + 1), bx - width / 2 + 21, by + 4)
    if (!small) {
      c.fillStyle = '#425651'
      c.fillRect(bx + 18, by - 3, 17, 6)
      c.fillStyle = color
      c.fillRect(bx + 18, by - 3, (17 * p.busHealth[b.index]) / busArmor, 6)
    }
  }
  playerMarker(c, px(jeep.pos.x), py(jeep.pos.y), jeep.angle, 12)
  if (pin) {
    tag(c, px(pin.x), py(pin.y) - 14, `${pin.x}, ${pin.y}`, paper)
    c.strokeStyle = paper
    c.beginPath()
    c.arc(px(pin.x), py(pin.y), 6, 0, Math.PI * 2)
    c.stroke()
  }
  if (controls.cursor) {
    c.save()
    c.translate(px(controls.cursor.x), py(controls.cursor.y))
    c.beginPath()
    for (let i = 0; i < 4; i++) {
      c.moveTo(9, -5)
      c.lineTo(9, 5)
      c.moveTo(9, 0)
      c.lineTo(16, 0)
      c.rotate(Math.PI / 2)
    }
    c.lineWidth = 4
    c.strokeStyle = ink
    c.stroke()
    c.lineWidth = 2
    c.strokeStyle = paper
    c.stroke()
    c.restore()
  }
  const narrow = w < 680
  c.textAlign = 'left'
  c.font = 'bold 12px ui-monospace,monospace'
  c.fillStyle = gold
  c.fillText('OBJECTIVE   /   ' + labels[target].toUpperCase(), 18, 21, w - 160)
  c.font = 'bold 17px sans-serif'
  c.fillStyle = paper
  c.fillText(title, 18, 46, w - 36)
  if (w > 940) {
    c.font = '14px sans-serif'
    c.fillStyle = '#c4d6ca'
    c.fillText(detail, 365, 44, w - 530)
  }
  c.font = 'bold 12px ui-monospace,monospace'
  c.textAlign = 'center'
  const bottom = h - 33
  const entries = [
    ['YOU', mint],
    ['GOAL', gold],
    ['BUSES', sky],
    ['ENEMY', red],
  ]
  const spacing = Math.min(w / 4, 117)
  entries.forEach(([name, color], i) => {
    const x = w / 2 + (i - 1.5) * spacing
    if (i === 0) playerMarker(c, x - 24, bottom, -Math.PI / 2, 8)
    else if (i === 3) {
      c.fillStyle = red
      c.fillRect(x - 29, bottom - 4, 8, 8)
    } else symbol(c, x - 24, bottom, i === 1 ? 'goal' : 'bus', color, 7)
    c.fillStyle = color
    c.fillText(name, x + 5, bottom + 4)
  })
  c.fillStyle = paper
  c.font = '12px sans-serif'
  c.fillText(
    (controls.select ? 'LS Move   /   ' + controls.select + ' Pin or clear' : 'Click to pin') +
      '   /   ' +
      controls.button +
      ' ' +
      controls.action +
      (narrow ? '' : '     /     A  Armor     W  Weapons     +  Repairs'),
    w / 2,
    h - 9,
    w - 12,
  )
}
