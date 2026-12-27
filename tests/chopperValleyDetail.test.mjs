import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { cascadeJoints, cascadeLevel, castsInto, forestLists, slideStep, treeSlider, treeStrideInstance } from '../src/games/chopperValley/forest.ts'
import { landscape, treeMesh } from '../src/games/chopperValley/geometry.ts'
import { cascadeInner, frameTest, lightTest, liveRuns, meshRuns, rangeList, visitRuns } from '../src/games/chopperValley/runs.ts'
import { sceneryBlocks } from '../src/games/chopperValley/sceneryBlocks.ts'
import { radii } from '../src/games/chopperValley/shadowAtlas.ts'
import { detailLevel, detailLists, jointSizes } from '../src/games/chopperValley/simplify.ts'
import { treeEye, treeLevel, treeLevels, treeModel, treeMorph, treeSize, treeSlide, treeSteps, treeStride } from '../src/games/chopperValley/treeModels.ts'
import { eyeView, framing } from '../src/games/chopperValley/view.ts'
import { inverseFocal } from '../src/games/chopperValley/visibility.ts'
import { waterPlane } from '../src/games/chopperValley/waterMirror.ts'

const species = [0, 1, 2]
// The same sequence on every run.
function dice(seed) {
  return (low, high) => {
    seed = seed + 0x6d2b79f5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return low + (high - low) * ((t ^ t >>> 14) >>> 0) / 2 ** 32
  }
}
const area = p => Math.hypot(
  (p[1][1] - p[0][1]) * (p[2][2] - p[0][2]) - (p[1][2] - p[0][2]) * (p[2][1] - p[0][1]),
  (p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][2] - p[0][2]),
  (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]))
function faces(kind, level, slid = false) {
  const data = treeModel(kind, level), out = [], from = slid ? 5 : 0
  for (let i = 0; i < data.length; i += treeStride * 3) {
    const corners = [0, 1, 2].map(k => Array.from(data.subarray(i + k * treeStride + from, i + k * treeStride + from + 4)))
    if (area(corners) > 1e-6) out.push(corners.flat().map(n => n.toFixed(4)).join(','))
  }
  return out.sort()
}

test('each tree slides exactly onto its next shape, so a swap cannot show', () => {
  for (const kind of species) for (let level = 0; level < treeLevels - 1; level++)
    assert.deepEqual(faces(kind, level, true), faces(kind, level + 1), `species ${kind}, shape ${level}`)
})

test('distant shapes get much cheaper and keep the outline of the species', () => {
  const most = [[63, 26, 12, 4], [63, 26, 12, 4], [188, 75, 35, 8]]
  for (const kind of species) {
    const extent = level => {
      const data = treeModel(kind, level)
      let wide = 0, high = 0
      for (let i = 0; i < data.length; i += treeStride) {
        wide = Math.max(wide, Math.hypot(data[i], data[i + 1]))
        high = Math.max(high, data[i + 2])
      }
      return { wide, high }
    }
    const near = extent(0)
    for (let level = 0; level < treeLevels; level++) {
      assert.ok(treeModel(kind, level).length / treeStride / 3 <= most[kind][level], `species ${kind}, shape ${level}`)
      const { wide, high } = extent(level)
      assert.ok(Math.abs(high / near.high - 1) < .06, `height of species ${kind}, shape ${level}`)
      assert.ok(wide / near.wide > .68 && wide / near.wide < 1.05, `spread of species ${kind}, shape ${level}: ${wide / near.wide}`)
    }
  }
})

