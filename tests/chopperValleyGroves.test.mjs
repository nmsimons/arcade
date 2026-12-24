import assert from 'node:assert/strict'
import test from 'node:test'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { trees, pads, ground, insideField, alongPath } from '../src/games/chopperValley/valley.ts'
import { bakeSurface } from '../src/games/chopperValley/surface.ts'
import { plantPlot } from '../src/games/chopperValley/meadow.ts'
import { waterLevel } from '../src/games/chopperValley/lake.ts'
import { verge } from '../src/games/chopperValley/roadSurface.ts'
import { crownMargin, forestPatches, groveStream } from '../src/games/chopperValley/groveStream.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { foreground } from '../src/games/chopperValley/foreground.ts'
import { treeMesh } from '../src/games/chopperValley/geometry.ts'
import { inFrame, objectFades, panMargin } from '../src/games/chopperValley/visibility.ts'
import { airfield, grove } from '../src/games/chopperValley/airfield.ts'

test('broadleaf crowns keep their undersides when the renderer skips the back faces', () => {
  const shape = treeMesh(2).data
  const edges = new Set()
  // Every boundary on the canopy must be shared by an opposite winding.
  for (let i = 0; i < shape.length; i += 15) {
    if (shape[i + 4] !== 100) continue
    const triangle = [i, i + 5, i + 10].map(j => shape.slice(j, j + 3).join(','))
    for (let j = 0; j < 3; j++) {
      const edge = triangle[j] + '>' + triangle[(j + 1) % 3]
      assert.equal(edges.has(edge), false, 'repeated face along ' + edge)
      edges.add(edge)
    }
  }
  assert.ok(edges.size)
  for (const edge of edges) {
    const [a, b] = edge.split('>')
    assert.ok(edges.has(b + '>' + a), 'exposed edge at ' + edge)
  }
})

test('Blackwood patch rejection preserves every crown and shadow during pans, climbs and survey views', () => {
  const f = initialFlight()
  const visible = forestPatches(trees)
  let rejected = 0, checked = 0
  for (const [x, y, z, pitch, overhead] of [
    [6, 8, 2, 35, 0], [75, 115, 57, 18, 0], [730, -5, 23, 5, 0],
    [941, 52, 220, 9, 0], [95, -12, 170, 45, 1],
  ]) {
    Object.assign(f, { x, y, z, grounded: false })
    for (let i = 0; i < 8; i++) {
      const look = { rotation: i * .79, tilt: 0, elevation: pitch * Math.PI / 180 }
      const v = framing(f, .45, 1440, 900, false, false, 0, 0, overhead, undefined, look)
      const patches = new Set(visible(v).flat())
      rejected += trees.length - patches.size
      for (const t of trees) {
        if (!inFrame(v, t.x, t.y, t.z + t.h * .5, crownMargin(t.h), panMargin)) continue
        assert.ok(patches.has(t), 'missing tree at ' + [t.x, t.y])
        checked++
      }
    }
  }
  assert.ok(checked > 1000 && rejected > trees.length)
})

test('a return to the same meadow restores the exact plants and keeps landing and driving surfaces clear', () => {
  const marks = bakeSurface()
  let blades = 0, flowers = 0
  for (const [i, j] of [[0, 0], [-1, -1], [6, 12], [1, 19], [17, 7], [10, 3], [24, -12]]) {
    const tuft = plantPlot(marks, i, j)
    assert.deepEqual(plantPlot(marks, i, j), tuft)
    for (let k = 0; k < tuft.length; k += 6) {
      const [x, y, z, scale, , bloom] = tuft.subarray(k, k + 6)
      assert.ok(scale < 0 && Math.abs(z - ground(x, y)) < .002)
      assert.ok(z > waterLevel(x) && verge(x, y) > .57)
      assert.ok(!insideField(x, y, .07) && !alongPath(x, y))
      assert.ok(pads.every(p => Math.hypot(x - p.x, y - p.y) >= 7.99))
      blades++
      if (bloom) flowers++
    }
  }
  assert.ok(blades > 100 && flowers > 0)
})

function horizon(rotation = 0, elevation = Math.PI / 36) {
  const f = Object.assign(initialFlight(airfield), { z: 320, grounded: false })
  return framing(f, 0, 1440, 900, false, false, 0, 0, 0, undefined, { rotation, tilt: 0, elevation })
}

test('the high horizon survives repeat scans, a turn and a return to the same view', () => {
  let loads = 0
  const stream = groveStream(() => { loads++; return [] })
  function scan(v) {
    const patch = stream(v)
    const reach = Math.ceil((v.radius + 32) / 48)
    const before = loads
    for (let i = -reach; i <= reach; i++)
      for (let j = -reach; j <= reach; j++) patch(i, j)
    return loads - before
  }
  // At 5° the sky caps streaming. With the 30 m zoom limit, this angle
  // still intersects the distant valley floor and spans over 2,200 patches.
  const pitch = 0.28
  const v = horizon(0, pitch)
  const first = scan(v)
  assert.ok(first > 2200 && first < 25921, 'exercise a view larger than the old cache and reject offscreen patches')
  assert.equal(scan(v), 0)
  assert.ok(scan(horizon(0.1, pitch)) < first / 4)
  assert.equal(scan(v), 0)
  for (let i = 0; i < 80; i++) stream(v)
  assert.equal(scan(v), first, 'unseen patches eventually expire')
})

test('a single view larger than the eviction budget still stays resident', () => {
  const v = { ...horizon(), overhead: 1, sin: 1, cos: 0, zoom: 0.1 }
  let loads = 0
  const stream = groveStream(() => { loads++; return [] })
  for (let frame = 0; frame < 3; frame++) {
    const patch = stream(v)
    for (let i = -48; i < 48; i++)
      for (let j = -48; j < 48; j++) patch(i, j)
    assert.equal(loads, 96 * 96)
  }
})

