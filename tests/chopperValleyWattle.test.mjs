import assert from 'node:assert/strict'
import test from 'node:test'
import { cruiseSpeed, initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { boundary as originalBoundary, pads as originalPads } from '../src/games/chopperValley/valley.ts'
import { buildingMesh, measure } from '../src/games/chopperValley/buildings/models.ts'
import {
  boundary,
  crossings,
  runway,
  lots,
  pads,
  river,
  widths,
  roads,
  fields,
} from '../src/games/chopperValley/wattle/plan.ts'
import {
  survey,
  segments,
  ground,
  terrainHeight,
  nearestRoad,
  fieldAt,
  tileSize,
} from '../src/games/chopperValley/wattle/survey.ts'
import { fixtures, rails, junctions, sample } from '../src/games/chopperValley/wattle/roads.ts'
import { tile } from '../src/games/chopperValley/wattle/scenery.ts'
import { tileStream } from '../src/games/chopperValley/tileStream.ts'
import { eyeView, framing } from '../src/games/chopperValley/view.ts'
import { eyeRange } from '../src/games/chopperValley/visibility.ts'

test('the low walking orbit stops at the skyline and eye-level pans keep distant tiles in view', () => {
  let loads = 0
  const stream = tileStream(
    { createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, deleteBuffer() {} },
    {
      tileSize,
      tile(i, j) {
        loads++
        return { data: [i * tileSize, j * tileSize, 0, 0, 0, (i + 1) * tileSize, (j + 1) * tileSize, 0, 0, 0] }
      },
    },
  )
  const f = initialFlight(survey)
  Object.assign(f.pilot, { mode: 'walking', x: 112, y: 428, focus: 1 })
  const low = framing(f, 0, 1140, 646, false, false, Math.PI, -0.38)
  stream.visible(low)
  assert.ok(loads < 32, 'flat ground should not extend the view by several extra rows')
  for (let i = 0; i < 8; i++) {
    const rotation = i * Math.PI / 4
    for (const v of [
      eyeView(f, { rotation, tilt: 0, blend: 1 }, 1140, 646),
      framing(f, 0, 1140, 646, false, false, rotation, -0.6),
    ]) {
      const tiles = stream.visible(v)
      const x = Math.floor((f.pilot.x - v.s * (eyeRange - 1)) / tileSize)
      const y = Math.floor((f.pilot.y - v.c * (eyeRange - 1)) / tileSize)
      assert.ok(tiles.some((t) => t.i === x && t.j === y))
      const before = loads
      stream.visible(v)
      assert.equal(loads, before)
    }
  }
  stream.dispose()
})

test('three minutes at cruise covers the valley without changing Blackwood', () => {
  assert.equal(originalBoundary, 744)
  assert.equal(originalPads[0].name, 'Riverside')
  assert.equal(initialFlight().region, undefined)
  assert.equal((2 * boundary) / cruiseSpeed, 180)
  const f = {
    ...initialFlight(survey),
    y: boundary - 20,
    grounded: false,
    z: 218,
    vy: -cruiseSpeed,
    lever: 1,
    discPitch: 0.5,
    pitch: 0.5,
  }
  for (let i = 0; i < 10800; i++) step(f, { ...neutral(), forward: 1 })
  assert.ok(!f.crash && !f.stopped)
  assert.ok(f.y <= -boundary + 12 && f.y >= -boundary)
  assert.deepEqual(f.traffic, [])
})
test('the full runway and its shoulders stay clear of the highway into town', () => {
  for (let y = runway.start; y <= runway.start + runway.length; y += 2) {
    for (const x of [runway.x - 20, runway.x, runway.x + 20]) {
      assert.equal(ground(x, y), 0)
      const { d, width } = nearestRoad(x, y)
      assert.ok(d > width / 2 + 3, `road inside airstrip at ${x},${y}`)
    }
  }
})
test('every start clears the rotor and tail, allows exit, and supports takeoff', () => {
  assert.equal(pads.length, 14)
  for (const [i, p] of pads.entries()) {
    assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y)) < boundary - 100, p.name)
    const f = initialFlight(survey, i)
    assert.equal(ground(p.x, p.y), p.z, p.name)
    for (let a = 0; a < 48; a++) {
      const x = p.x + Math.sin(a) * 7.5,
        y = p.y + Math.cos(a) * 7.5
      assert.ok(Math.abs(ground(x, y) - p.z) < 0.01, p.name)
      assert.ok(survey.obstruction(x, y, 0.5) <= p.z, p.name)
    }
    assert.ok(!survey.nearbyTrees(p.x, p.y).some((t) => Math.hypot(p.x - t.x, p.y - t.y) < 10), p.name)
    for (let j = 0; j < 195; j++) step(f, { ...neutral(), interact: j === 1 })
    assert.equal(f.pilot.mode, 'walking', p.name)
    assert.equal(f.pilot.z, p.z, p.name)
    assert.ok(f.grounded && !f.crash, p.name)
    const departure = initialFlight(survey, i)
    for (let j = 0; j < 160; j++) step(departure, { ...neutral(), lever: 1 })
    assert.ok(!departure.crash && departure.z > p.z + 4, p.name)
  }
})
test('building plots are level, clear of fields and off the carriageway', () => {
  for (const l of lots) {
    const b = measure(buildingMesh(l.id))
    for (const a of [b.left, 0, b.right])
      for (const d of [b.front, 0, b.back]) {
        const x = l.x + (l.turn ? -a : a),
          y = l.y + (l.turn ? -d : d),
          r = nearestRoad(x, y)
        assert.ok(Math.abs(terrainHeight(x, y) - l.z) < 0.06, l.id)
        assert.ok(r.d > r.width / 2, l.id)
        assert.equal(fieldAt(x, y), -1, l.id)
      }
  }
  for (const [x, y, w, d] of fields)
    for (let a = 0; a <= w; a += 12)
      for (let b = 0; b <= d; b += 12) {
        assert.ok(Math.abs(terrainHeight(x + a, y + b)) < 0.06, 'field slope ' + x + ' ' + y)
        assert.ok(nearestRoad(x + a, y + b).d > 4.2, 'road through field ' + x + ' ' + y)
      }
})
test('routes connect, stay above water across their width and have usable grades', () => {
  // Include through intersections as well as T junctions.
  const spans = roads.map((r) => segments.filter((s) => r.points.includes(s.a)))
  function meets(a, b) {
    const dx = b.a[0] - a.a[0],
      dy = b.a[1] - a.a[1]
    const det = a.dx * b.dy - a.dy * b.dx
    if (Math.abs(det) < 1e-7)
      return [a.a, a.b].some(([x, y]) => [b.a, b.b].some(([u, v]) => Math.hypot(x - u, y - v) < 0.01))
    const inside = (t) => t >= -1e-7 && t <= 1.0000001
    return inside((dx * b.dy - dy * b.dx) / det) && inside((dx * a.dy - dy * a.dx) / det)
  }
  const connected = new Set([roads[0]])
  for (const r of connected)
    for (const [i, other] of roads.entries()) {
      if (!connected.has(other) && spans[roads.indexOf(r)].some((a) => spans[i].some((b) => meets(a, b))))
        connected.add(other)
    }
  assert.deepEqual(
    roads.filter((r) => !connected.has(r)).map((r) => r.name),
    [],
  )
  for (const { a, b, length, kind, dx, dy } of segments) {
    assert.ok(Math.abs(a[2] - b[2]) / length < (kind === 'trail' ? 0.2 : 0.09))
    for (let d = 0; d < length; d += 2)
      for (const side of [-1, 0, 1]) {
        const w = side * widths[kind] * 0.5,
          x = a[0] + (dx * d - dy * w) / length,
          y = a[1] + (dy * d + dx * w) / length,
          z = a[2] + ((b[2] - a[2]) * d) / length
        assert.ok(Math.abs(ground(x, y) - z) < 0.23, kind + ' at ' + x + ',' + y)
      }
  }
  for (const { x, y } of crossings) {
    assert.equal(ground(x, y), 0)
    assert.equal(ground(river(y + 12), y + 12), -1)
  }
})
test('tile seams and sampled midpoints match the walkable terrain on both sides of zero', () => {
  for (const [i, j] of [
    [-20, -4],
    [0, 0],
    [0, 4],
    [16, 10],
    [-3, -1],
    [5, 19],
  ]) {
    const m = tile(i, j)
    assert.ok(m.data.length % 15 === 0 && m.data.every(Number.isFinite))
    for (let k = 0; k < (tileSize / 8) ** 2 * 30; k += 15) {
      for (const f of [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
        [0.2, 0.3, 0.5],
      ]) {
        const [x, y, z] = [0, 1, 2].map((a) => f.reduce((v, t, b) => v + t * m.data[k + 5 * b + a], 0))
        assert.ok(Math.abs(terrainHeight(x, y) - z) < 1e-5)
      }
    }
  }
})