test('the shape follows projected size, settles before each swap and never depends on turning', () => {
  for (const kind of species) {
    let level = 0
    for (let size = 120; size > 1; size *= .999) {
      const next = treeLevel(size, kind)
      assert.ok(next === level || next === level + 1)
      if (next > level) {
        assert.ok(treeMorph(size / .999, level, kind) > .9999, 'fully slid at the swap')
        assert.ok(treeMorph(size, next, kind) < .001, 'the next slide has not begun')
        level = next
      }
    }
    assert.equal(level, treeLevels - 1)
    // Slides do not overlap: one starts only after the last has finished.
    for (let i = 1; i < treeSteps[kind].length; i++) assert.ok(treeSteps[kind][i] * treeSlide < treeSteps[kind][i - 1])
  }
  const f = initialFlight()
  Object.assign(f.pilot, { mode: 'walking', x: 0, y: 0, z: 0, focus: 1 })
  stand(f.pilot)
  const sizes = [0, .7, 2.1, -2.6].map(rotation => {
    const v = eyeView(f, { rotation, tilt: .1, blend: 1 }, 960, 540), lens = inverseFocal(v), e = treeEye(v, lens, 1)
    // Put the tree at the same offset from this eye each time.
    return treeSize(e, e.x / lens + 40, e.y / lens - 25, e.z / lens - 1, 8)
  })
  for (const size of sizes) assert.ok(Math.abs(size / sizes[0] - 1) < 1e-9)
  // Twice the art pixels, or twice the zoom, hold the detail twice as far out.
  const v = framing(f, 0, 1920, 1080), lens = inverseFocal(v)
  assert.ok(Math.abs(treeSize(treeEye(v, lens, 1), 90, 40, 0, 8) / treeSize(treeEye(v, lens, .5), 90, 40, 0, 8) - 2) < 1e-9)
})

test('the vertex shader slides by the same formula as the swap', () => {
  const body = treeSlider.match(/return smoothstep\(([^;]*)\);/)[1]
  const slide = new Function('size', 'treeSize', 'smoothstep', `return smoothstep(${body})`)
  const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
  for (const kind of species) for (let level = 0; level < treeLevels; level++) {
    const step = slideStep(kind, level)
    if (!step) continue
    for (let size = step * .98; size < step * 1.6; size += .13)
      assert.ok(Math.abs(slide(size, { y: step }, smoothstep) - treeMorph(size, level, kind)) < 1e-3)
  }
})

test('shadows use fixed shapes, whatever the camera does', () => {
  assert.equal(cascadeLevel.length, radii.length)
  assert.equal(cascadeJoints.length, radii.length)
  // Contact shadows and the first two maps keep every bough and corner.
  assert.deepEqual([...cascadeLevel.slice(0, 2)], [0, 0])
  assert.deepEqual([...cascadeJoints.slice(0, 2)], [-1, -1])
  for (let i = 0; i < radii.length; i++) {
    for (const kind of species) assert.equal(slideStep(kind, cascadeLevel[i], i), 0)
    // A joined corner never moves by more than a texel of the 4K atlas.
    if (cascadeJoints[i] >= 0) assert.ok(jointSizes[cascadeJoints[i]] <= 4 * radii[i] / 4096 + 1e-9)
  }
  for (const kind of species) assert.equal(slideStep(kind, 0, 'close'), 0)
})

test('a caster only skips a wider map that no receiver would consult for it', () => {
  // The shader starts to blend at .67 of a radius. Allow for its filter.
  for (let i = 1; i < radii.length; i++) assert.ok(cascadeInner[i] < radii[i - 1] * .66)
  assert.equal(cascadeInner[0], 0)
  for (let reach = 0; reach < 460; reach += .5) for (const margin of [1, 5, 12]) for (let i = 0; i < radii.length; i++) {
    const needed = reach - margin <= radii[i] && (!i || reach + margin >= radii[i - 1] * .65)
    if (needed) assert.ok(castsInto(i, reach, margin), [i, reach, margin].join())
  }
  const random = dice(5), inner = 30
  const keep = lightTest(10, -20, 48, -.6, .35, inner)
  for (let n = 0; n < 20000; n++) {
    const at = [random(-80, 90), random(-90, 80), random(-10, 40)], d = [random(0, 6), random(0, 6), random(0, 6)]
    if (keep(...at, ...d)) continue
    // Every corner is outside the map, or every corner is well inside the last.
    const reach = [-1, 1].flatMap(a => [-1, 1].flatMap(b => [-1, 1].map(c => {
      const z = at[2] + c * d[2]
      return [at[0] + a * d[0] + .6 * z - 10, at[1] + b * d[1] - .35 * z + 20]
    })))
    const covered = reach.every(([u, v]) => Math.abs(u) < inner && Math.abs(v) < inner)
    const outside = [0, 1].some(k => reach.every(p => p[k] > 48) || reach.every(p => p[k] < -48))
    assert.ok(covered || outside)
  }
})