test('patch rejection keeps every visible crown at the edges of a free look', () => {
  const stream = groveStream(() => [])
  for (const v of [horizon(), horizon(0.78), horizon(-2.47)]) {
    const patch = stream(v)
    for (let i = -80; i <= 80; i++)
      for (let j = -80; j <= 80; j++) {
        if (patch(i, j)) continue
        for (const dx of [0, 48])
          for (const dy of [0, 48])
            for (const z of [0, 200, 404])
              assert.equal(inFrame(v, i * 48 + dx, j * 48 + dy, z, 15), false)
      }
  }
})

test('Kestrel trees inside the flight boundary are available for contact at the trunk', () => {
  let count = 0
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
    for (const tree of grove(i, j)) {
      if (Math.max(Math.abs(tree.x), Math.abs(tree.y)) > airfield.boundary) continue
      assert.ok(airfield.nearbyTrees(tree.x, tree.y).includes(tree))
      count++
    }
  }
  assert.ok(count > 0)
})

test('a leaf grazing the helmet leaves a clear pilot and the tree alone', () => {
  const f = initialFlight()
  Object.assign(f.pilot, { mode: 'walking', x: 0, y: 0, z: 0, focus: 1 })
  const v = framing(f, 0, 900, 510, false, false, 0, -.6)
  const pilot = { torsoEnd: 3, chest: [0, 0, 1], head: [0, 0, 1.6] }
  const tree = { x: 0, y: 0, z: 0, h: 8, kind: 1 }
  function covered(bottom, hidden = false) {
    const blockers = foreground()
    blockers.begin(f, v, pilot, 'walking', hidden)
    // The head ray hits the triangle at about 1.72 m and the chest
    // ray at 1.17 m. Lower its edge to screen both at once.
    const leaf = new Float32Array([-.6, 1, bottom, 0, 0, .6, 1, bottom, 0, 0, 0, 1, 2, 0, 0])
    blockers.tree(tree, leaf)
    blockers.finish()
    return blockers.covered.has(tree)
  }
  assert.equal(covered(1.5), false)
  assert.equal(covered(1.5, true), true)
  assert.equal(covered(1), true)
})

test('a wide turn past the dam pine and a pier clears the cab before either crosses it', () => {
  const crown = trees.find(t => Math.hypot(t.x + 711.851, t.y - 37.337) < .01)
  assert.ok(crown)
  const mesh = new Float32Array(treeMesh(crown.kind).data)
  const pier = {
    key: {}, x: -705, y: 31, z: 3, radius: 3.7, first: 0, end: 6,
    xyz: new Float32Array([-705,29,0, -705,33,0, -705,33,6, -705,29,0, -705,33,6, -705,29,6]),
  }
  for (const [obstacle, angle] of [[crown, 115 * Math.PI / 72], [pier.key, 1.5 * Math.PI]]) {
    for (const hz of [30, 60, 120]) {
      const f = initialFlight(), blockers = foreground(), fades = objectFades()
      const pose = { x: -690, y: 31, z: 0, yaw: Math.PI / 2 }
      Object.assign(f.truck, { ...pose, c: 0, s: 1, ready: true, blend: 1, speed: 13, pace: 13, lead: 13 })
      Object.assign(f.pilot, { ...pose, mode: 'driving', focus: 1 })
      let opacity = 1
      for (let i = -hz / 2; i <= hz / 2; i++) {
        f.time = 42 + i / hz
        const v = framing(f, 0, 1280, 800, true, false, angle + 2.62 * i / hz, 0)
        blockers.begin(f, v, {}, 'driving', false)
        if (obstacle === crown) blockers.tree(crown, mesh)
        else blockers.scan([pier])
        fades.begin(f.time, f.time)
        fades.update(blockers.covered, blockers.near, blockers.finish(), blockers.crossings)
        const next = fades.opacity.get(obstacle) ?? 1
        assert.ok(Math.abs(next - opacity) <= 8 / hz, 'continuous visibility through the turn at ' + hz + ' Hz')
        if (!i) assert.ok(next < .35, 'clear view of the cab')
        opacity = next
      }
      assert.equal(opacity, 1)
    }
  }
})

test('a low orbit eases a passing tree before it covers the aircraft', () => {
  for (const hz of [30, 60, 120]) {
    const f = initialFlight(), blockers = foreground(), fades = objectFades()
    Object.assign(f, { x: 20.1, y: 213, z: 3.25, grounded: false })
    const crown = { x: 28.61, y: 237.46, z: 0, h: 11, kind: 1 }
    const mesh = new Float32Array(treeMesh(crown.kind).data)
    let opacity = 1
    for (let i = 0; i < .7 * hz; i++) {
      f.time = i / hz
      const look = { rotation: 0, tilt: 0, elevation: 8 * Math.PI / 180 }
      const v = framing(f, 0, 1920, 1080, false, false, 1.63 * f.time, 0, 0, undefined, look)
      blockers.begin(f, v, {}, 'seated', false)
      blockers.tree(crown, mesh)
      fades.begin(f.time, f.time)
      fades.update(blockers.covered, blockers.near, blockers.finish(), blockers.crossings)
      const next = fades.opacity.get(crown) ?? 1
      assert.ok(Math.abs(next - opacity) <= 8 / hz, 'unbroken fade at ' + f.time)
      if (Math.abs(f.time - .2) < .005) assert.ok(next < .34, 'clear view of the cabin')
      opacity = next
    }
    assert.equal(opacity, 1)
  }
})
