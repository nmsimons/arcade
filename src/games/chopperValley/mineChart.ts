import type { Flight } from './flight.ts'
import { winchSite } from './rescueWinch.ts'
import { banks, runnel } from './mineWater.ts'
import { gateX, mineBounds, mineHeight, mineLadder, chimney } from './mine.ts'

const upper = '#bd8852', lower = '#477e81', paper = '#fff2cb', ink = '#0a201f'

// The paper survey and the walkable benches share their contours. Keep
// the cavern on the plan, but let the pilot find the patient in person.
export function mineChart(c: CanvasRenderingContext2D, f: Flight, w: number, h: number, top: number) {
  const { left, right, top: north, bottom } = mineBounds
  const available = h - top - 12 - 64
  const width = Math.min(616, w - 24, available * (right - left) / (bottom - north) + 28)
  if (width < 180) return
  const scale = (width - 28) / (right - left)
  const height = scale * (bottom - north) + 64
  const x = (u: number) => 14 + (u - left) * scale
  const y = (v: number) => 33 + (v - north) * scale
  const small = width < 365
  c.save()
  c.translate(Math.round((w - width) / 2), Math.round(top + Math.max(6, (h - top - height) / 2)))
  c.fillStyle = '#0b201ff7'
  c.beginPath()
  c.roundRect(0, 0, width, height, 10)
  c.fill()
  c.strokeStyle = '#e2ca896e'
  c.lineWidth = 1
  c.stroke()
  function text(label: string, at: number, row: number, color = paper, align: CanvasTextAlign = 'left') {
    c.fillStyle = color
    c.textAlign = align
    c.fillText(label, at, row)
  }
  c.font = '700 ' + (small ? 12 : 15) + 'px system-ui,sans-serif'
  text('The Old Workings', 14, 22)
  text('N ↑', width - 14, 22, paper, 'right')
  c.lineWidth = 1
  for (let j = north; j < bottom; j++) {
    for (let i = left; i < right; i++) {
      const z = mineHeight(i, j)
      if (z === undefined) continue
      const start = i
      while (mineHeight(i + 1, j) === z) i++
      c.fillStyle = z === 13 ? upper : z === 9 ? lower : z === 11.3 ? ink : z > 11 ? '#948765' : '#688a77'
      c.fillRect(x(start), y(j), (i - start + 1) * scale + .5, scale + .5)
    }
  }
  c.font = '600 ' + (small ? 10 : 12) + 'px system-ui,sans-serif'
  if (!small) text('Siding', x(1375), y(8) - 6, paper, 'center')
  for (const edge of [-.66, .66]) {
    c.fillStyle = '#f4e7bee0'
    c.fillRect(x(1369), y(27 + edge), 17 * scale, 1.35)
    c.fillRect(x(1358), y(11 + edge), 6 * scale, 1.35)
    c.fillRect(x(1368), y(11 + edge), 12 * scale, 1.35)
  }
  c.strokeStyle = '#ffce5d'
  c.beginPath()
  c.arc(x(chimney.inside.x), y(chimney.inside.y + 2.5), 1.9 * scale, 0, Math.PI * 2)
  c.stroke()
  // Mark the fault that continues all the way to the survey floor.
  c.fillStyle = '#ffce5d'
  c.fillRect(x(chimney.inside.x - 1.54), y(chimney.inside.y) - 1.5, 3.08 * scale, 3)
  text('Chimney', x(chimney.inside.x - 2), y(chimney.inside.y) - 6, '#ffce5d')
  for (const span of [-.75, .75]) c.fillRect(x(mineLadder.x + span), y(15), 1.8, 4 * scale)
  for (let i = 15; i <= 19; i++) c.fillRect(x(mineLadder.x - .75), y(i), 1.5 * scale, 1.5)
  c.fillStyle = '#6ee1e4'
  for (const stream of [runnel, banks]) {
    c.beginPath()
    for (const p of stream) c.lineTo(x(p.west), y(Math.min(p.y, bottom)))
    for (let i = stream.length - 1; i >= 0; i--) c.lineTo(x(stream[i].east), y(Math.min(stream[i].y, bottom)))
    c.closePath()
    c.fill()
  }
  if (!small) {
    text('Ladder', x(mineLadder.x - 2), y(17) + 4, paper, 'right')
    text('Falls', x(1399), y(22) + 4, paper, 'center')
    text('Hollow', x(1359.1), y(20) + 4, paper)
    text('Quartz', x(1401), y(5.6), paper)
  }
  const hook = winchSite(f)
  const green = '#86ffb8'
  if (hook?.shaft) {
    c.fillStyle = green
    c.beginPath()
    c.arc(x(hook.x), y(hook.y), 3.35, 0, Math.PI * 2)
    c.fill()
    if (!small) text('Hoist', x(hook.x), y(13.65), ink, 'center')
  }
  const open = f.mine.raised === 1
  const gate = open ? '#7bf2b4' : '#ff8d68'
  c.fillStyle = gate
  for (const row of [24, 30]) c.fillRect(x(gateX) - 2, y(row), 4, (row === 24 ? 1 : -1) * (open ? 1 : 3) * scale)
  text(open ? 'Gate open' : 'Gate shut', x(gateX), y(30) + 15, gate, 'center')
  text('Upper level', 14, height - 12, '#edbb78')
  text('Lower level', width - 14, height - 12, '#93d8d6', 'right')

  const p = f.pilot
  c.translate(x(p.x), y(p.y))
  c.rotate(p.yaw)
  c.fillStyle = '#fffbea'
  c.strokeStyle = ink
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(10, 0)
  c.lineTo(-7, -7)
  c.lineTo(-4, 0)
  c.lineTo(-7, 7)
  c.closePath()
  c.fill()
  c.stroke()
  c.restore()
}
