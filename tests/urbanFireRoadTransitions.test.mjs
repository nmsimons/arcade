import test from 'node:test'
import assert from 'node:assert/strict'
import { streets } from '../src/games/urbanFire/crossing/streets.ts'
import { createMesh } from '../src/games/urbanFire/crossing/mesh.ts'
import { createGround } from '../src/games/urbanFire/crossing/ground.ts'
import { excavate } from '../src/games/urbanFire/crossing/craters.ts'
import { createTireEffects, stepTireEffects } from '../src/games/urbanFire/tireEffects.ts'
import { readLayout, writeLayout } from '../src/games/urbanFire/crossing/studio/layout.ts'
import { createRegion } from '../src/games/urbanFire/crossing/region.ts'

const empty = { shells: [], rubble: [], rough: [] }
const xy = (x, y) => ({ x: x + 500, y: y + 500 })
const vertical = [500, 200, 500, 800, 80]

function junction(first, dirt, shells = [], bothDirt = false) {
  const lines = [first, dirt]
  const loose = new Set(bothDirt ? lines : [dirt])
  const mesh = createMesh()
  streets(mesh, lines, loose)
  const batches = excavate(mesh.finish(), shells)
  const ground = createGround(lines, [], empty, loose)
  // Read the visible triangle at the tire patch, including interpolated
  // material data. A buried ribbon of dirt shouldn't count as an opening.
  function surface(dx, dy) {
    const { x, y } = xy(dx, dy)
    let top
    for (const { vertices: v } of batches)
      for (let i = 0; i < v.length; i += 21) {
        if (top && top.z >= v[i + 2]) continue
        const ax = v[i + 7] - v[i],
          ay = v[i + 8] - v[i + 1],
          bx = v[i + 14] - v[i],
          by = v[i + 15] - v[i + 1]
        const det = ax * by - ay * bx
        if (!det) continue
        const u = ((x - v[i]) * by - (y - v[i + 1]) * bx) / det,
          w = ((y - v[i + 1]) * ax - (x - v[i]) * ay) / det
        if (u < -1e-8 || w < -1e-8 || u + w > 1 + 1e-8) continue
        const channel = (k) => Math.round(255 * ((1 - u - w) * v[i + k] + u * v[i + k + 7] + w * v[i + k + 14]))
        top = {
          z: v[i + 2],
          material: v[i + 6],
          across: channel(3) - 128,
          blend: channel(5),
          color: (channel(3) << 16) | (channel(4) << 8) | channel(5),
        }
      }
    return top
  }
  return { ground, surface }
}

test('perpendicular T flares only on the entering side and blends both tracks into the street', () => {
  for (const width of [40, 60, 104]) {
    const { ground, surface } = junction(vertical, [500, 500, 850, 500, width])
    for (const side of [-1, 1]) {
      const y = side * (width / 2 + 5)
      assert.equal(surface(45, y).material, 7)
      assert.ok(ground.sample(xy(45, y)).loose)
      assert.ok(ground.sample(xy(45, y + side * 18)).height > 3)
      assert.equal(surface(-33.3, y).color, 0x79807a)
      assert.ok(ground.sample(xy(-45, y)).height > 3)
      const wheel = side * 11
      const strip = [40, 45, 50, 55, 60, 70, 90].map((x) => surface(x, wheel))
      assert.ok(strip.every((p) => p.material === 7))
      assert.ok(strip.every((p, i) => !i || p.blend > strip[i - 1].blend))
      assert.equal(strip.at(-1).blend, 255)
      assert.equal(Math.abs(strip.at(-1).across), 11)
      assert.ok(ground.paved(xy(40, wheel)))
      for (let x = 41; x <= 70; x++) {
        const sample = ground.sample(xy(x, wheel))
        assert.ok(sample.loose && Math.abs(sample.height) < 1)
        assert.ok(sample.roughness >= ground.sample(xy(x - 1, wheel)).roughness)
      }
    }
  }
})

