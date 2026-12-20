import { creek, boundary, trees, houses, lanes, dam, blocks, fields, terrainHeight } from './valley.ts'
import { clamp } from './flight.ts'
import { chartRelief } from './chartRelief.ts'

// Share the same cached survey between dispatch and the flight instruments.
function survey() {
  const roads = new Path2D(),
    river = new Path2D(),
    town = new Path2D(),
    farms = new Path2D()
  const relief = document.createElement('canvas')
  relief.width = relief.height = 288
  const ink = relief.getContext('2d')!
  const image = ink.createImageData(288, 288)
  for (let j = 0; j < 288; j++)
    for (let i = 0; i < 288; i++) {
      const x = i * 8 - 1152,
        y = j * 8 - 1152
      const height = terrainHeight(x, y)
      const light = height * 0.3 + clamp(terrainHeight(x - 8, y + 8) - height, -20, 20)
      const offset = (j * 288 + i) * 4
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
  for (const b of [...blocks, ...houses]) town.rect(b.x - b.w / 2, b.y - b.d / 2, b.w, b.d)
  for (const [x, y, w, d] of fields) farms.rect(x, y, w, d)
  return { roads, river, town, farms, relief }
}
let chart: ReturnType<typeof survey> | undefined

let terrain: HTMLCanvasElement | undefined

export function departureChart(c: CanvasRenderingContext2D, zoom: number) {
  terrain ??= chartRelief(boundary, terrainHeight)
  c.drawImage(terrain, -boundary, -boundary, 2 * boundary, 2 * boundary)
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
  if (!daylight) c.drawImage(chart.relief, -1152, -1152, 2304, 2304)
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
  c.fillStyle = '#fff7df'
  c.fillRect(dam.x - 4, dam.y - 42, 8, 84)
}
