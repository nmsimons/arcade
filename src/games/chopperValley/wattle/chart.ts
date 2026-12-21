import { boundary, fields, lots, river, waterWidth, runway, roads, widths } from './plan.ts'
import { buildings } from '../buildings/inventory.ts'
import { elevation } from './survey.ts'
import { chartRelief } from '../chartRelief.ts'

let raster: HTMLCanvasElement | undefined
const stream = new Path2D()
const banks = new Path2D()
for (let y = -boundary; y <= boundary; y += 10) {
  stream.lineTo(river(y), y)
  banks.lineTo(river(y) - waterWidth(y), y)
}
for (let y = boundary; y >= -boundary; y -= 10) banks.lineTo(river(y) + waterWidth(y), y)
banks.closePath()
const routes = roads.map(({ points, kind }) => {
  const path = new Path2D()
  for (const [x, y] of points) path.lineTo(x, y)
  return { path, kind }
})
export function chart(c: CanvasRenderingContext2D, zoom: number) {
  raster ??= chartRelief(boundary, elevation)
  c.save()
  c.beginPath()
  c.rect(-boundary, -boundary, 2 * boundary, 2 * boundary)
  c.clip()
  c.drawImage(raster, -boundary, -boundary, boundary * 2, boundary * 2)
  for (const [i, [x, y, w, d]] of fields.entries()) {
    c.fillStyle = ['#b7b16e', '#8fa654', '#c3bb7a'][i % 3]
    c.fillRect(x, y, w, d)
  }
  c.fillStyle = c.strokeStyle = '#368394'
  c.fill(banks)
  c.lineWidth = Math.max(2, 2 / zoom)
  c.stroke(stream)
  c.lineCap = c.lineJoin = 'round'
  for (const { path, kind } of routes) {
    const trail = kind === 'trail'
    const w = Math.max(widths[kind], (kind === 'highway' ? 2 : trail ? 0.85 : 1.3) / zoom)
    if (trail) c.setLineDash([Math.max(3, 3 / zoom), Math.max(2, 2 / zoom)])
    c.strokeStyle = '#3f483c85'
    c.lineWidth = w + 0.9 / zoom
    c.stroke(path)
    c.strokeStyle = kind === 'highway' ? '#ffe099' : kind === 'street' ? '#fff3ce' : '#e7cf9c'
    c.lineWidth = w
    c.stroke(path)
    if (trail) c.setLineDash([])
  }
  c.fillStyle = '#eee3bb'
  c.fillRect(runway.x - runway.width / 2, runway.start, runway.width, runway.length)
  c.fillStyle = '#703f31'
  for (const { x, y, id } of lots) {
    const { width, depth } = buildings[id]
    c.fillRect(x - width / 2, y - depth / 2, width, depth)
  }
  c.restore()
}
