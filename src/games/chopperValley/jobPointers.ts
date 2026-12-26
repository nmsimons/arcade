import type { Flight } from './flight.ts'
import { finderPlace } from './wayFinder.ts'
import { missionRange, type Objective, type Objectives } from './trackedJobs.ts'
import type { View } from './view.ts'

const ink = '#092321'
const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi)
type Point = { x: number; y: number }

function badge(c: CanvasRenderingContext2D, leg: Objective, x: number, y: number, radius: number) {
  const { color } = leg
  const focused = leg.focused && !leg.held
  c.beginPath()
  c.arc(x, y, radius, 0, Math.PI * 2)
  c.fillStyle = focused ? color : ink
  c.fill()
  c.strokeStyle = focused ? ink : color
  c.lineWidth = 1.5
  c.stroke()
  c.font = '800 ' + (radius + 2) + 'px system-ui, sans-serif'
  c.fillStyle = focused ? ink : color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(leg.slot, x, y + .5)
}

export function compassJobs(c: CanvasRenderingContext2D, routes: Objectives, place: (x: number, y: number) => Point, radius: number) {
  c.save()
  const pins = routes.map(leg => {
    const p = leg.via ?? leg.site
    const { x, y } = place(p.x, p.y)
    const distance = Math.hypot(x, y)
    const angle = distance < 1 ? -Math.PI / 2 : Math.atan2(y, x)
    const reach = clamp(distance, 21, radius - 12)
    return { leg, x: Math.cos(angle) * reach, y: Math.sin(angle) * reach, angle, reach }
  })
  const [a, b] = pins
  // Compare bearings on the smaller ring so the letters don't cross
  // through each other when one destination comes into compass range.
  const gap = 2 * Math.min(a.reach, b.reach) * Math.abs(Math.sin((a.angle - b.angle) / 2))
  if (gap < 32) {
    // Ease into separate rings as the bearings converge. Keep each
    // letter on its own ring even if the pilot switches focus.
    const blend = clamp((32 - gap) / 12, 0, 1)
    for (const pin of pins) {
      const reach = pin === a ? radius - 12 : radius - 35
      pin.x += (Math.cos(pin.angle) * reach - pin.x) * blend
      pin.y += (Math.sin(pin.angle) * reach - pin.y) * blend
    }
  }
  for (const { leg, x, y } of pins) {
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(x, y)
    c.lineWidth = 1.5
    c.setLineDash(leg.focused && !leg.held ? [] : [3, 4])
    c.strokeStyle = leg.color
    c.stroke()
  }
  c.setLineDash([])
  for (const { leg, x, y } of pins) badge(c, leg, x, y, 9)
  c.restore()
}

type Block = { left: number; top: number; right: number; bottom: number }

// Move the badge, never the world point. Prefer the nearest clear
// position beside a person or instrument and leave the arrow at its
// actual bearing. The second badge also avoids the first one.
function clearPosition(x: number, y: number, half: number, w: number, top: number, bottom: number, blocks: Block[], prior?: Point) {
  const room = (u: number, v: number) => u >= half + 8 && u <= w - half - 8 && v >= top && v <= bottom &&
    !blocks.some(b => u + half + 5 > b.left && u - half - 5 < b.right && v + 18 > b.top && v - 18 < b.bottom)
  if (room(x, y)) return { x, y }
  let best = Infinity, place = { x, y }
  function tryAt(u: number, v: number) {
    // Prefer the same side of an obstruction when two choices are
    // nearly tied, particularly when both jobs lie straight ahead.
    const cost = (u - x) ** 2 + (v - y) ** 2 + (prior ? .35 * ((u - prior.x) ** 2 + (v - prior.y) ** 2) : 0)
    if (cost >= best || !room(u, v)) return
    best = cost
    place = { x: u, y: v }
  }
  for (const b of blocks) {
    for (const u of [x, b.right + half + 6, b.left - half - 6]) {
      tryAt(u, y)
      tryAt(u, b.top - 19)
      tryAt(u, b.bottom + 19)
    }
  }
  return place
}

export function sharedPoint([a, b]: Objectives) {
  const p = a.point, q = b.point
  return !a.directionOnly && !b.directionOnly && Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < .25
}

// Presentation only. Follow the letter, whose offset changes when
// the range pill collapses into a pin. Never filter the arrow bearing
// or the world end of the leader.
type Pin = Point & { time: number; index: number; close: boolean; half: number }
const flightPins = new WeakMap<Flight, Partial<Record<Objective['slot'], Pin>>>()