const corner = (x, y, z, kind = 0, paint = 0x808080) => [x, y, z, paint, kind]
function scatter(random, count, spread, kind) {
  const data = []
  let x, y, z
  for (let i = 0; i < count; i++) {
    // Keep each run of 96 triangles together, like a building or a bank.
    if (i % 96 === 0) [x, y, z] = [random(-spread, spread), random(-spread, spread), random(-2, 25)]
    for (let k = 0; k < 3; k++) data.push(...corner(x + random(-2, 2), y + random(-2, 2), z + random(-2, 2), kind))
  }
  return data
}

test('a pass never loses a triangle that reaches into the frame, and keeps their order', () => {
  const random = dice(11), f = initialFlight()
  const data = scatter(random, 96 * 400, 260, 0), runs = meshRuns(data, 0, data.length / 5), moving = liveRuns(new Float32Array(data))
  let kept = 0, tested = 0
  for (const [x, y, z, pitch, zoom, overhead] of [[0, 0, 0, 35, 0, 0], [40, -60, 30, 5, .8, 0], [-80, 20, 120, 18, 1, 0], [0, 0, 60, 35, .5, .5], [0, 0, 20, 35, 0, 1]])
    for (const angle of [0, 1.1, -2.3]) {
      Object.assign(f, { x, y, z, grounded: false })
      const v = framing(f, zoom, 1920, 1080, false, false, angle, 0, overhead, undefined, { rotation: 0, tilt: 0, elevation: pitch * Math.PI / 180 })
      const lens = inverseFocal(v)
      for (const list of [runs, moving]) {
        const drawn = new Uint8Array(data.length / 5)
        let last = -1
        visitRuns(list, 0, data.length / 5, frameTest(v), (first, count) => {
          assert.ok(first > last && count % 3 === 0 && first % 3 === 0)
          last = first + count - 1
          drawn.fill(1, first, first + count)
        })
        for (let i = 0; i < drawn.length; i += 3) {
          const inside = [0, 1, 2].some(k => {
            const j = (i + k) * 5, [px, py, pz] = [data[j], data[j + 1], data[j + 2]]
            const front = (px - v.centerX) * v.s + (py - v.centerY) * v.c
            if (1 - lens * (front * v.cos + (pz - v.centerZ) * v.sin) <= .02) return false
            const p = v.project(px, py, pz)
            return p.x >= 0 && p.x <= v.w && p.y >= 0 && p.y <= v.h
          })
          if (inside) {
            kept++
            assert.equal(drawn[i], 1, 'triangle ' + i / 3)
          }
        }
        tested += drawn.length / 3
      }
    }
  assert.ok(kept > 500 && kept < tested / 2)
})

test('wind keeps its room around flexible stems, and the placed tunnel backdrop is always drawn', () => {
  const still = meshRuns([...corner(0, 0, 0), ...corner(1, 0, 0), ...corner(0, 1, 0)], 0, 3)
  const stems = meshRuns([...corner(0, 0, 0, 10.9), ...corner(1, 0, 0, 10.9), ...corner(0, 1, 0, 10.9)], 0, 3)
  assert.ok(stems.bounds[3] > still.bounds[3] + 1)
  assert.equal(meshRuns([...corner(0, 0, 0, 29), ...corner(1, 0, 0, 29), ...corner(0, 1, 0, 29)], 0, 3).bounds[3], Infinity)
})