test('the cattle and their gates match the two working properties', () => {
  const f = initialFlight(survey)
  assert.deepEqual(
    f.wildlife.herds.map((h) => h.cows.length),
    [16, 16],
  )
  for (const { pen, cows } of f.wildlife.herds) {
    const y = pen.north - 2
    assert.equal(survey.obstruction(pen.east - 32, y, 0.25), 0)
    assert.ok(survey.obstruction(pen.east - 45, y, 0.25) > 0.5)
    assert.ok(survey.obstruction(pen.trough, pen.water, 0.25) > 0.5)
    for (const cow of cows) assert.equal(ground(cow.x, cow.y), 0)
  }
  for (const x of [-Number.EPSILON, 0, Number.EPSILON]) assert.equal(terrainHeight(x, x), 0)
})

test('both edges of every bend meet at full width and markings keep their distance along the route', () => {
  for (const [i, s] of segments.entries()) {
    const prev = segments[i - 1]
    if (!s.offset) continue
    assert.equal(s.offset, prev.offset + prev.length)
    for (const w of [-widths[s.kind] / 2, widths[s.kind] / 2]) {
      const [x, y] = sample(prev, prev.length, w)
      const [u, v] = sample(s, 0, w)
      assert.ok(Math.hypot(u - x, v - y) < 1e-6, s.name)
      for (const span of [s, prev]) {
        const distance = ((x - span.a[0]) * span.dy - (y - span.a[1]) * span.dx) / span.length
        assert.ok(Math.abs(distance + w) < 1e-6, s.name)
      }
    }
  }
  const armsAt = (x, y) => junctions.find((j) => Math.hypot(j.x - x, j.y - y) < 1)?.arms.length
  assert.equal(armsAt(90, 610), 4)
  assert.equal(armsAt(426, -1120), 3)
  assert.equal(armsAt(-112, 536), 2)
})

