import assert from 'node:assert/strict'
import test from 'node:test'
import { stripShadows, thingShadows } from '../src/games/jumping/world3d/strips3d.ts'

// The strips as first written, with a polygon list for each piece: the allocation-free versions must give exactly these vertices.
const THING_SHADOW_GROW = 1.5, THIN_SHADOW_LENGTH = 22
function fan(polygon, rect, out) {
  let left = true, right = true, above = true, below = true
  for (const [x, y] of polygon) { left &&= x < rect.x; right &&= x > rect.x + rect.w; above &&= y < rect.y; below &&= y > rect.y + rect.h }
  if (left || right || above || below) return
  const [x0, y0] = polygon[0]
  for (let i = 1; i < polygon.length - 1; i++) out.push(x0 - rect.x, y0 - rect.y, polygon[i][0] - rect.x, polygon[i][1] - rect.y, polygon[i + 1][0] - rect.x, polygon[i + 1][1] - rect.y)
}
function referenceStrips(bodies, away, farthest, rect, out, longest = Infinity) {
  for (const body of bodies) {
    const points = body.points
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const [x, y] of points) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
    const reach = Math.min(farthest, longest * Math.max(x1 - x0, y1 - y0))
    if (x1 + reach < rect.x || y1 + reach < rect.y || x0 - reach > rect.x + rect.w || y0 - reach > rect.y + rect.h) continue
    const cast = points.map(([x, y]) => { const [ux, uy] = away(x, y); return [x + ux * reach, y + uy * reach] })
    for (let i = 0; i < points.length; i++) { const j = (i + 1) % points.length; fan([points[i], points[j], cast[j], cast[i]], rect, out) }
    fan(points, rect, out)
  }
}
function referenceThings(bodies, away, farthest, rect, out, longest = Infinity) {
  for (const body of bodies) {
    const points = body.points
    let cx = 0, cy = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const [x, y] of points) { cx += x / points.length; cy += y / points.length; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
    const reach = Math.min(farthest, longest * Math.max(x1 - x0, y1 - y0))
    const grown = p => {
      if (body.thin) return p
      const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1
      return [p[0] + dx / l * THING_SHADOW_GROW, p[1] + dy / l * THING_SHADOW_GROW]
    }
    const length = body.thin ? Math.min(reach, THIN_SHADOW_LENGTH) : reach
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
      let nx = b[1] - a[1], ny = a[0] - b[0]
      if (nx * (mx - cx) + ny * (my - cy) < 0) { nx = -nx; ny = -ny }
      const [ux, uy] = away(mx, my)
      if (nx * ux + ny * uy <= 0) continue
      const [ax, ay] = away(a[0], a[1]), [bx, by] = away(b[0], b[1]), ga = grown(a), gb = grown(b)
      fan([ga, gb, [gb[0] + bx * length, gb[1] + by * length], [ga[0] + ax * length, ga[1] + ay * length]], rect, out)
    }
  }
}

// A small seeded generator, so the bodies are the same every run.
const random = (seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)(7)
const body = () => {
  const x = random() * 900 - 100, y = random() * 700 - 100, w = 4 + random() * 60, h = 4 + random() * 60, turn = random() * Math.PI
  const c = Math.cos(turn), s = Math.sin(turn)
  const points = [[0, 0], [w, 0], [w, h], [0, h]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c])
  return { points, opacity: random() < .5 ? 1 : .6, thin: random() < .3 }
}

test("loose things' strips and the shadows they cast on each other are the same triangles, whichever way the light's direction is handed back", () => {
  const bodies = Array.from({ length: 60 }, body), rect = { x: 0, y: 0, w: 640, h: 480 }
  const lamp = { x: 320, y: -40 }
  // A fresh pair each call, as the field's builders give, and one array reused, as the frame's strips now give.
  const fresh = (x, y) => { const dx = x - lamp.x, dy = y - lamp.y, l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l] }
  const kept = [0, 0], reused = (x, y) => { const dx = x - lamp.x, dy = y - lamp.y, l = Math.hypot(dx, dy) || 1; kept[0] = dx / l; kept[1] = dy / l; return kept }
  for (const [farthest, longest] of [[900, Infinity], [900, 2.5], [40, Infinity]]) {
    const expected = []
    referenceStrips(bodies, fresh, farthest, rect, expected, longest)
    const strips = [], runs = stripShadows(bodies, reused, farthest, rect, strips, longest)
    assert.deepEqual(strips, expected)
    assert.equal(runs.reduce((n, run) => n + run.count, 0), strips.length / 2)
    const things = [], expectedThings = []
    referenceThings(bodies, fresh, farthest, rect, expectedThings, longest)
    thingShadows(bodies, reused, farthest, rect, things, longest)
    assert.deepEqual(things, expectedThings)
    assert.ok(expected.length > 0 && expectedThings.length > 0)
  }
})
