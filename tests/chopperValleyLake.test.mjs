import assert from 'node:assert/strict'
import test from 'node:test'
import { initialFlight, neutral, step, clearance } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { LiveMesh, Mesh } from '../src/games/chopperValley/geometry.ts'
import { cottages, dam, lakeDocks, lakePad, moorings, west } from '../src/games/chopperValley/lake.ts'
import { cottageRooms } from '../src/games/chopperValley/lakeBuildings.ts'
import { floorPlan } from '../src/games/chopperValley/buildings/interiors.ts'
import { buildings } from '../src/games/chopperValley/buildings/inventory.ts'
import { ground, pads, terrainHeight } from '../src/games/chopperValley/valley.ts'
import { soleSound } from '../src/games/chopperValley/pilotAudio.ts'
import { tussock } from '../src/games/chopperValley/scenery.ts'
import { swimBlocked, wake } from '../src/games/chopperValley/swim.ts'

function atLake() {
  const f = initialFlight(undefined, pads.indexOf(lakePad), true)
  f.rooms = cottageRooms()
  return f
}

function walking(x, y, yaw) {
  const f = atLake(), p = f.pilot
  Object.assign(p, { mode: 'walking', focus: 1, x, y, z: ground(x, y), yaw })
  stand(p)
  const tick = (dy) => step(f, { ...neutral(), walk: { x: 0, y: dy } })
  return { f, p, t: p.travel, tick }
}

test('the reservoir has a level landing site, submerged reaches, wooded islands and a mountain rim', () => {
  const f = atLake()
  assert.equal(f.x, lakePad.x)
  assert.equal(clearance(f), 0)
  for (let k = 0; k < 72; k++) {
    const a = k * Math.PI / 36
    assert.equal(terrainHeight(f.x + 7.99 * Math.cos(a), f.y + 7.99 * Math.sin(a)), f.z)
  }
  assert.ok(terrainHeight(-1165, -4) > dam.pool + 6)
  for (const [x, y] of [[-840, -30], [-1072, -120], [-1072, 8], [-1250, 138], [-1340, -150]]) {
    assert.ok(terrainHeight(x, y) < dam.pool - 2)
    assert.equal(ground(x, y), dam.pool)
  }
  for (const [x, y] of [[west + 64, -64], [-910, -340], [-1060, 378], [-796, 188]]) {
    assert.ok(terrainHeight(x, y) > dam.pool + 70)
  }
})

test('the helicopter measures clearance to the lake and splashes at the raised waterline', () => {
  const f = Object.assign(initialFlight(), {
    x: -1054, y: 21, z: dam.pool + 0.28, vz: -1.25, lever: 0.53, grounded: false, cushion: 0,
  })
  assert.ok(Math.abs(clearance(f) - 0.28) < 1e-6)
  for (let i = 0; i < 60 && !f.wet; i++) step(f, { ...neutral(), collectiveTarget: 0.48 })
  assert.equal(f.impact?.surface, 'water')
  assert.equal(f.impact.z, dam.pool)
  assert.ok(f.wet && !f.grounded)
})

test('run down each lake dock, swim out and climb back onto the planks in one continuous route', () => {
  for (const d of lakeDocks) {
    const s = Math.sign(d.end - d.shore)
    const { f, p, t, tick } = walking((d.left + d.right) / 2, d.shore - 4 * s, s * Math.PI / 2)
    for (let i = 0; i < 400 && t.mode !== 'swim'; i++) tick(s * 0.7)
    assert.equal(t.mode, 'swim')
    assert.ok((p.y - d.end) * s > 1)
    for (let i = 0; i < 60; i++) tick(s * 0.62)
    assert.ok(p.z > dam.pool - 1.4 && p.z < dam.pool - 0.8)
    const m = new LiveMesh()
    wake(m, p)
    assert.ok(m.length > 0)
    for (let j = 2; j < m.length; j += 5) assert.ok(Math.abs(m.buffer[j] - dam.pool - 0.027) < 1e-5)
    const modes = [t.mode]
    for (let i = 0; i < 300 && t.mode !== 'ground'; i++) {
      const before = p.z
      tick(-s * 0.64)
      if (t.mode !== modes.at(-1)) modes.push(t.mode)
      assert.ok(Math.abs(p.z - before) < 0.13)
    }
    assert.deepEqual(modes, ['swim', 'hang', 'mantle', 'ground'])
    assert.equal(p.z, d.height)
    assert.equal(soleSound(f), 'boards')
  }
  for (const b of moorings) {
    const x = b.x + b.w + 0.73
    assert.ok(swimBlocked({ x, y: b.y }, x - 0.05, b.y))
  }
})

