import { control } from '../curves.ts'
import { handles, readTerrain, type Piece } from './terrain.ts'
import type { Vector2 } from '../../types'
import { createVehicleVisuals } from '../../appearance.ts'
import { createLandscape } from '../webgl.ts'
import { startOperation } from '../operation.ts'
import { camera } from '../camera.ts'
import { level, coast, type Region } from '../region.ts'
import { ends, footprint, type Layout, type Selection, type Street } from './layout.ts'

export type View = Vector2 & { zoom: number }
export type Ghost = { roads: Street[]; invalid?: boolean; displaced?: Street[] }
export const mint = '#8effd0',
  gold = '#ffce6b'
type Context = CanvasRenderingContext2D

export function terrain(canvas: HTMLCanvasElement, region: Region) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
  if (!gl) return
  const world = createLandscape(gl, region, 1024)
  const op = startOperation(region),
    visuals = createVehicleVisuals()
  return {
    draw(view: View, w: number, h: number) {
      world.draw(camera(view, w, h, view.zoom), op, visuals)
    },
    dispose: world.dispose,
  }
}

function road(c: Context, line: number[], color: string, width: number) {
  const [x, y, u, v] = line
  c.beginPath()
  c.moveTo(x, y)
  if (line.length === 7) c.quadraticCurveTo(line[5], line[6], u, v)
  else c.lineTo(u, v)
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}
function mark(c: Context, r: Street, i: number, color: string, z: number, fill: boolean) {
  const b = footprint(r, r.lots[i])
  c.save()
  c.translate(b.x + b.width / 2, b.y + b.height / 2)
  c.rotate(b.angle)
  c.strokeStyle = color
  c.fillStyle = color + '48'
  c.lineWidth = 1.6 / z
  if (fill) c.fillRect(-b.width / 2, -b.height / 2, b.width, b.height)
  c.strokeRect(-b.width / 2, -b.height / 2, b.width, b.height)
  c.beginPath()
  c.moveTo(0, b.height / 2)
  c.lineTo(0, b.height / 2 + b.setback)
  c.stroke()
  if (fill && b.kind === 'parking')
    for (let x = -b.width / 2 + 24; x < b.width / 2; x += 24) c.strokeRect(x, -b.height / 2, 0, b.height)
  c.restore()
}

function diagram(c: Context, region: Region) {
  c.fillStyle = '#536650'
  c.fillRect(0, 0, level.width, level.height)
  c.fillStyle = '#345b61'
  for (const [x, y, rx, ry] of level.ponds) {
    c.beginPath()
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    c.fill()
  }
  c.fillRect(coast, 0, level.width - coast, level.height)
  c.fillRect(0, level.river.north, coast, level.river.south - level.river.north)
  c.lineCap = 'round'
  // Keep through streets continuous on the overview and the flat fallback.
  for (const line of region.dirtLines) road(c, line, '#bc905d', line[4])
  for (const line of region.lines) if (!region.dirtLines.has(line)) road(c, line, '#d4cfb6', line[4])
  for (const patch of readTerrain(region.terrain)) {
    c.fillStyle = { shells: '#413832', rough: '#987348', rubble: '#b7a18c' }[patch.kind]
    c.beginPath()
    c.ellipse(patch.x, patch.y, patch.rx, patch.ry, 0, 0, 2 * Math.PI)
    c.fill()
  }
  for (const b of [...region.blocks, ...region.vehicles]) {
    c.save()
    c.translate(b.x + b.width / 2, b.y + b.height / 2)
    c.rotate(b.angle ?? 0)
    c.fillStyle = b.kind === 'pine' ? '#304f40' : '#979b81'
    c.fillRect(-b.width / 2, -b.height / 2, b.width, b.height)
    c.restore()
  }
}

export function overview(canvas: HTMLCanvasElement, region: Region, view: View, w: number, h: number) {
  const c = canvas.getContext('2d')!,
    z = canvas.width / level.width
  c.save()
  c.scale(z, z)
  diagram(c, region)
  c.lineWidth = 4 / z
  c.strokeStyle = gold
  c.fillStyle = '#ffd98133'
  const width = w / view.zoom,
    height = h / view.zoom
  c.fillRect(view.x - width / 2, view.y - height / 2, width, height)
  c.strokeRect(view.x - width / 2, view.y - height / 2, width, height)
  c.restore()
}

