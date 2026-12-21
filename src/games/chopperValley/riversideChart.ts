import { creek, boundary, trees, houses, lanes, dam, blocks, fields, terrainHeight } from './valley.ts'
import { clamp } from './flight.ts'
import { chartRelief } from './chartRelief.ts'
import { mapCenter, mapRadius, overviewRadius } from './relief.ts'
import { cottages, lakeDocks, walks, west } from './lake.ts'
import { buildings } from './buildings/inventory.ts'

// Share the same cached survey between dispatch and the flight instruments.
function survey() {
  const roads = new Path2D(),
    river = new Path2D(),
    lake = new Path2D(),
    shores = new Path2D(),
    town = new Path2D(),
    farms = new Path2D()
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
    roads.moveTo(route[0][0], route[0][1])
    for (let i = 2; i < route.length; i += 2) roads.lineTo(route[i][0], route[i][1])
  }
  roads.moveTo(277, 121)
  roads.lineTo(416, 121)
  for (let x = dam.x; x <= 860; x += 4) river.lineTo(x, creek(x))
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
  for (const path of walks) {
    shores.moveTo(path[0][0], path[0][1])
    for (const [x, y] of path.slice(1)) shores.lineTo(x, y)
  }
  for (const d of lakeDocks) {
    const x = (d.left + d.right) / 2
    shores.moveTo(x, d.shore)
    shores.lineTo(x, d.end)
  }
  for (const l of cottages) {
    const b = buildings[l.id]
    town.rect(l.x - b.width / 2, l.y - b.depth / 2, b.width, b.depth)
  }
  for (const b of [...blocks, ...houses]) town.rect(b.x - b.w / 2, b.y - b.d / 2, b.w, b.d)
  for (const [x, y, w, d] of fields) farms.rect(x, y, w, d)
  return { roads, river, town, farms, relief, lake, shores }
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

export function riversideChart(c: CanvasRenderingContext2D, zoom: number, daylight = false) {
  chart ??= survey()
  if (!daylight) c.drawImage(chart.relief, mapCenter - overviewRadius, -overviewRadius, 2 * overviewRadius, 2 * overviewRadius)
  c.fillStyle = daylight ? '#b7b16e' : '#51543a'
  c.fill(chart.farms)
  c.fillStyle = daylight ? '#703f31' : '#988474'
  c.fill(chart.town)
  c.strokeStyle = daylight ? '#ffe099' : '#b09976'
  c.lineWidth = Math.max(3.5, 1 / zoom)
  c.stroke(chart.roads)
  c.strokeStyle = daylight ? '#368394' : '#478283'
  c.lineWidth = 20
  c.stroke(chart.river)
  c.fillStyle = c.strokeStyle
  c.fill(chart.lake)
  c.strokeStyle = daylight ? '#ffe099' : '#b09976'
  c.lineWidth = Math.max(2, 0.88 / zoom)
  c.stroke(chart.shores)
  c.fillStyle = '#fff7df'
  c.fillRect(dam.x - 4, dam.y - 42, 8, 84)
}
