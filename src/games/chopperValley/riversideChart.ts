import { spans, supports } from './powerGrid.ts'
import { creek, boundary, trees, houses, lanes, dam, blocks, fields, terrainHeight } from './valley.ts'
import { warehouse, office, tunnel } from './blackwood.ts'
import { bridgeRoad, highway, hospitalDrive, landingDrive } from './roadSurvey.ts'
import { highwayHalfWidth, sealEnd } from './townPaving.ts'
import { clamp } from './flight.ts'
import { chartRelief } from './chartRelief.ts'
import { mapCenter, mapRadius, overviewRadius } from './relief.ts'
import { cottages, lakeDocks, west } from './lake.ts'
import { footpaths } from './paths.ts'
import { watch } from './lookout.ts'
import { gallery } from './reservoir.ts'
import { homes } from './district.ts'
import { buildings } from './buildings/inventory.ts'
import { brink, crags, mouth, riverLevel, sink, tracks } from './canyon.ts'
import { tents } from './camp.ts'
import { footbridge } from './footbridge.ts'

// Share the same cached survey between dispatch and the flight instruments.
function survey() {
  const roads = new Path2D(),
    paved = new Path2D(),
    river = new Path2D(),
    lake = new Path2D(),
    shores = new Path2D(),
    town = new Path2D(),
    farms = new Path2D(),
    towers = new Path2D(),
    poles = new Path2D()
  for (const { start, end, high } of spans) {
    const line = high ? towers : poles
    line.moveTo(start.x, start.y)
    line.lineTo(end.x, end.y)
  }
  const relief = document.createElement('canvas')
  const size = 2 * overviewRadius / 8
  relief.width = relief.height = size
  const ink = relief.getContext('2d')!
  const image = ink.createImageData(size, size)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = i * 8 + mapCenter - overviewRadius,
        y = j * 8 - overviewRadius
      const height = terrainHeight(x, y)
      const light = height * 0.3 + clamp(terrainHeight(x - 8, y + 8) - height, -20, 20)
      const offset = (j * size + i) * 4
      image.data[offset] = 16 + light
      image.data[offset + 1] = 35 + light
      image.data[offset + 2] = 33 + light * 0.9
      image.data[offset + 3] = 238
    }
  ink.putImageData(image, 0, 0)
  for (const route of lanes) {
    const path = route === hospitalDrive || route === landingDrive ? paved : roads
    path.moveTo(route[0][0], route[0][1])
    for (let i = 2; i < route.length; i += 2) path.lineTo(route[i][0], route[i][1])
  }
  paved.moveTo(tunnel.x, tunnel.mouth)
  for (const [x, y] of bridgeRoad) if (y < tunnel.mouth) paved.lineTo(x, y)
  paved.moveTo(lanes[2][0][0], lanes[2][0][1])
  for (const [x, y] of highway) {
    if (x > sealEnd) break
    paved.lineTo(x, y)
  }
  for (let x = dam.x; x <= mouth; x += 4) river.lineTo(x, creek(x))
  for (let x = mouth; x < sink; x += 2) {
    let start: number | undefined
    const level = riverLevel(x + 1)
    for (let y = -86; y <= 64; y += 2) {
      if (terrainHeight(x + 1, y + 1) < level) start ??= y
      else if (start !== undefined) {
        lake.rect(x, start, 2, y - start)
        start = undefined
      }
    }
  }
  // Cache horizontal spans of the actual flooded survey. Islands and
  // small coves stay aligned at both chart scales, without another map.
  for (let y = -boundary; y < boundary; y += 2) {
    let left: number | undefined
    for (let x = west; x <= dam.x; x += 2) {
      if (x < dam.x && terrainHeight(x + 1, y + 1) < dam.pool) left ??= x
      else if (left !== undefined) {
        lake.rect(left, y, x - left, 2)
        left = undefined
      }
    }
  }
  for (const path of [...footpaths,...tracks]) {
    shores.moveTo(path[0][0], path[0][1])
    for (const [x, y] of path.slice(1)) shores.lineTo(x, y)
  }
  for (const d of lakeDocks) {
    const x = (d.left + d.right) / 2
    shores.moveTo(x, d.shore)
    shores.lineTo(x, d.end)
  }
  for (const b of tents) town.rect(b.x-b.w,b.y-b.d,2*b.w,2*b.d)
  shores.moveTo(dam.x,dam.y-35)
  shores.lineTo(dam.x,dam.y+35)
  town.rect(watch.x-watch.half,watch.y-watch.depth,watch.half*2,watch.depth*2)
  for(const l of gallery) town.rect(l.x-2.9,l.y-2,5.8,4)
  for (const l of [...cottages,...homes]) {
    const b = buildings[l.id]
    town.rect(l.x - b.width / 2, l.y - b.depth / 2, b.width, b.depth)
  }
  for (const b of [...blocks, ...houses]) town.rect(b.x - b.w / 2, b.y - b.d / 2, b.w, b.d)
  for (const b of [warehouse, office]) town.rect(b.x - b.w, b.y - b.d, 2 * b.w, 2 * b.d)
  town.rect(tunnel.x - 8, tunnel.mouth, 16, tunnel.end - tunnel.mouth)
  for (const [x, y, w, d] of fields) farms.rect(x, y, w, d)
  return { roads, paved, river, town, farms, relief, lake, shores, towers, poles }
}
let chart: ReturnType<typeof survey> | undefined