test('everything a ripple can bring into view stays in the reflection', () => {
  const { water } = sceneryBlocks(landscape()), f = initialFlight()
  let seen = 0, culled = 0
  for (const [x, y, z, rotation] of [[3.2, 1.5, 0, .46], [1.55, .63, 0, 2.1], [-1127, -248, 23.72, .42], [1.28, -18.96, .18, 0]]) {
    Object.assign(f.pilot, { mode: 'walking', x, y, z, yaw: -Math.PI / 2 - rotation, focus: 1 })
    stand(f.pilot)
    const v = framing(f, 0, 1920, 1080, false, false, rotation), plane = waterPlane(water, v, x, y, z)
    if (!plane) continue
    const random = dice(23), level = plane.height
    const wet = water.filter(c => c.z === level && c.left < x + 72 && c.right > x - 72 && c.top < y + 72 && c.bottom > y - 72)
    for (let n = 0; n < 30000; n++) {
      // A point on the water in view, and the pixel a ripple makes it sample.
      const c = wet[Math.floor(random(0, wet.length))]
      const at = [random(c.left, c.right), random(c.top, c.bottom)]
      const lens = inverseFocal(v)
      const weight = (px, py, pz, view) => 1 - lens * (((px - view.centerX) * view.s + (py - view.centerY) * view.c) * view.cos + (pz - view.centerZ) * view.sin)
      if (Math.hypot(at[0] - x, at[1] - y) > 70 || weight(...at, level, v) < .05) continue
      const p = v.project(...at, level)
      if (p.x < 0 || p.x > v.w || p.y < 0 || p.y > v.h) continue
      const u = p.x / v.w + random(-.0113, .0113), up = 1 - p.y / v.h + random(-.0844, .0844)
      // Follow that pixel of the mirrored view out to somewhere on the scene.
      const r = plane.reflected, w = random(.1, 6)
      const side = (u - .5) * v.w / v.zoom * w, down = (up - .52) * v.h / v.zoom * w, depth = (1 - w) / lens
      const front = depth * r.cos + down * r.sin, high = depth * r.sin - down * r.cos
      const q = [r.centerX + side * r.c + front * r.s, r.centerY - side * r.s + front * r.c, r.centerZ + high]
      if (q[2] < level) continue
      seen++
      assert.ok(plane.test(...q, .01, .01, .01), `${x},${y} loses ${q.map(k => k.toFixed(1))}`)
    }
    for (let n = 0; n < 2000; n++) if (!plane.test(x + random(-300, 300), y + random(-300, 300), level + random(0, 30), 1, 1, 1)) culled++
    assert.equal(plane.test(x, y, level - 5, 4, 4, 4), false, 'nothing under the surface')
  }
  assert.ok(seen > 5000 && culled > 2000)
})

test('joined corners stay within their distance and thin rails survive', () => {
  const random = dice(41), data = []
  for (let i = 0; i < 900; i++) {
    const [x, y, z] = [random(0, 12), random(0, 12), random(0, 3)]
    for (let k = 0; k < 3; k++) data.push(...corner(x + random(-.1, .1), y + random(-.1, .1), z + random(-.1, .1)))
  }
  // A 30 m wire, a road and the water beside it.
  const wire = [...corner(0, 0, 5), ...corner(30, 0, 5), ...corner(30, 0, 5.02)]
  const road = [...corner(0, 0, 0, 1), ...corner(.1, 0, 0, 1), ...corner(0, .1, 0, 1)]
  data.push(...wire, ...road)
  const { vertices, lists } = detailLists(data, [{ start: 0, end: data.length / 5 }])
  const has = (list, triangle) => {
    for (let i = (list.first - data.length / 5) * 5; i < (list.end - data.length / 5) * 5; i += 15)
      if (triangle.every((n, k) => Math.fround(n) === vertices[i + k])) return true
    return false
  }
  assert.ok(lists[0].some(Boolean))
  for (const list of lists[0]) if (list) {
    assert.ok(list.end - list.first < data.length / 5 * .7)
    assert.ok(has(list, wire), 'wire')
    assert.ok(has(list, road), 'road')
  }
  // Up close every corner is drawn, and a copy may only move one by a fraction of a pixel.
  assert.equal(detailLevel(40), -1)
  let level = -1
  for (let scale = 40; scale > .01; scale *= .97) {
    const next = detailLevel(scale)
    assert.ok(next >= level)
    if (next >= 0) assert.ok(jointSizes[next] * scale < .55)
    level = next
  }
  assert.equal(level, jointSizes.length - 1)
})