export function guides(
  canvas: HTMLCanvasElement,
  region: Region,
  fallback: boolean,
  view: View,
  w: number,
  h: number,
  layout: Layout,
  selection: Selection | undefined,
  ghost: Ghost | undefined,
  anchor: Vector2 | undefined,
  grid: number,
  showRoutes: boolean,
  selected?: Piece,
  guide?: Piece,
) {
  const c = canvas.getContext('2d')!,
    z = view.zoom
  c.resetTransform()
  c.clearRect(0, 0, canvas.width, canvas.height)
  c.scale(canvas.width / w, canvas.height / h)
  c.translate(w / 2, h / 2)
  c.scale(z, z)
  c.translate(-view.x, -view.y)
  if (fallback) diagram(c, region)
  if (grid) {
    while (grid * z < 22) grid *= 2
    c.fillStyle = '#fffce76b'
    for (
      let x = Math.max(0, Math.floor((view.x - w / (2 * z)) / grid) * grid);
      x < Math.min(level.width, view.x + w / (2 * z));
      x += grid
    )
      for (
        let y = Math.max(0, Math.floor((view.y - h / (2 * z)) / grid) * grid);
        y < Math.min(level.height, view.y + h / (2 * z));
        y += grid
      )
        c.fillRect(x, y, 1.5 / z, 1.5 / z)
  }
  c.strokeStyle = '#ffecbf99'
  c.lineWidth = 2 / z
  c.strokeRect(0, 0, level.width, level.height)
  if (showRoutes) {
    c.setLineDash([7 / z, 5 / z])
    for (const pts of [level.convoy.central, level.convoy.east])
      for (let i = 1; i < pts.length; i++) road(c, [...pts[i - 1], ...pts[i]], gold, 2 / z)
    for (const [, x, y, u, v] of level.patrols) road(c, [+x, +y, +u, +v], '#ff886e', 2 / z)
    c.setLineDash([])
  }
  function node(p: Vector2, color: string) {
    c.beginPath()
    c.arc(p.x, p.y, 6 / z, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
    c.strokeStyle = '#182d29'
    c.lineWidth = 2 / z
    c.stroke()
  }
  c.lineCap = 'round'
  function curveHandle(line: number[], color: string) {
    const [a, b] = ends(line),
      p = control(line)
    if (line.length > 5) {
      c.setLineDash([5 / z, 4 / z])
      c.strokeStyle = color
      c.lineWidth = 1.4 / z
      c.beginPath()
      c.moveTo(a.x, a.y)
      c.lineTo(p.x, p.y)
      c.lineTo(b.x, b.y)
      c.stroke()
      c.setLineDash([])
    }
    node(p, color)
  }
  if (selection) {
    const r = layout[selection.street]
    if (r) {
      if (selection.index === undefined) {
        road(c, r.line, gold + '47', r.line[4])
        road(c, r.line, gold, 2 / z)
        r.lots.forEach((_, i) => mark(c, r, i, gold, z, false))
        for (const p of ends(r.line)) node(p, gold)
        if (!ghost) curveHandle(r.line, mint)
      } else if (r.lots[selection.index]) mark(c, r, selection.index, gold, z, true)
    }
  }
  if (ghost) {
    for (const road of ghost.displaced ?? []) road.lots.forEach((_, i) => mark(c, road, i, '#ff7060', z, true))
    const color = ghost.invalid ? '#ff836e' : mint
    for (const r of ghost.roads) {
      road(c, r.line, color + '55', r.line[4])
      road(c, r.line, color, 2 / z)
      for (const p of ends(r.line)) node(p, color)
      if (r.line.length === 7) curveHandle(r.line, color)
      r.lots.forEach((_, i) => mark(c, r, i, color, z, true))
    }
  }
  const patch = guide ?? selected
  if (patch) {
    const { x, y, rx, ry } = patch
    const color = guide ? mint : gold
    c.beginPath()
    c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI)
    c.strokeStyle = color
    c.lineWidth = 2 / z
    c.stroke()
    c.fillStyle = color + '33'
    c.fill()
    for (const p of handles(patch)) node(p, color)
    const label = patch.kind === 'shells' ? 'R ' + rx : Math.round(2 * rx) + ' × ' + Math.round(2 * ry)
    c.save()
    c.translate(x, y - ry - 15 / z)
    c.scale(1 / z, 1 / z)
    c.font = 'bold 12px ui-monospace, monospace'
    const width = c.measureText(label).width + 16
    c.fillStyle = '#162d27'
    c.fillRect(-width / 2, -20, width, 22)
    c.textAlign = 'center'
    c.fillStyle = color
    c.fillText(label, 0, -5)
    c.restore()
  }
  if (anchor) node(anchor, mint)
}