let terrain: HTMLCanvasElement | undefined

export function departureChart(c: CanvasRenderingContext2D, zoom: number) {
  terrain ??= chartRelief(mapRadius, (x, y) => terrainHeight(x + mapCenter, y), boundary)
  c.drawImage(terrain, west, -boundary, 2 * mapRadius, 2 * boundary)
  c.fillStyle = '#244f37a8'
  for (const tree of trees) {
    c.beginPath()
    c.arc(tree.x, tree.y, tree.h * 0.35, 0, Math.PI * 2)
    c.fill()
  }
  riversideChart(c, zoom, true)
}

export function riversideChart(c: CanvasRenderingContext2D, zoom: number, daylight = false, washedOut = false) {
  chart ??= survey()
  if (!daylight) c.drawImage(chart.relief, mapCenter - overviewRadius, -overviewRadius, 2 * overviewRadius, 2 * overviewRadius)
  c.fillStyle = daylight ? '#b7b16e' : '#51543a'
  c.fill(chart.farms)
  c.fillStyle = daylight ? '#703f31' : '#988474'
  c.fill(chart.town)
  c.strokeStyle = daylight ? '#ffe099' : '#b09976'
  c.lineWidth = Math.max(3.5, 1 / zoom)
  c.stroke(chart.roads)
  c.strokeStyle = daylight ? '#fff2cc' : '#e6dcbd'
  c.lineWidth = Math.max(2 * highwayHalfWidth, 1.65 / zoom)
  c.stroke(chart.paved)
  c.strokeStyle = daylight ? '#368394' : '#478283'
  c.lineWidth = 20
  c.stroke(chart.river)
  c.fillStyle = c.strokeStyle
  c.fill(chart.lake)
  c.strokeStyle = daylight ? '#ffe099' : '#b09976'
  c.lineWidth = Math.max(2, 0.88 / zoom)
  c.stroke(chart.shores)
  // Mark the transmission line at every scale. Only ink the feeder when
  // the chart can separate its pole line from the edge of the road.
  c.strokeStyle = c.fillStyle = daylight ? '#903f23' : '#ed8d59'
  c.lineWidth = 1.25 / zoom
  c.stroke(chart.towers)
  if (zoom > .38) {
    c.lineWidth = .9 / zoom
    c.stroke(chart.poles)
  }
  for (const p of supports) {
    const pole = p.kind === 'pole'
    if (pole && zoom <= .38) continue
    const r = (pole ? 1.04 : 1.84) / zoom
    c.fillRect(p.x - r, p.y - r, 2 * r, 2 * r)
  }
  c.fillStyle = daylight ? '#af6736' : '#e8c694'
  const half = Math.max(1.2, 1.1/zoom)
  if (washedOut) {
    const gap = Math.min(footbridge.half * .55, Math.max(2, 2.5 / zoom))
    c.fillStyle = '#ff8260'
    for (const s of [-1, 1]) c.fillRect(footbridge.x - half, footbridge.y + s * gap, 2*half, s * (footbridge.half - gap))
  } else c.fillRect(footbridge.x - half, footbridge.y - footbridge.half, 2*half, 2*footbridge.half)
  c.fillStyle = daylight ? '#f8f6d8' : '#bbceb6'
  for (const { x, y, normal } of crags) {
    c.beginPath()
    c.moveTo(x - 7, y)
    c.lineTo(x, y + normal * 10)
    c.lineTo(x + 7, y)
    c.fill()
  }
  for (const x of [693, 704, 731, 744, 785, 800, brink]) c.fillRect(x - 1.5, creek(x) - 5, 3, 10)
  c.fillStyle = '#fff7df'
  c.fillRect(dam.x - 4, dam.y - 42, 8, 84)
}
