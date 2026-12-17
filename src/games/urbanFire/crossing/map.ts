import { bayPose, benefit } from './garages.ts'
import { convoyPath, order } from './operation.ts'
import type { Operation } from './operation'
import { coast, labels, level, site, sites, spans } from './region.ts'
import type { Site } from './region'
import { clamp, distance } from '../navigation.ts'
import type { Vector2 } from '../types'

export const ink = '#101e20',
  paper = '#fff7de',
  gold = '#ffcc65',
  mint = '#9bf4d4',
  amber = '#ffac5a',
  red = '#ff9577'
type Context = CanvasRenderingContext2D

export function tag(c: Context, x: number, y: number, text: string, color: string, size = 12) {
  c.font = 'bold ' + size + 'px ui-monospace,monospace'
  const w = c.measureText(text).width + 14
  x = clamp(x, w / 2 + 2, c.canvas.width - w / 2 - 2)
  c.fillStyle = ink
  c.fillRect(x - w / 2, y - size, w, size + 9)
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

export function drawMap(c: Context, s: Operation, pin: Vector2 | null, close: string) {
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
  c.fillStyle = '#44563e'
  c.fillRect(0, 0, level.width, level.height)
  c.fillStyle = '#807344'
  for (const [x, y, width, height] of level.orchards) c.fillRect(x, y, width, height)
  c.fillStyle = '#51544b'
  c.fillRect(5330, 3560, coast - 5330, 2480)
  c.fillStyle = '#697061'
  for (const b of s.region.blocks) {
    c.fillStyle = b.kind === 'pine' ? '#304937' : '#8c907e'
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
    c.fillStyle = '#8c907e'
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
  c.fillStyle = '#24667a'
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
  if (p.route) {
    c.setLineDash([8 / scale, 5 / scale])
    path(convoyPath(p.route), gold)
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
    if (!padVisible(s, id)) continue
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
      ? labels[id].split(' ').at(-1)!
      : id === 'relay' && !p.found.includes('relay')
        ? 'Signal Hill · ground gunship'
        : labels[id]
    const alongside = !small && ['checkpoint', 'hospital', 'west', 'controls', 'freight', 'terminal'].includes(id)
    const labelX = alongside ? px(x) - (label.length * 3.65 + 23) : px(x)
    const labelY = py(y) + (id === 'freight' || id === 'controls' || id === 'terminal' ? offset : -offset)
    tag(c, labelX, labelY, label, color, small ? 10 : 12)
  }
  for (const t of [...s.tanks, ...s.helicopters]) {
    if (t.state !== 'active' || ('group' in t && t.group !== requiredGroup(s) && distance(t.pos, jeep.pos) > 660))
      continue
    c.fillStyle = red
    c.fillRect(px(t.pos.x) - 4, py(t.pos.y) - 4, 8, 8)
  }
  const bus = s.traffic.buses[0].pos
  c.fillStyle = gold
  c.strokeStyle = ink
  c.lineWidth = 2
  c.fillRect(px(bus.x) - 7, py(bus.y) - 4, 14, 8)
  c.strokeRect(px(bus.x) - 7, py(bus.y) - 4, 14, 8)
  c.save()
  c.translate(px(jeep.pos.x), py(jeep.pos.y))
  c.rotate(jeep.angle)
  c.beginPath()
  c.moveTo(11, 0)
  c.lineTo(-8, -7)
  c.lineTo(-5, 0)
  c.lineTo(-8, 7)
  c.closePath()
  c.fillStyle = mint
  c.stroke()
  c.fill()
  c.restore()
  if (pin) {
    tag(c, px(pin.x), py(pin.y) - 14, `${pin.x}, ${pin.y}`, paper)
    c.strokeStyle = paper
    c.beginPath()
    c.arc(px(pin.x), py(pin.y), 6, 0, Math.PI * 2)
    c.stroke()
  }
  c.textAlign = 'center'
  c.font = 'bold 17px sans-serif'
  c.fillStyle = gold
  c.fillText(title, w / 2, 27, w - 20)
  c.font = '14px sans-serif'
  c.fillStyle = paper
  c.fillText(detail, w / 2, 49, w - 20)
  c.font = 'bold 12px ui-monospace,monospace'
  c.fillStyle = mint
  c.fillText(
    `YOU  ${Math.round(jeep.pos.x)}, ${Math.round(jeep.pos.y)}    /    ${close}  RESUME`,
    w / 2,
    h - 29,
    w - 20,
  )
  c.fillStyle = paper
  c.font = '12px sans-serif'
  c.fillText(
    'A  armor    W  weapons    +  repairs     /     Red  hostiles or closed bridge     /     Click to pin',
    w / 2,
    h - 10,
    w - 20,
  )
}