test('roadside posts and guardrails have collision coverage clear of traffic', () => {
  function check(x, y, h) {
    const road = nearestRoad(x, y)
    assert.ok(road.d > road.width / 2 + 0.1, `obstacle in lane at ${x}, ${y}`)
    assert.ok(survey.obstruction(x, y) >= terrainHeight(x, y) + h - 0.001)
  }
  assert.ok(fixtures.some((f) => f.kind === 'giveWay') && rails.length > 0)
  for (const { x, y, height } of fixtures) check(x, y, height)
  for (const { a, b } of rails) check((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.8)
})

test('mountain road triangles follow the same sloped planes as the walking surface', () => {
  let triangles = 0
  const seen = new Set()
  for (const s of segments.filter((s) => s.name === 'Gap Road' && s.a[2] > 35)) {
    const i = Math.floor(s.a[0] / tileSize),
      j = Math.floor(s.a[1] / tileSize)
    if (seen.has(i + ',' + j)) continue
    seen.add(i + ',' + j)
    const m = tile(i, j)
    for (let k = 0; k < m.data.length; k += 15) {
      if (Math.floor(m.data[k + 4]) !== 22) continue
      triangles++
      const [x, y, z] = [0, 1, 2].map((a) => (m.data[k + a] + m.data[k + 5 + a] + m.data[k + 10 + a]) / 3)
      assert.ok(Math.abs(z - terrainHeight(x, y) - 0.042) < 0.0001, `road height at ${x}, ${y}`)
    }
  }
  assert.ok(seen.size > 5 && triangles > 100)
})