test('detail is confined to drawing: placement, contacts and occlusion use the full trees', () => {
  for (const kind of species) {
    const full = treeModel(kind, 0), mesh = treeMesh(kind).data
    assert.equal(mesh.length / 5, full.length / treeStride)
    for (let i = 0; i < mesh.length / 5; i++) for (let k = 0; k < 5; k++)
      assert.equal(Math.fround(mesh[i * 5 + k]), full[i * treeStride + k])
  }
  const drawing = /treeModels|forest\.ts|simplify|runs\.ts/
  for (const file of ['valley', 'flight', 'footwork', 'driving', 'traversal', 'relief', 'paths', 'dogPath', 'rescue']) {
    const source = readFileSync(new URL(`../src/games/chopperValley/${file}.ts`, import.meta.url), 'utf8')
    assert.doesNotMatch(source, drawing, file + '.ts must not depend on drawing detail')
  }
})

test('instance lists grow, pack in order and reuse their memory', () => {
  const lists = forestLists()
  for (let round = 0; round < 2; round++) {
    lists.clear()
    for (let i = 0; i < 300; i++) lists.push('color', 2, 1, i, 1, 2, 3, .5, 7)
    lists.push('reflection', 0, 2, 9, 9, 9, 1)
    lists.push(3, 1, 3, 4, 5, 6, 1)
    const data = lists.pack()
    assert.equal(data.length, 302 * treeStrideInstance)
    const { start, length } = lists.list('color', 2, 1)
    assert.equal(length, 300 * treeStrideInstance)
    for (let i = 0; i < 300; i++) assert.deepEqual([...data.subarray(start + i * 6, start + i * 6 + 6)], [i, 1, 2, 3, .5, 7])
    assert.equal(data[lists.list(3, 1, 3).start], 4)
    assert.equal(lists.list('ridge', 0, 0).length, 0)
  }
})

test('neighbouring ranges merge, and browsers without multi-draw submit the same ones', () => {
  for (const multi of [true, false]) {
    const drawn = [], gl = {
      TRIANGLES: 4, drawArrays: (_, first, count) => drawn.push([first, count]),
      getExtension: () => multi ? { multiDrawArraysWEBGL(_, firsts, a, counts, b, n) { for (let i = 0; i < n; i++) drawn.push([firsts[a + i], counts[b + i]]) } } : null,
    }
    const ranges = rangeList(gl)
    ranges.add(0, 6); ranges.add(6, 3); ranges.add(30, 3)
    ranges.flush(); ranges.flush()
    assert.deepEqual(drawn, [[0, 9], [30, 3]])
    drawn.length = 0
    // A mixed tile interrupts the visit order, but not the dry survey in
    // the buffer. Leave holes in the survey and pass boundaries intact.
    ranges.addDistant(9000, 9)
    ranges.add(12, 3)
    ranges.addDistant(9009, 6)
    ranges.add(15, 6)
    ranges.addDistant(9021, 3)
    ranges.flush()
    ranges.addDistant(9024, 3)
    ranges.flush()
    assert.deepEqual(drawn, [[9000, 15], [12, 9], [9021, 3], [9024, 3]])
    drawn.length = 0
    ranges.addDistant(9000, 3)
    for (let i = 0; i < 600; i++) ranges.add(i * 9, 3)
    ranges.addDistant(9003, 3)
    ranges.flush()
    assert.deepEqual(drawn, [[9000, 3], ...Array.from({ length: 600 }, (_, i) => [i * 9, 3]), [9003, 3]])
  }
})