// A shared pad or river crossing gets one bearing with two letters.
// The instant the next actions diverge they each get their own leader.
export function jobPointers(c: CanvasRenderingContext2D, f: Flight, v: View, routes: Objectives, header: number, panel?: Block) {
  const { w, h } = v
  const seated = f.pilot.mode === 'seated'
  const observer = seated ? f : f.pilot
  const compass = seated && w >= 870 && h >= 490
  const compact = w < 660 || h < 450
  const shared = sharedPoint(routes)
  const span = (compact ? 43 : 49) + (shared ? 11 : 0)
  let pins = flightPins.get(f)
  if (!seated) flightPins.delete(f)
  else if (!pins) flightPins.set(f, pins = {})
  const top = panel ? (compact ? 56 : 80) : Math.min(header + 22, h * .43)
  const bottom = h - (seated ? w < 540 && h >= 570 ? 260 : compact ? 117 : 154 : f.pilot.mode === 'driving' ? 90 : 69)
  if (w < 200 || bottom - top < 44) return
  const blocks: Block[] = []
  if (panel) blocks.push(panel)
  if (compass) blocks.push({ left: 0, top: h - 158, right: 162, bottom: h })
  const corner = finderPlace(w, h, seated)
  blocks.push({ left: corner.x - 98, top: corner.y - corner.half, right: corner.x + 98, bottom: corner.y + corner.half })
  const body = v.project(observer.x, observer.y, observer.z + 1.45)
  const feet = v.project(observer.x, observer.y, observer.z)
  blocks.push(seated ?
    { left: body.x - 47, right: body.x + 155, top: body.y - 43, bottom: body.y + 47 } :
    { left: body.x - 32, right: body.x + 32, top: body.y - 32, bottom: feet.y + 12 })
  c.save()
  for (const leg of routes) {
    if (shared && !leg.focused) continue
    const { point: p, directionOnly, color } = leg
    if (p.mapOnly) continue
    if (f.rooms?.cut && !f.rooms.contains(p.x, p.y, p.z)) continue
    const dx = p.x - observer.x, dy = p.y - observer.y
    const pos = v.project(p.x, p.y, p.z + (seated ? 1 : 2))
    const last = seated && pins?.[leg.slot]
    const prior = last && last.index === leg.index && f.time >= last.time && f.time - last.time < .3 ? last : undefined
    const margin = prior?.close === false ? 12 : 0
    // Leave room to expand the range to the right of the letter.
    const right = seated ? 2 * span - 6 : 24
    const close = !directionOnly && pos.x > 24 + margin && pos.x < w - right - margin &&
      pos.y > top + 21 + margin && pos.y < bottom + 21 - margin
    const vector = v.groundVector(dx, dy)
    const angle = Math.atan2(vector.y, vector.x)
    let x = pos.x, y = pos.y - 21
    const half = close ? shared ? 25 : 14 : span
    if (!close) {
      const ox = w / 2, oy = clamp(h * .48, top + 1, bottom - 1)
      // Clip the projected landing site to the display. A ground
      // bearing alone can be on the opposite edge during a flyover.
      const projected = seated && !directionOnly
      const ux = projected ? x - ox : Math.cos(angle), uy = projected ? y - oy : Math.sin(angle)
      const length = Math.min((ox - half - 15) / Math.abs(ux), (uy > 0 ? bottom - oy : oy - top) / Math.abs(uy), projected ? 1 : Infinity)
      x = ox + length * ux
      // Floating point roundoff at the upper edge mustn't make the
      // collision check treat alternate frames as out of bounds.
      y = clamp(oy + length * uy, top, bottom)
    }
    const place = clearPosition(x, y, half, w, top, bottom, blocks, prior)
    x = place.x
    y = place.y
    blocks.push({ left: x - half, right: x + half, top: y - 14, bottom: y + 14 })
    if (seated && pins) {
      if (prior) {
        const dt = f.time - prior.time
        const from = prior.x + half - prior.half
        const distance = Math.hypot(x - from, y - prior.y)
        const blend = Math.min(1 - Math.exp(-18 * dt), 1.5 * h * dt / Math.max(1, distance))
        x = clamp(from + (x - from) * blend, half + 8, w - half - 8)
        y = clamp(prior.y + (y - prior.y) * blend, top, bottom)
      }
      pins[leg.slot] = { x, y, half, time: f.time, index: leg.index, close }
    }
    c.globalAlpha = leg.held ? .77 : 1
    if (close) {
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(pos.x, pos.y)
      c.strokeStyle = ink
      c.lineWidth = 4
      c.stroke()
      c.strokeStyle = color
      c.lineWidth = 2
      c.stroke()
      if (shared) {
        badge(c, routes[0], x - 12, y, 11)
        badge(c, routes[1], x + 12, y, 11)
      } else badge(c, leg, x, y, 11)
    } else {
      c.fillStyle = '#092321ee'
      c.beginPath()
      c.roundRect(x - span, y - 14, 2 * span, 28, 14)
      c.fill()
      if (leg.focused && !leg.held) {
        c.lineWidth = 1
        c.strokeStyle = color
        c.stroke()
      }
      badge(c, shared ? routes[0] : leg, x - span + 14, y, 10)
      if (shared) badge(c, routes[1], x - span + 36, y, 10)
      c.fillStyle = color
      c.font = '700 ' + (compact ? 10 : 12) + 'px system-ui, sans-serif'
      c.fillText(missionRange(leg, observer), x + (shared ? 14 : 3), y + .5, 2 * span - (shared ? 73 : 51))
      c.save()
      c.translate(x + span - 12, y)
      c.rotate(angle)
      c.beginPath()
      c.moveTo(7, 0)
      c.lineTo(-5, -5)
      c.lineTo(-2, 0)
      c.lineTo(-5, 5)
      c.fill()
      c.restore()
    }
  }
  c.restore()
}