test('both beaches load the boots on the sloping bed before the pilot floats and stands again', () => {
  for (const [x, y, s] of [[-1112, -268, 1], [-1258, 239, -1]]) {
    const { p, t, tick } = walking(x, y, s * Math.PI / 2)
    let dry = 0, deep = Infinity, planted = 0, steps = 0
    const anchors = []
    for (let i = 0; i < 360 && t.mode === 'ground'; i++) {
      const before = p.z
      tick(0.68 * s)
      assert.ok(Math.abs(before - p.z) < 0.08)
      const depth = dam.pool - p.z
      if (depth < 0) dry = Math.max(dry, p.speed)
      if (depth < 0.05 || t.mode !== 'ground') continue
      assert.equal(p.z, terrainHeight(p.x, p.y))
      if (depth > 0.65) deep = Math.min(deep, p.speed)
      steps += t.ripples.filter(r => r.kind === 'step' && r.age === 0).length
      p.feet.forEach((boot, j) => {
        const sole = boot.start ? null : [boot.x, boot.y, boot.z]
        if (sole && anchors[j]) {
          assert.deepEqual(sole, anchors[j])
          assert.equal(boot.z, terrainHeight(boot.x, boot.y))
          planted++
        }
        anchors[j] = sole
      })
    }
    assert.equal(t.mode, 'swim')
    assert.ok(dam.pool - p.z > 1 && dry > 5 && deep > 1.5 && deep < 2.4)
    assert.ok(planted > 40 && steps >= 4 && steps < 16)
    for (let i = 0; i < 43; i++) tick(0.68 * s)
    let returns = 0
    for (let i = 0; i < 380 && p.z <= dam.pool + 1; i++) {
      const before = p.z, mode = t.mode
      tick(-0.75 * s)
      assert.ok(Math.abs(before - p.z) < 0.08)
      if (t.mode !== mode) {
        returns++
        assert.equal(t.mode, 'ground')
        assert.ok(dam.pool - p.z > 0.68 && dam.pool - p.z <= 0.78)
      }
    }
    assert.equal(returns, 1)
    assert.equal(t.mode, 'ground')
    assert.ok(p.z > dam.pool + 1)
    assert.equal(t.ripples.length, 0)
  }
})

test('the breaststroke leaves short-lived ripples behind each pull and kick when changing direction', () => {
  const { p, t, tick } = walking(-1127, -212, Math.PI / 2)
  const strokes = new Set()
  let fastest = 0, coast = Infinity
  for (let i = 0; i < 180; i++) {
    tick(1)
    if (i < 54) continue
    for (const r of t.ripples) strokes.add(r.kind)
    const phase = (t.cycle / (Math.PI * 2)) % 1
    if (phase > 0.61 && phase < 0.81) fastest = Math.max(fastest, p.speed)
    if (phase > 0.92) coast = Math.min(coast, p.speed)
  }
  assert.deepEqual(strokes, new Set(['hands', 'feet']))
  assert.ok(fastest > coast + 0.45)
  const r = t.ripples.at(-1)
  const centre = [r.x, r.y, r.angle]
  for (let i = 0; i < 14; i++) tick(-1)
  assert.ok(t.ripples.includes(r) && Math.abs(r.angle - p.yaw) > 0.5)
  assert.deepEqual([r.x, r.y, r.angle], centre)
  for (let i = 0; i < 120; i++) tick(0)
  const m = new LiveMesh()
  wake(m, p)
  assert.equal(t.mode, 'swim')
  assert.equal(t.ripples.length, 0)
  assert.equal(m.length, 0)
})

test('every lake house has two working entrances and keeps its roof in the flight survey', () => {
  for (const lot of cottages) {
    const plan = floorPlan(lot.id), s = lot.turn ? -1 : 1
    const roof = ground(lot.x, lot.y)
    assert.ok(roof > lot.z + buildings[lot.id].eaves)
    for (const side of [1, -1]) {
      const door = side > 0 ? plan.entry : plan.rear
      const { f, p, tick } = walking(lot.x + door.x * s, lot.y + (door.y + side * 1.8) * s, -s * side * Math.PI / 2)
      for (let i = 0; i < 115 && !f.rooms.name; i++) tick(-s * side * 0.48)
      assert.equal(f.rooms.cut?.lot, lot)
      assert.equal(p.z, lot.z + 0.075)
      assert.equal(ground(lot.x, lot.y), roof)
      for (let i = 0; i < 100 && f.rooms.cut; i++) tick(s * side * 0.5)
      assert.equal(f.rooms.cut, undefined)
      assert.equal(p.floor, undefined)
      assert.equal(p.z, lot.z)
    }
  }
})

test('wind bends the tips of reservoir reeds by blade height and keeps their roots still', () => {
  const m = new Mesh()
  m.transform = ([x, y, z]) => [x, y, dam.pool + z]
  tussock(m, 0, 0, 0.7, () => 0.5)
  for (let j = 0; j < m.data.length; j += 5) {
    const kind = m.data[j + 4]
    assert.equal(Math.floor(kind), 10)
    assert.ok(Math.abs(4 * (kind - 10) - (m.data[j + 2] - dam.pool)) < 1e-6)
  }
})

test('South cove has a level rotor disc and a dry walk to the jetty junction', () => {
  const site = pads.find(p => p.name === 'South cove')
  const f = initialFlight(undefined, pads.indexOf(site), true)
  f.rooms = cottageRooms()
  for (let i = 0; i < 72; i++) {
    const a = i * Math.PI / 36
    assert.equal(terrainHeight(site.x + 7.99 * Math.cos(a), site.y + 7.99 * Math.sin(a)), site.z)
  }
  step(f, { ...neutral(), vehicle: true })
  for (let i = 0; i < 180; i++) step(f, neutral())
  const p = f.pilot
  assert.equal(p.mode, 'walking')
  for (const [x,y] of [[-1277,226],[-1277,234],[-1262,246],[-1253,240],[-1253,232]]) {
    for (let i = 0; i < 620; i++) {
      const d = Math.hypot(x-p.x,y-p.y)
      if (d < .35) break
      step(f, { ...neutral(), walk: { x: .46*(x-p.x)/d, y: .46*(y-p.y)/d } })
      assert.equal(p.travel.mode, 'ground')
    }
    assert.ok(Math.hypot(x-p.x,y-p.y) < .35, [x,y,p.x,p.y].join())
  }
})