test('mixed right-angle elbows fill the outside turn without a floating edge stripe or a curb across the lane', () => {
  for (const sign of [-1, 1]) {
    const { ground, surface } = junction([500, 200, 500, 500, 78], [500, 500, 500 + sign * 300, 500, 60])
    assert.ok(ground.paved(xy(-sign * 19, 15)))
    assert.equal(surface(-sign * 19, 15).color, 0x374447)
    assert.ok(!ground.paved(xy(-sign * 38, 29)))
    for (const y of [-11, 11])
      for (let x = 0; x <= 90; x++) {
        const point = xy(sign * x, y)
        const tile = surface(sign * x, y)
        assert.ok(tile && (tile.material === 7 || tile.color === 0x374447))
        assert.ok(ground.paved(point) || ground.sample(point).loose)
        assert.ok(Math.abs(ground.sample(point).height) < 1)
      }
  }
})

test('a dirt cross keeps pavement continuous, throws dust off it and leaves rubber only on asphalt', () => {
  const { ground, surface } = junction(vertical, [150, 500, 850, 500, 56])
  const effects = createTireEffects()
  for (let x = -120; x <= 120; x += 2) {
    const pos = xy(x, 0)
    stepTireEffects(effects, { state: 'active', angle: Math.PI / 2, pos }, 1 / 60, ground)
    if (Math.abs(x) < 32) assert.equal(surface(x, 0).color, 0x374447)
    if (Math.abs(x) > 40) assert.equal(surface(x, 0).material, 7)
    assert.equal(ground.paved(pos), Math.abs(x) <= 40)
    assert.ok(effects.dust.every((p) => ground.sample(p).loose))
  }
  assert.ok(effects.dust.length && effects.marks.length)
  assert.ok(effects.marks.every((m) => ground.paved(m.from) && ground.paved(m.to)))
})

test('a curved dirt approach matches the Studio round trip and keeps its wear across a crater cut', () => {
  const curve = [500, 500, 870, 650, 60, 690, 520]
  const { ground, surface } = junction(vertical, curve)
  const draft = writeLayout(readLayout({ roads: [vertical, curve], dirtRoads: [1], streetParking: [], frontages: [] }))
  const region = createRegion({ ...draft, ...empty })
  for (let x = 20; x < 120; x += 3) {
    const pos = xy(x, 0.15 * x)
    assert.deepEqual(ground.sample(pos), region.sample(pos))
    if (x > 40) assert.equal(surface(x, 0.15 * x).material, 7)
  }
  const cut = junction(vertical, [500, 500, 850, 500, 60], [[620, 500, 20]])
  assert.equal(cut.surface(120, 0), undefined)
  for (const y of [-11, 0, 11]) assert.equal(Math.abs(cut.surface(180, y).across), Math.abs(y))
})

test('both worn paths steer into the asphalt before the edge, in either turn direction', () => {
  for (const sign of [-1, 1]) {
    const { surface } = junction([500, 200, 500, 500, 78], [500, 500, 500 + sign * 300, 500, 60])
    // Follow both wheels from the straight lane through the curb opening
    // and a little way onto the tar. The inner tire describes a tighter arc.
    for (const offset of [-11, 11]) {
      for (const x of [94, 80, 65, 50, 39, 31, 26]) {
        const y = 87 - Math.sqrt((87 - offset) ** 2 - Math.max(0, 87 - x) ** 2)
        const hit = surface(sign * x, -y)
        assert.equal(hit.material, 7)
        assert.ok(Math.abs(hit.across - offset) < 1.5)
      }
    }
    assert.ok(Math.abs(surface(sign * 39, -11).across) < 5, 'no old straight rut under the curved path')
  }
})

test('a dirt corner carries two continuous concentric ruts and loose ground through the full turn', () => {
  const { surface, ground } = junction([500, 200, 500, 500, 60], [500, 500, 800, 500, 60], [], true)
  for (const wheel of [-11, 11]) {
    for (let i = 0; i <= 32; i++) {
      const angle = (i * Math.PI) / 64
      const x = 46.5 - (46.5 + wheel) * Math.sin(angle)
      const y = 46.5 - (46.5 + wheel) * Math.cos(angle)
      const hit = surface(x, -y)
      assert.equal(hit.material, 7)
      assert.ok(Math.abs(Math.abs(hit.across) - 11) < 1)
      assert.ok(ground.sample(xy(x, -y)).loose)
    }
  }
  assert.equal(surface(-24, 24), undefined)
  assert.ok(!ground.sample(xy(-24, 24)).loose)
})
