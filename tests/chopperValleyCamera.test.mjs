import test from 'node:test'
import assert from 'node:assert/strict'
import {
  behind,
  eyeView,
  footCamera,
  flightCamera,
  flightLook,
  framing,
  groundFollow,
  nextZoom,
  orbitPilot,
} from '../src/games/chopperValley/view.ts'
import { tileStream } from '../src/games/chopperValley/tileStream.ts'
import { createInput, isNeutral } from '../src/games/chopperValley/input.ts'
import { chassis, oneMph } from '../src/games/chopperValley/driving.ts'
import { initialFlight, dt, neutral, step } from '../src/games/chopperValley/flight.ts'
import { bridge, creek, pads, terrainHeight } from '../src/games/chopperValley/valley.ts'
import { mainStreet, neighbours, riverside } from '../src/games/chopperValley/district.ts'
import { buildings } from '../src/games/chopperValley/buildings/inventory.ts'
import { airfield, hangars, bravo, readyRoom } from '../src/games/chopperValley/airfield.ts'
import { airport } from '../src/games/chopperValley/airport.ts'
import { cottageRooms, lakeBuildings } from '../src/games/chopperValley/lakeBuildings.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { support } from '../src/games/chopperValley/traversal.ts'
import { helicopter, LiveMesh, Mesh } from '../src/games/chopperValley/geometry.ts'
import { foreground, staticParts } from '../src/games/chopperValley/foreground.ts'
import {
  clipsTerrain, eyeRange, groundCover, inverseFocal, localScale, objectFades, occlusionFade, ridgeSection, ridgeView, terrainFades,
} from '../src/games/chopperValley/visibility.ts'

test('a fast walking orbit anticipates a post but cannot see through the wall behind the pilot', () => {
  const f = initialFlight(), blockers = foreground(), m = new Mesh()
  Object.assign(f.pilot, { x: 0, y: 0, z: 0, mode: 'walking', focus: 1 })
  m.box(-.6, 4, 0, 1.2, .4, 7, 0)
  m.box(-3, -4, 0, 6, 3.5, 6, 0)
  const parts = staticParts(m)
  for (let i = 0; i < 2; i++) {
    f.time = 1 + i / 60
    const y = f.pilot.y = -.16 * i
    const v = framing(f, 0, 1280, 800, true, false, .45 - 2.62 * i / 60)
    const pilot = { torsoEnd: 3, chest: [0, y, 1.14], head: [0, y, 1.62] }
    blockers.begin(f, v, pilot, 'walking', false)
    blockers.scan(parts)
    blockers.finish()
  }
  assert.ok(blockers.crossings.has(parts[0].key))
  assert.ok(!blockers.covered.has(parts[1].key))
})

test('jumping into a wall keeps it opaque while a canopy over the pilot can still fade', () => {
  for (const [lot, wait, yaw, region] of [
    [riverside.store.lot, 8, Math.PI / 2],
    [riverside.bunkhouse.lot, 16, Math.PI / 2],
    [mainStreet.bakery.lot, 16, -Math.PI / 2],
    [mainStreet.depot.lot, 10, Math.PI / 2],
    [mainStreet.station.lot, 10, Math.PI / 2],
    [hangars[0], 8, Math.PI / 2, airport],
    [readyRoom, 8, Math.PI, airport],
  ]) {
    const source = region ?? lakeBuildings
    const tile = source.tile(Math.floor(lot.x / source.tileSize), Math.floor(lot.y / source.tileSize))
    const parts = staticParts(tile).filter(t => t.key === lot || t.facade === lot)
    assert.ok(parts.length)
    const f = initialFlight(region), p = f.pilot
    const shutter = lot === mainStreet.depot.lot || lot === mainStreet.station.lot
    const dx = Math.cos(yaw), dy = Math.sin(yaw)
    const run = lot.envelope.depth / 2 + (shutter ? 1.1 : 2.25)
    const x = lot.x - dx * run + dy * 1.34, y = lot.y - dy * run - dx * .59
    const z = region ? region.ground(x, y) : support(x, y, f.parking)
    Object.assign(p, { mode: 'walking', x, y, z, yaw, focus: 1, parking: f.parking })
    stand(p)
    const blockers = foreground(), stream = new LiveMesh(), follow = groundFollow()
    let covered = false, braced = false
    for (let i = 0; i < wait + 27; i++) {
      step(f, { ...neutral(), walk: { x: dx, y: dy, jump: shutter ? i >= wait : i === wait } })
      const v = framing(f, 0, 1200, 800, true, false, Math.atan2(-dx, -dy) - .35, 0, 0, follow)
      helicopter(f, 0, v, stream, .5)
      if (blockers.begin(f, v, stream, 'walking', false)) blockers.scan(parts)
      blockers.finish()
      assert.ok(!blockers.covered.has(lot), lot.id + ' wall')
      if (blockers.covered.size) covered = true
      assert.ok((lot.x - p.x) * dx + (lot.y - p.y) * dy >= lot.envelope.depth / 2, lot.id)
      if (shutter && p.travel.mode === 'wall') {
        braced = true
        assert.ok(stream.head[1] < lot.y - lot.envelope.depth / 2 - .25, lot.id + ' helmet')
      }
    }
    if (shutter) assert.ok(braced, lot.id)
    assert.equal(covered, lot === readyRoom, lot.id)
  }
})

test('a porch vault fades only the awning and the post in front of the pilot', () => {
  const lot = neighbours.orchard.lot
  const size = lakeBuildings.tileSize
  const tile = lakeBuildings.tile(Math.floor(lot.x / size), Math.floor(lot.y / size))
  const parts = staticParts(tile).filter(t => t.key === lot || t.facade === lot)
  const f = initialFlight(), p = f.pilot
  f.rooms = cottageRooms()
  Object.assign(p, {
    mode: 'walking', x: lot.x + 1.34, y: lot.y - buildings[lot.id].depth / 2 - 1.1,
    z: lot.z, yaw: Math.PI / 2, focus: 1, parking: f.parking,
  })
  stand(p)
  const blockers = foreground(), stream = new LiveMesh(), follow = groundFollow()
  const seen = new Set()
  for (let i = 0; i <= 20; i++) {
    step(f, { ...neutral(), walk: { x: 0, y: 1, jump: i >= 10 } })
    const v = framing(f, 0, 1200, 800, false, false, Math.PI - .25, 0, 0, follow)
    helicopter(f, 0, v, stream, .5)
    if (blockers.begin(f, v, stream, 'walking', false)) blockers.scan(parts)
    blockers.finish()
    assert.ok(!blockers.covered.has(lot))
    for (const key of blockers.covered) seen.add(key)
  }
  assert.equal(p.travel.mode, 'vault')
  const faded = parts.filter(part => seen.has(part.key))
  assert.equal(faded.length, 2)
  assert.ok(faded.some(t => t.z > 2))
  assert.ok(faded.some(t => t.z < 2 && t.x > lot.x && t.x < lot.x + 2))
})

test('a second tree has its own delay and an unrelated tree never fades', () => {
  const fades = objectFades()
  const a = {}, b = {}, side = {}
  const opacity = (tree) => fades.opacity.get(tree) ?? 1
  function sample(time, ...trees) {
    fades.begin(time, time)
    fades.update(new Set(trees), new Map())
    assert.equal(opacity(side), 1)
  }
  sample(0, a)
  sample(.4, a, b)
  assert.ok(Math.abs(opacity(a) - .2) < 1e-6)
  assert.equal(opacity(b), 1)
  sample(.44, b)
  assert.equal(opacity(b), 1)
  sample(.59, b)
  assert.ok(Math.abs(opacity(a) - .6) < 1e-6)
  assert.ok(opacity(b) > .4 && opacity(b) < .6)
  sample(.8, b)
  assert.equal(opacity(a), 1)
  assert.ok(Math.abs(opacity(b) - .2) < 1e-6)
  sample(1)
  sample(1.31)
  assert.equal(fades.active.size, 0)
})

test('near-plane cover, banks, ridges and the road tunnel ease both ways and reverse from their current opacity', () => {
  for (const hz of [30, 60, 120]) {
    const fades = objectFades(), terrain = terrainFades(), wall = {}, source = {}
    function frame(i, cut) {
      const time = i / hz
      fades.begin(time, time)
      fades.update(new Set(cut ? [wall] : []), new Map([[wall, 1]]))
      const amount = Number(cut)
      const t = terrain(source, time, amount, amount, amount, 11 * amount, amount, amount)
      if (t.exit) assert.equal(t.depth, 11)
      return [1 - (fades.opacity.get(wall) ?? 1), t.bank, t.ridge, t.backdrop, t.exit, t.arch, t.exterior]
    }
    let prior = frame(0, false)
    for (let i = 1; i <= hz; i++) {
      const on = i / hz <= .08 || (i / hz > .35 && i / hz <= .64)
      const next = frame(i, on)
      assert.deepEqual(frame(i, on), next, 'redrawing a paused frame')
      for (const [index, value] of next.entries()) {
        assert.ok(Math.abs(value - prior[index]) <= 8 / hz)
        if (i / hz > .05 && i / hz <= .08) assert.ok(value > 0 && value < 1)
        if (i / hz > .57 && i / hz < .64) assert.ok(value >= .79)
        if (i === hz) assert.equal(value, 0)
      }
      prior = next
    }
  }
})

test('late depth queries count elapsed frames without skipping a live fade', () => {
  const f = objectFades(), object = {}
  function frame(first, time, hidden) {
    f.begin(first, time)
    f.update(new Set(hidden ? [object] : []), new Map())
    return f.opacity.get(object) ?? 1
  }
  frame(0, 0, false)
  frame(.4, .4, false)
  assert.ok(frame(0, .4, true) < .21)
  f.reset()
  frame(0, 0, false)
  frame(.4, .4, false)
  frame(0, .5, true)
  assert.ok(frame(.5, .6, true) < .21)
  f.reset()
  for (let i = 0; i < 30; i++) frame(i / 60, i / 60, false)
  assert.ok(frame(0, .5, true) > .95)
  assert.ok(frame(.5, .58, true) < .95)
})

test('a quick pan past the rotor mast needs more than one covered frame', () => {
  const fades = objectFades()
  const aircraft = {}
  function sample(time, covered) {
    fades.begin(time, time)
    fades.update(new Set(covered ? [aircraft] : []), new Map(), 1)
    return fades.opacity.get(aircraft) ?? 1
  }
  assert.equal(sample(0, true), 1)
  assert.equal(sample(1 / 30, false), 1)
  assert.equal(sample(2 / 30, true), 1)
  const partial = sample(3 / 30, true)
  assert.ok(partial > .7 && partial < 1)
  assert.ok(sample(.19, true) < .21)
})

test('a ridge must actually cross the cabin sightline, even with the eye under a hillside', () => {
  const f = Object.assign(initialFlight(), { x: 0, y: 0, z: 8, grounded: false })
  const look = { rotation: 0, tilt: 0, elevation: Math.PI / 36 }
  const view = framing(f, 0, 1280, 720, false, false, 0, 0, 0, undefined, look)
  const bank = (x, y) => Math.max(0, y - 24)
  const peak = (x, y) => Math.max(0, 13 - 2 * Math.abs(y - 16) - 2 * Math.abs(x))
  assert.equal(ridgeView(view, f, (x, y) => peak(x - 6, y)).cover, 0)
  assert.equal(ridgeView(view, f, (x, y) => peak(x, y) - 4).cover, 0)
  assert.equal(ridgeView(view, f, peak).cover, 1)
  const buried = ridgeView(view, f, bank)
  assert.equal(buried.behind, 1)
  assert.equal(buried.cover, 0)
  assert.equal(ridgeView(view, f, (x, y) => Math.max(bank(x, y), peak(x, y))).cover, 1)
})

test('the shallow flight ray visits a crest on the opposite cliff diagonal', () => {
  const f = Object.assign(initialFlight(), { x: .5, y: 0, z: 8, grounded: false })
  const look = { rotation: 0, tilt: 0, elevation: Math.PI / 36 }
  const view = framing(f, 0, 1280, 720, false, false, 0, 0, 0, undefined, look)
  // At y=15.5 the new diagonal just hides the cabin. The row at 16
  // and the old diagonal at 16.5 would both see over the crest.
  const edge = (x, y) => Math.max(0, 11.5 - 9 * Math.abs(x + y - 16))
  assert.equal(ridgeView(view, f, edge).cover, 1)
  assert.equal(ridgeView(view, f, (x, y) => edge(x, y) - 3).cover, 0)
})

test('a clipped corner closes the rock without making a clear ridge transparent', () => {
  const f = initialFlight()
  // At the closer flight distance the near plane clips the same
  // ridge eight metres farther down each axis.
  const x = 698, y = -423, a = 3 * Math.PI / 4
  Object.assign(f, {
    x, y, z: f.ground(x, y) + 20, grounded: false, pitch: .49, phase: .92,
    yaw: -a - Math.PI / 2, vx: -30 * Math.sin(a), vy: -30 * Math.cos(a),
  })
  const look = { rotation: 0, tilt: 0, elevation: 35 * Math.PI / 180 }
  const v = framing(f, 1.4, 1280, 800, false, false, a, 0, 0, groundFollow(), look)
  assert.equal(ridgeView(v, f, terrainHeight).behind, 0)
  assert.ok(clipsTerrain(v, inverseFocal(v), terrainHeight))
  assert.equal(clipsTerrain(v, inverseFocal(v), () => 0), false)
})

test('the rock section follows the same planes as the survey between every pair of vertices', () => {
  for (const [x, y, a] of [[690, -415, .45], [990, -105, Math.PI / 4], [757, -5, 0], [812, -1, Math.PI / 2]]) {
    const v = { c: Math.cos(a), s: Math.sin(a) }
    let last
    ridgeSection(v, x, y, 54, terrainHeight, (u, w, z) => {
      if (last) {
        const midpoint = terrainHeight((last.u + u) / 2, (last.w + w) / 2)
        assert.ok(Math.abs(midpoint - (last.z + z) / 2) < 1e-6)
      }
      last = { u, w, z }
    })
    assert.ok(Math.abs(last.u - x - 54 * v.c) < 1e-6)
    assert.ok(Math.abs(last.w - y + 54 * v.s) < 1e-6)
  }
})

test('sustained cover eases in and out in 300 ms at different frame rates', () => {
  for (const fps of [20, 60, 120]) {
    const fade = occlusionFade()
    for (let i = 0; i <= 0.06 * fps; i++) assert.equal(fade(i / fps, true), 0)
    assert.ok(Math.abs(fade(0.18, true) - 0.5) < 1e-6)
    assert.equal(fade(0.31, true), 1)
    assert.equal(fade(0.4, false), 1)
    assert.ok(Math.abs(fade(0.55, false) - 0.5) < 1e-6)
    assert.equal(fade(0.71, false), 0)
  }
})

test('glimpses reset the delay and pausing cannot advance an occlusion fade', () => {
  const fade = occlusionFade()
  assert.equal(fade(0, true), 0)
  assert.equal(fade(0.05, false), 0)
  assert.equal(fade(0.1, true), 0)
  for (let i = 0; i < 300; i++) assert.equal(fade(0.15, true), 0)
  const partial = fade(0.28, true)
  assert.ok(partial > 0 && partial < 1)
  assert.equal(fade(0.29, false), partial)
  const returning = fade(0.32, false)
  assert.ok(returning < partial)
  assert.equal(fade(0.33, true), returning)
  assert.ok(fade(0.35, true) > returning)
  assert.equal(fade(0.64, true), 1)
})

test('ordinary flight holds the chosen elevation through yaw, cruise, climbing and free look', () => {
  const pad = { axes: [0, 0, 0.65, 0], buttons: [] }
  const sample = createInput()
  const keys = new Set()
  for (const rotation of [0, undefined]) {
    const f = { ...initialFlight(), grounded: false, z: 25, vy: -23 }
    const camera = flightLook()
    const frame = () => framing(f, nextZoom(f, 0, 10), 800, 500, false, false, rotation, 0, 0, undefined, camera.view)
    const base = frame()
    function hold(y, ticks) {
      pad.axes[3] = y
      const input = sample(keys, f.lever, pad)
      assert.equal(input.look, undefined)
      assert.ok(input.pedal > 0)
      for (let i = 0; i < ticks; i++) camera.step(input.look, dt, { stickTilt: input.cameraTilt })
      assert.equal(frame().rotation, base.rotation)
      return frame().sin
    }
    const partial = hold(0.5, 18)
    assert.ok(partial > base.sin && partial < base.sin + 0.12)
    assert.equal(hold(0.09, 120), partial)
    f.vy = 0
    f.z = 142
    assert.ok(frame().zoom <= base.zoom)
    assert.equal(hold(0, 240), partial)
    for (let i = 0; i < 25; i++) camera.step({ orbit: 1, tilt: 1 }, dt)
    assert.ok(frame().sin > partial)
    assert.equal(hold(0, 180), partial)
    const ahead = hold(-0.5, 10)
    assert.ok(ahead < partial)
    assert.equal(hold(0, 180), ahead)
    f.pilot.mode = 'exiting'
    const walking = camera.leave(base.rotation)
    assert.ok(Math.abs(frame().sin - ahead) < 1e-6)
    assert.equal(walking.rotation, base.rotation)
    for (let i = 0; i < 300; i++) camera.step(undefined, dt, { leaving: true })
    assert.equal(frame().sin, base.sin)
    f.pilot.mode = 'seated'
    camera.board(walking, base.rotation, false)
    assert.ok(Math.abs(frame().sin - base.sin) < 1e-6)
    assert.equal(hold(0, 180), ahead)
  }
})

test('the stick reaches 5° from either flight preset and keeps the cabin below centre through cruise', () => {
  for (const steep of [false, true]) {
    const f = Object.assign(initialFlight(), { x: 459, y: 4, z: 49, grounded: false })
    const camera = flightLook()
    const frame = (wide, overhead = 0) =>
      framing(f, nextZoom(f, 0, 10), 1080, 608, wide, steep, Math.PI / 2, 0, overhead, undefined, camera.view)
    assert.equal(frame(false).sin, Math.sin(((steep ? 45 : 35) * Math.PI) / 180))
    for (let i = 0; i < 90; i++) camera.step(undefined, dt, { stickTilt: -1, steep })
    for (const wide of [false, true]) {
      for (const speed of [0, 18, 35]) {
        f.vx = -speed
        camera.step(undefined, dt, { steep })
        const v = frame(wide)
        assert.equal(v.sin, Math.sin(Math.PI / 36))
        assert.equal(v.skyBlend, 1)
        const cabin = v.project(f.x, f.y, f.z + 1.5)
        assert.ok(cabin.y > v.h * 0.5 && cabin.y < v.h * 0.65)
      }
      assert.equal(frame(wide, 1).cos, 0)
      assert.equal(frame(wide).sin, Math.sin(Math.PI / 36))
    }
  }
})

test('temporary free look reaches the flight horizon and returns to the default', () => {
  const f = initialFlight()
  const camera = flightLook()
  const frame = () => framing(f, 0, 900, 510, false, false, undefined, 0, 0, undefined, camera.view)
  for (let i = 0; i < 90; i++) camera.step({ orbit: 0, tilt: -1 }, dt)
  assert.ok(Math.abs(Math.asin(frame().sin) - Math.PI / 36) < 1e-9)
  for (let i = 0; i < 180; i++) camera.step(undefined, dt)
  assert.equal(frame().sin, Math.sin((35 * Math.PI) / 180))
})

test('free look borrows yaw and hands it back at centre', () => {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }))
  const pad = { axes: [0, 0, 0, 0], buttons }
  const sample = createInput()
  const read = () => sample(new Set(), 0.54, pad)
  buttons[6].value = 0.31
  assert.equal(isNeutral(pad), false)
  pad.axes = [0.4, -0.6, 0.92, -0.65]
  buttons[7].value = 0.5
  const held = read()
  assert.ok(held.look.orbit > 0.7 && held.look.tilt < -0.4)
  assert.equal(held.pedal, 0)
  assert.ok(held.forward > 0 && held.right > 0)
  assert.equal(held.collectiveTarget, 0.54)
  buttons[6].value = 0.1
  assert.deepEqual(read(), held)
  buttons[6].value = 0
  assert.deepEqual(read(), { ...held, look: undefined })
  pad.axes[2] = 0.08
  assert.equal(read().pedal, 0)
  pad.axes[2] = 0.92
  assert.ok(read().pedal > 0.7)
})

test('flight look holds a bearing, leaves cruise framing alone and settles by the shortest arc', () => {
  const f = { ...initialFlight(), grounded: false, z: 26, vy: -23 }
  const speed = nextZoom(f, 0, 10)
  const camera = flightLook()
  const frame = () => framing(f, speed, 800, 500, false, false, 0, 0, 0, undefined, camera.view)
  const chase = frame()
  for (let i = 0; i < 77; i++) camera.step({ orbit: 1, tilt: 0 }, dt)
  for (let i = 0; i < 70; i++) camera.step({ orbit: 0, tilt: 0 }, dt)
  const opposite = frame()
  assert.ok(opposite.rotation > 2)
  assert.equal(opposite.zoom, chase.zoom)
  assert.equal(opposite.sin, chase.sin)
  for (let i = 0; i < 60; i++) camera.step({ orbit: 0, tilt: 1 }, dt)
  assert.ok(frame().sin > 0.97)
  assert.ok(Math.abs(frame().rotation - opposite.rotation) < 1e-6)
  for (let i = 0; i < 160; i++) {
    const { rotation, tilt } = camera.view
    camera.step(undefined, dt)
    assert.ok(camera.view.rotation <= rotation && rotation - camera.view.rotation <= 4 * dt)
    assert.ok(camera.view.tilt <= tilt)
  }
  assert.equal(frame().rotation, chase.rotation)
  assert.equal(frame().sin, chase.sin)
})

function flightView(speed, overhead = 0, z = 9, yaw = -Math.PI / 2) {
  const f = {
    ...initialFlight(),
    grounded: false,
    z,
    yaw,
    vx: Math.cos(yaw) * speed,
    vy: Math.sin(yaw) * speed,
  }
  return framing(f, nextZoom(f, 0, 10), 800, 500, false, false, behind(yaw), 0, overhead)
}

test('equal skid clearance gives the same instrument reading and framing at Blackwood and Kestrel Field', () => {
  const roof = hangars[0]
  const sites = [
    ...pads,
    { x: -134, y: -108, z: terrainHeight(-134, -108) },
    { x: 0, y: creek(0), z: -1 },
    { ...bridge, z: bridge.height },
    { ...roof, region: airfield, z: airfield.ground(roof.x, roof.y) },
    { ...bravo, region: airfield, z: 0 },
  ]
  for (const { x, y, z, region, name } of sites) {
    const yaw = (name === 'Freight depot' || name === 'Box Canyon') ? Math.PI / 2 : -Math.PI / 2
    const f = { ...initialFlight(region), x, y, yaw, grounded: false, vy: 24 * Math.sin(yaw) }
    for (const gap of [7, 65]) {
      f.z = z + gap
      const v = framing(f, nextZoom(f, 0, 10), 800, 500, false, false, behind(f.yaw))
      const flat = flightView(24, 0, gap, f.yaw)
      assert.ok(Math.abs(v.clearance - gap) < 1e-9)
      assert.ok(Math.abs(v.zoom - flat.zoom) < 1e-9)
      assert.ok(Math.abs(v.sin - flat.sin) < 1e-9)
      assert.ok(Math.abs(v.centerZ - z - flat.centerZ) < 1e-9)
    }
  }
})

test('a ridge crossing the line of sight at South muster leaves the chosen angle alone', () => {
  const { x, y, z } = pads.find((pad) => pad.name === 'South muster')
  const f = { ...initialFlight(), x, y, z: z + 7, grounded: false, vy: -24 }
  const look = { rotation: 0, tilt: 0, elevation: 0.39 }
  const frame = (bearing) => framing(f, nextZoom(f, 0, 10), 800, 500, false, false, bearing, 0, 0, undefined, look)
  const ridge = frame(0)
  const distance = 233
  const rise = terrainHeight(x, y + distance) - f.z
  assert.ok(distance * Math.tan(look.elevation) < rise)
  assert.equal(ridge.sin, Math.sin(look.elevation))
  const clear = frame(Math.PI)
  assert.equal(clear.sin, Math.sin(0.39))
  assert.equal(clear.zoom, ridge.zoom)
  assert.equal(ridge.clearance, 7)
})

test('crossing the sawmill roof edge updates the instrument immediately while the camera eases both ways', () => {
  const f = { ...initialFlight(), grounded: false, x: -26.9, y: -72, z: 24 }
  const follow = groundFollow()
  const draw = () => framing(f, 0, 800, 500, false, false, 0, 0, 0, follow)
  let previous = draw()
  assert.equal(previous.clearance, 24)
  for (const [x, gap] of [
    [-26.7, 18],
    [-26.9, 24],
  ]) {
    f.x = x
    const target = flightView(0, 0, gap).zoom
    for (let i = 0; i < 120; i++) {
      f.time += dt
      const v = draw()
      assert.equal(v.clearance, gap)
      assert.ok(Math.abs(v.zoom - target) <= Math.abs(previous.zoom - target))
      assert.ok(Math.abs(v.centerZ - previous.centerZ) < (i === 0 ? 0.1 : 0.5))
      previous = v
    }
    assert.equal(previous.zoom, target)
  }
  f.z += 4
  f.time += dt
  assert.equal(draw().zoom, flightView(0, 0, 28).zoom)
})

test('level cruise parallel to the east ridge holds the aircraft steady over successive gullies', () => {
  const f = Object.assign(initialFlight(), {
    x: 690,
    y: -415,
    z: 105,
    yaw: Math.PI / 2,
    vy: 35,
    grounded: false,
    cushion: 0,
    lever: 1,
    pitch: 0.49,
    discPitch: 0.49,
  })
  const follow = groundFollow()
  let zoom = nextZoom(f, 0, 10)
  let lastY, lastAngle, lastZoom
  let top = Infinity,
    bottom = -Infinity,
    low = Infinity,
    high = -Infinity
  for (let i = 0; i < 22 * 60; i++) {
    const view = framing(f, zoom, 1140, 680, true, false, behind(f.yaw), 0, 0, follow)
    const y = view.project(f.x, f.y, f.z + 1.45).y
    const angle = Math.asin(view.sin)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
    low = Math.min(low, view.clearance)
    high = Math.max(high, view.clearance)
    if (i) {
      assert.ok(Math.abs(y - lastY) < 15 * dt)
      assert.ok(Math.abs(angle - lastAngle) < 0.07 * dt)
      assert.ok(Math.abs(view.zoom / lastZoom - 1) < 0.1 * dt)
    }
    lastY = y
    lastAngle = angle
    lastZoom = view.zoom
    step(f, { ...neutral(), forward: 1, collectiveTarget: 1 })
    zoom = nextZoom(f, zoom, dt)
  }
  assert.ok(!f.crash && f.y > 350 && Math.abs(f.z - 105) < 1)
  assert.ok(high - low > 70)
  assert.ok(bottom - top < 28)
})

test('braking over higher ground restores precise hover framing', () => {
  const follow = groundFollow()
  follow(0, 0, 35)
  for (let i = 1; i <= 60; i++) follow(45, i * dt, 35)
  for (let i = 61; i <= 300; i++) follow(45, i * dt, ((300 - i) * 35) / 240)
  assert.equal(follow(45, 7, 0), 45)
  assert.equal(follow(0, 0, 0), 0)
})

test('the low flight preset leaves more room ahead of the nose with speed', () => {
  for (const yaw of [0, -Math.PI / 2, 2.5]) {
    const views = [0, 8, 14, 20, 35].map((speed) => flightView(speed, 0, 9, yaw))
    for (let i = 1; i < views.length; i++) {
      const a = views[i - 1],
        b = views[i]
      assert.equal(b.sin, a.sin)
      assert.ok(b.project(0, 0, 9).y >= a.project(0, 0, 9).y)
    }
    assert.equal(views[0].sin, Math.sin(35 * Math.PI / 180))
    assert.equal(flightView(-14, 0, 9, yaw).sin, views[0].sin)
    assert.equal(flightView(35, 0, 150, yaw).sin, views[0].sin)
    assert.equal(flightView(0, 0, 150, yaw).sin, views[0].sin)
  }
})

test('flight perspective widens with horizontal speed alone and settles back on approach', () => {
  const fov = v => 360 / Math.PI * Math.atan(v.h * inverseFocal(v) / (2 * v.zoom))
  const speeds = [0, 5, 12, 20, 28, 35, 39]
  const angles = speeds.map(speed => fov(flightView(speed)))
  assert.ok(Math.abs(angles[0] - 22) < 1e-8)
  assert.equal(angles[1], angles[0])
  for (let i = 2; i <= 5; i++) assert.ok(angles[i] > angles[i - 1])
  assert.ok(Math.abs(angles[5] - 45) < 1e-8)
  assert.ok(Math.abs(angles[6] - angles[5]) < 1e-8)
  for (const z of [2, 30, 140]) for (const [i, speed] of speeds.entries()) {
    const f = Object.assign(initialFlight(), { grounded: false, z, vx: -speed, vz: 7 })
    const v = framing(f, nextZoom(f, 0, 10), 1280, 800, true, false, 0)
    assert.ok(Math.abs(fov(v) - angles[i]) < 1e-8)
    assert.ok(Math.abs(fov(flightView(-speed, 0, z)) - angles[i]) < 1e-8)
    assert.equal(inverseFocal(flightView(speed, 1, z)), 0)
  }
  const f = Object.assign(initialFlight(), { grounded: false, z: 9 })
  let zoom = 0, previous = angles[0]
  for (const speed of [35, 0]) {
    f.vy = -speed
    for (let i = 0; i < 4 / dt; i++) {
      zoom = nextZoom(f, zoom, dt)
      const angle = fov(framing(f, zoom, 800, 500, false, false, 0))
      assert.ok(Math.abs(angle - previous) < .045 * (angles[5] - angles[0]))
      previous = angle
    }
    assert.ok(Math.abs(previous - (speed ? 45 : 22)) < .001)
  }
})

test('the regular camera stays within cruise distance, while Wide can pull back farther', () => {
  for (const wide of [false, true]) for (const follow of [0, undefined]) {
    const f = Object.assign(initialFlight(), { grounded: false })
    const frame = (z, speed = 0) => {
      f.z = z
      f.vy = -speed
      return framing(f, nextZoom(f, 0, 10), 1280, 800, wide, false, follow)
    }
    const hover = frame(30)
    assert.ok(Math.abs(hover.zoom - (wide ? 15.27 : .64 * Math.min(1280 / 36, 800 / 22))) < .01)
    if (!wide) assert.equal(frame(23).zoom, hover.zoom)
    assert.ok(frame(12).zoom > hover.zoom)
    assert.ok(frame(29.99).zoom / hover.zoom - 1 < .00001)
    for (const speed of [0, 18, 35, 39]) {
      assert.ok(frame(12, speed).zoom >= hover.zoom)
      const high = frame(40, speed), ceiling = frame(164, speed)
      assert.equal(high.zoom, hover.zoom)
      assert.equal(ceiling.zoom, hover.zoom)
      assert.equal(ceiling.clearance, 164)
      assert.ok(Math.abs(high.project(0, 0, 42).y - ceiling.project(0, 0, 166).y) < 1e-8)
    }
  }
})

test('overhead eases both ways, reaches true vertical and centres the landing point', () => {
  const camera = flightCamera()
  let value = 0
  for (const target of [true, false]) {
    for (let i = 0; i < 120; i++) {
      const next = camera(target, dt)
      assert.ok(Math.abs(next - Number(target)) <= Math.abs(value - Number(target)))
      assert.ok(Math.abs(next - value) < (i === 0 ? 0.01 : 0.043))
      value = next
    }
    assert.equal(value, Number(target))
  }
  for (const z of [1, 8, 14, 35, 65, 150])
    for (const speed of [0, 18, 35]) {
      const down = flightView(speed, 1, z)
      assert.ok(Math.abs(down.cos) < 1e-10)
      assert.deepEqual(down.project(0, 0, z), down.project(0, 0, 0))
      // Off-axis targets at different heights only coincide in a true plan view.
      assert.deepEqual(down.project(4, -3, z), down.project(4, -3, 0))
      assert.equal(localScale(down, 4, -3, z), 1)
      assert.equal(down.centerX, 0)
      assert.equal(down.centerY, 0)
      let previous = Infinity
      for (let i = 0; i <= 20; i++) {
        const v = flightView(speed, i / 20, z)
        assert.ok(v.project(0, 0, z + 3).y > 0)
        const ground = v.project(0, 0, 0).y
        // Above the zoom limit the pad can start below the viewport.
        if (z <= 14 || i >= 18) assert.ok(ground < 500, [z, speed, i, ground].join(' '))
        if (z >= 65) assert.ok(ground <= previous)
        previous = ground
      }
    }
})

test('convergence follows the pitch spring through a reversal without changing focus-plane scale', () => {
  const camera = flightCamera()
  const normal = flightView(18)
  const start = inverseFocal(normal)
  let last = start
  for (const [target, frames] of [[true, 12], [false, 120], [true, 120], [false, 120]]) {
    for (let i = 0; i < frames; i++) {
      const blend = camera(target, dt)
      const v = flightView(18, blend)
      const lens = inverseFocal(v)
      assert.ok(Math.abs(lens - last) < 0.043 * start)
      assert.ok(Math.abs(lens / start - (1 - blend)) < 1e-10)
      assert.equal(v.zoom, normal.zoom)
      const x = v.centerX + 3
      const scale = localScale(v, x, v.centerY, v.centerZ + 4)
      const pixel = v.project(x, v.centerY, v.centerZ + 4)
      assert.ok(Math.abs(pixel.x - v.w / 2 - 3 * v.zoom * scale) < 1e-8)
      last = lens
    }
    if (frames === 120) assert.equal(last, target ? 0 : start)
  }
})

test('a quick second press preserves camera velocity and settles at the original flight angle', () => {
  const camera = flightCamera()
  const before = camera(true, 0.16)
  const reversing = camera(false, dt)
  assert.ok(reversing > before && reversing - before < 0.043)
  const blend = camera(false, 2)
  assert.equal(blend, 0)
  assert.equal(flightView(35, blend).sin, flightView(35).sin)
  assert.equal(flightView(35, blend).sin, flightView(0).sin)
})

test('the level bridge converges through the lens change from walking to driving', () => {
  const f = initialFlight()
  Object.assign(f.pilot, { x: bridge.x, y: bridge.y, z: bridge.height, focus: 1 })
  function fieldOfView(wide, blend) {
    f.pilot.mode = blend === 0 ? 'walking' : blend === 1 ? 'driving' : 'mounting'
    f.truck.blend = blend
    const v = framing(f, 0, 1140, 680, wide, false, 0)
    const width = (dy) => {
      const a = v.project(bridge.x - 3, bridge.y + dy, bridge.height)
      const b = v.project(bridge.x + 3, bridge.y + dy, bridge.height)
      assert.equal(a.y, b.y)
      return b.x - a.x
    }
    const inv = ((1 / width(-5) - 1 / width(5)) * 6 * v.zoom) / (10 * v.cos)
    assert.ok(Math.abs(inv - inverseFocal(v)) < 1e-9)
    return (Math.atan((inv * v.h) / (2 * v.zoom)) * 360) / Math.PI
  }
  for (const wide of [false, true]) {
    let angle = fieldOfView(wide, 0)
    assert.ok(Math.abs(angle - (wide ? 22 : 41)) < 1e-6)
    for (let i = 1; i <= 20; i++) {
      const next = fieldOfView(wide, i / 20)
      assert.ok(next > angle && next - angle < 2)
      angle = next
    }
    assert.ok(Math.abs(angle - 50) < 1e-6)
  }
})

test('the pickup keeps a strong sense of speed past the bridge rails without covering the speedometer', () => {
  const f = initialFlight()
  Object.assign(f.pilot, { mode: 'driving', x: 0, y: 0, z: 0, focus: 1, yaw: -Math.PI / 2 })
  for (const [w, h] of [[1280, 720], [1140, 680], [844, 390]]) {
    for (const wide of [false, true]) {
      for (const speed of [30 * oneMph, 40 * oneMph, chassis.pickup.top]) {
        Object.assign(f.truck, { blend: 1, pace: speed, speed, lead: speed })
        const v = framing(f, 0, w, h, wide, false, 0)
        // Track a rail post over the last ten metres before it draws level
        // with the cab. A long lens compresses this part of the approach.
        const rail = y => v.project(2.5, y, 1).x - w / 2
        assert.ok((rail(0) - rail(-10)) / rail(0) > (wide ? 0.27 : 0.4))
        assert.ok(v.project(0, 2.4, 0.28).y < h - 60, 'rear bumper clears the instruments')
        assert.ok(v.project(0, -25, 0).y < v.project(0, 0, 1.92).y, 'road clears the roof')
      }
    }
  }
})

test('the walking view holds its pitch under the adjoining clinic roofs and back into the street', () => {
  const f = initialFlight(),
    p = f.pilot
  const clinic = riverside.surgery
  const front = clinic.y - clinic.d / 2
  Object.assign(p, { x: clinic.x, y: front - 6, z: 0, mode: 'walking', focus: 1 })
  const angle = Math.PI + .28
  const follow = groundFollow()
  for (let i = 0; i < 215; i++) {
    p.vy = i < 60 ? 5.31 : i < 110 ? 0 : i < 170 ? -5.31 : 0
    p.y += p.vy * dt
    f.time += dt
    const v = framing(f, 0, 1140, 680, false, false, angle, 0, 0, follow)
    assert.equal(v.rotation, angle)
    assert.ok(Math.abs(v.sin - Math.sin(17 * Math.PI / 180)) < 1e-9)
    const wide = framing(f, 0, 1140, 680, true, false, angle)
    assert.equal(wide.sin, Math.sin(35 * Math.PI / 180))
    // The low eye sees under the canopy. The wide one still crosses it.
    if (i === 109) {
      const ray = a => 1.73 + ((front - 4.6 - p.y) / a.c) *
        (a.sin + (a.centerZ - 1.73) * inverseFocal(a)) / a.cos
      assert.ok(ray(v) < 3.52 && ray(wide) > 3.52)
    }
  }
})

test('free look carries across the cockpit sill in both directions', () => {
  const still = { x: 0, y: 0, orbit: 0, tilt: 0 }
  for (const steep of [false, true])
    for (const tilt of [-1, 1]) {
      const f = initialFlight(),
        p = f.pilot
      const rotation = behind(f.yaw)
      const look = flightLook()
      const view = (camera) =>
        framing(
          f,
          0,
          1140,
          680,
          false,
          steep,
          camera?.rotation ?? rotation,
          camera?.tilt ?? 0,
          0,
          undefined,
          look.view,
        )
      for (let i = 0; i < 85; i++) look.step({ tilt, orbit: i < 38 ? 1 : 0 }, dt)
      const before = view()
      step(f, { ...neutral(), vehicle: true })
      assert.equal(p.mode, 'exiting')
      const camera = look.leave(rotation)
      look.step(undefined, dt, { leaving: true })
      const after = view(camera)
      assert.ok(Math.abs(after.rotation - before.rotation) < 0.001)
      assert.ok(Math.abs(Math.asin(after.sin) - Math.asin(before.sin)) < 0.013)
      for (let i = 0; i < 175; i++) {
        step(f, neutral())
        orbitPilot(camera, f, still, true, dt)
        if (p.mode === 'exiting') assert.equal(camera.rotation, before.rotation)
        look.step(undefined, dt, { leaving: true })
      }
      assert.equal(p.mode, 'walking')
      const a = camera.rotation
      orbitPilot(camera, f, { ...still, orbit: 1 }, true, dt)
      assert.ok(camera.rotation < a)
      // A held look on re-entry can leave the pilot far from the
      // follow bearing. Keep this last view as the return's first frame.
      p.mode = 'entering'
      p.focus = 0
      camera.rotation = rotation + 1.91
      camera.tilt = 0.47 * tilt
      const last = view(camera)
      p.mode = 'seated'
      look.board(camera, rotation, steep)
      const seat = view()
      assert.ok(Math.abs(seat.sin - last.sin) < 0.001 && Math.abs(seat.rotation - last.rotation) < 0.001)
      for (let i = 0; i < 180; i++) look.step(undefined, dt)
      assert.ok(Math.abs(look.view.rotation) + Math.abs(look.view.tilt) < 0.001)
    }
})

test('the sprint opens the path ahead, rides through a reversal and settles back to walking scale', () => {
  const f = initialFlight()
  const p = f.pilot
  Object.assign(p, { mode: 'walking', x: -16, y: 47.6, z: 0, focus: 1, yaw: 0 })
  const follow = groundFollow()
  function run(x) {
    step(f, { ...neutral(), walk: { x, y: 0 } })
    return framing(f, 0, 1140, 680, false, false, -Math.PI / 2, 0, 0, follow)
  }
  const close = run(0)
  let view = close
  for (let i = 0; i < 115; i++) {
    const next = run(1)
    assert.ok(Math.abs(next.sin - view.sin) < 0.012)
    view = next
  }
  // Keep the route ahead in view even at rest. Sprinting shows a
  // longer stretch of it above the pilot without moving the boots.
  const road = close.project(-16 + 25, p.y, 0).y
  assert.ok(road > 0)
  assert.ok(view.project(p.x + 25, p.y, 0).y > road + .06 * view.h)
  assert.ok(Math.abs(view.project(p.x, p.y, 0).y - close.project(-16, p.y, 0).y) < 4)
  assert.ok(view.zoom > close.zoom * 0.9)
  for (let i = 0; i < 68; i++) {
    const reverse = run(-1)
    assert.ok(Math.abs(reverse.sin - view.sin) < 0.025)
  }
  for (let i = 0; i < 94; i++) view = run(0)
  assert.ok(Math.abs(view.sin - close.sin) < 0.001)
  assert.ok(Math.abs(view.zoom - close.zoom) < 0.1)
})

test('the walking orbit reaches 5° from either preset and streams through the horizon', () => {
  const f = initialFlight()
  Object.assign(f.pilot, { mode: 'walking', x: 24, y: -10, z: 0.6, focus: 1 })
  const look = { x: 0, y: 0, orbit: 0, tilt: -1 }
  for (const steep of [false, true]) {
    const camera = footCamera(0)
    for (let i = 0; i < 70; i++) {
      orbitPilot(camera, f, look, true, dt, false, steep)
      for (const wide of [false, true]) {
        const v = framing(f, 0, 1140, 646, wide, steep, 0, camera.tilt)
        assert.ok(v.radius > 0 && v.radius < 2000)
        if (i < 69) continue
        assert.ok(Math.abs(Math.asin(v.sin) - Math.PI / 36) < 1e-9)
        assert.equal(v.skyBlend, 1)
        assert.ok(v.project(24, -600, 0).y > 0)
        assert.ok(v.radius > 600 && v.shadowRadius <= 80)
      }
    }
  }
})

function eyeClearance(v) {
  const r = 1 / inverseFocal(v)
  const ground = terrainHeight(v.centerX + v.s * v.cos * r, v.centerY + v.c * v.cos * r)
  return v.centerZ + v.sin * r - ground
}

test('manual flight look clears the canyon rim and hands the chosen view back to Follow', () => {
  for (const wide of [false, true]) {
    const f = Object.assign(initialFlight(), { x: 1318, y: -24, z: 15, grounded: false })
    const camera = flightLook(), follow = groundFollow()
    let last, peak = 0
    for (let i = 0; i < 480; i++) {
      camera.step(i < 170 ? { orbit: -1, tilt: -1 } : undefined, dt)
      f.time += dt
      const look = camera.view
      const v = framing(f, 0, 1360, 820, wide, false, 0, 0, 0, follow, look)
      if (look.rotation || look.tilt) assert.ok(eyeClearance(v) > .75)
      assert.equal(v.rotation, look.rotation)
      const pitch = Math.asin(v.sin)
      if (last !== undefined) assert.ok(Math.abs(pitch - last) < .065)
      peak = Math.max(peak, pitch)
      last = pitch
    }
    assert.ok(peak > Math.PI / 3)
    assert.ok(Math.abs(last - 35 * Math.PI / 180) < 1e-8)
  }
})

test('a low walking orbit clears the bank and returns to the chosen pitch out in the open', () => {
  const f = initialFlight()
  const follow = groundFollow()
  const frame = (x, y, bearing) => {
    f.time += dt
    Object.assign(f.pilot, { mode: 'walking', x, y, z: terrainHeight(x, y), focus: 1 })
    return framing(f, 0, 900, 510, false, false, bearing, -.6, 0, follow)
  }
  const downhill = frame(773, -11, -1.24)
  assert.ok(eyeClearance(downhill) > .75)
  assert.ok(Math.asin(downhill.sin) > Math.PI / 36)
  let v = downhill
  for (let i = 0; i < 90; i++) v = frame(1052, 41, -Math.PI / 2)
  assert.ok(Math.abs(v.sin - Math.sin(Math.PI / 36)) < 1e-9)
  assert.equal(v.zoom, downhill.zoom)
})

test('both walking zooms can turn all the way around in the trail hollow without entering the wall', () => {
  for (const wide of [false, true]) for (const [x, y] of [[757.29, -3.05], [758, 0], [773, -11]]) {
    const f = initialFlight(), follow = groundFollow()
    Object.assign(f.pilot, { mode: 'walking', x, y, z: terrainHeight(x, y), focus: 1 })
    const camera = footCamera(0)
    let previous
    for (let i = 0; i < 210; i++) {
      orbitPilot(camera, f, { x: 0, y: 0, orbit: -1, tilt: -1 }, false, dt)
      f.time += dt
      const v = framing(f, 0, 900, 510, wide, false, camera.rotation, camera.tilt, 0, follow)
      assert.ok(eyeClearance(v) > .75)
      assert.equal(v.rotation, camera.rotation)
      const pitch = Math.asin(v.sin)
      if (previous !== undefined) assert.ok(Math.abs(pitch - previous) < .065, `jump at ${camera.rotation}`)
      previous = pitch
    }
    assert.ok(camera.rotation > 2 * Math.PI)
  }
})

test('banks must cross the pilot or cab, not just the boots or wheels', () => {
  const f = initialFlight(), p = f.pilot
  Object.assign(p, { mode: 'walking', x: 0, y: 0, z: 0, focus: 1 })
  const v = framing(f, 0, 900, 510, false, false, 0, -.6)
  const bank = (x, y) => Math.max(0, 2.25 - 2 * Math.abs(y - 5) - Math.abs(x))
  assert.equal(groundCover(v, p, bank), 1)
  assert.equal(groundCover(v, p, (x, y) => bank(x + 3, y)), 0)
  assert.equal(groundCover(v, p, (x, y) => bank(x, -y)), 0)
  assert.equal(groundCover(v, p, (x, y) => bank(x, y - 40)), 0)
  // The same lip reaches the legs but leaves the pickup cab clear.
  const lip = (x, y) => bank(x, y) - .35
  const amount = groundCover(v, p, lip)
  assert.ok(amount > 0 && amount < 1)
  assert.equal(groundCover(v, p, lip, true), 0)
  assert.equal(groundCover(v, p, (x, y) => bank(x, y) + .3, true), 1)
  assert.equal(groundCover(v, p, (x, y) => bank(x, y) - .6), 0)
  assert.equal(groundCover(v, p, lip, false, .7), 0)

  // The landing beach hides the legs in Wide at the lowest angle.
  // Keep it solid even before the first step sets the water level.
  Object.assign(p, { x: -1088, y: -238.4, z: terrainHeight(-1088, -238.4) })
  const wide = framing(f, 0, 900, 510, true, false, Math.PI, -.6)
  assert.equal(groundCover(wide, p, terrainHeight), 0)
})

test('Follow traces the same orbit with or without a parked cabin between the pilot and the eye', () => {
  const f = initialFlight()
  Object.assign(f.pilot, { mode: 'walking', x: 0, y: -2, z: 0, focus: 1, yaw: -Math.PI / 2 })
  const near = footCamera(0.45), far = footCamera(0.45)
  for (let i = 0; i < 320; i++) {
    for (const camera of [near, far]) {
      Object.assign(f, { x: camera === near ? 0 : 30, y: 0, z: 0, yaw: 0 })
      orbitPilot(camera, f, { x: 0, y: 0, orbit: 0, tilt: 0 }, true, dt)
    }
    assert.equal(near.rotation, far.rotation)
  }
  assert.ok(Math.abs(near.rotation) < 0.02)
})

test('the Box Canyon summit keeps the far side of Blackwood visible in both walking views', () => {
  const f = initialFlight()
  Object.assign(f.pilot, { mode: 'walking', x: 988, y: -100, z: 138, focus: 1 })
  const rotation = Math.PI / 2
  const walking = framing(f, 0, 1140, 646, false, false, rotation, -0.6)
  const eye = eyeView(f, { rotation, tilt: 0, blend: 1 }, 1140, 646)
  for (const v of [walking, eye]) {
    assert.equal(v.skyBlend, 1)
    assert.ok(v.radius > 2500 && v.shadowRadius <= 80)
    const shore = v.project(-1088, -248, 24)
    assert.ok(shore.x > 0 && shore.x < v.w && shore.y > 0 && shore.y < v.h)
  }
})

test('the pickup starts at 5 degrees independent of flight preset and keeps the road and tailgate in view', () => {
  const f = initialFlight()
  Object.assign(f.pilot, { mode: 'driving', x: 0, y: 0, z: 0, focus: 1, yaw: -Math.PI / 2 })
  Object.assign(f.truck, { blend: 1, pace: 50 / 3.6, lead: 50 / 3.6 })
  for (const steep of [false, true]) {
    for (const wide of [false, true]) {
      const v = framing(f, 0, 1140, 680, wide, steep, 0)
      assert.ok(Math.abs(Math.asin(v.sin) - Math.PI / 36) < 1e-9)
      assert.ok(v.project(0, -600, 0).y > 0)
      assert.ok(v.project(0, -25, 0).y < v.project(0, 0, 1.9).y, 'lane ahead clears the cab roof')
      assert.ok(v.project(0, 2.5, 0).y < v.h * 0.9)
      assert.equal(v.skyBlend, 1)
      assert.ok(Number.isFinite(v.radius) && v.radius > 600)
    }
  }
})

test('first person streams beyond the distant sky fade without expanding the shadow map', () => {
  for (const region of [undefined, airfield]) {
    const f = initialFlight(region)
    Object.assign(f.pilot, { mode: 'walking', focus: 1 })
    const view = eyeView(f, { rotation: 0, tilt: 0, blend: 1 }, 1140, 646)
    assert.ok(eyeRange >= 400 && view.radius > eyeRange)
    assert.equal(view.shadowRadius, 39)
  }
})

test('free look plants a running pilot and reverses the camera move on a quick release', () => {
  const f = initialFlight()
  const p = f.pilot
  Object.assign(p, { mode: 'walking', x: 3, y: 1, yaw: 0.33, vx: 5, speed: 5, focus: 1 })
  const camera = footCamera(0)
  const pan = { x: 1, y: 0, orbit: 1, tilt: -1, jump: true, drop: true }
  const tick = (held) => {
    step(f, { ...neutral(), walk: pan, inspecting: true, interact: true, vehicle: true })
    orbitPilot(camera, f, pan, true, dt, held)
  }
  for (let i = 0; i < 7; i++) tick(true)
  assert.ok(camera.eye.blend > 0 && camera.eye.blend < 0.5)
  const start = camera.eye.blend
  tick(false)
  assert.ok(camera.eye.blend < start)
  for (let i = 0; i < 30; i++) tick(true)
  const v = eyeView(f, camera.eye, 800, 500)
  assert.ok(v.sin < 0 && v.transition === 1)
  assert.ok(Math.abs(v.centerX + v.s * v.cos - p.x) < 1e-9)
  assert.ok(Math.abs(v.centerY + v.c * v.cos - p.y) < 1e-9)
  assert.ok(Math.abs(v.centerZ + v.sin - p.z - 1.63) < 1e-9)
  for (let i = 0; i < 21; i++) tick(false)
  assert.equal(camera.eye, null)
  assert.equal(camera.rotation, 0)
  assert.deepEqual([p.x, p.y, p.z, p.yaw, p.speed], [3, 1, 0, 0.33, 0])
  assert.equal(p.travel.mode, 'ground')
  assert.equal(p.travel.buffer, 0)
  for (let i = 0; i < 20; i++) step(f, { ...neutral(), walk: { x: 1, y: 0 } })
  assert.ok(p.x > 3.4)
})

test('binoculars change the field of view at the same eye point and settle back on the chosen landmark', () => {
  const f = initialFlight()
  Object.assign(f.pilot, { mode: 'walking', x: 3, y: 1, z: 0, yaw: -Math.PI / 2, focus: 1 })
  const camera = footCamera(.73)
  const tick = (zoomPress = false, looking = true, orbit = 0) => {
    f.time += dt
    orbitPilot(camera, f, { x: 0, y: 0, orbit, tilt: 0, zoomPress }, false, dt, looking)
  }
  const view = () => eyeView(f, camera.eye, 800, 500)
  const settle = () => { for (let i = 0; i < 65; i++) tick() }
  settle()
  const normal = view()
  const point = v => v.project(5, -99, 1.63).x - 400
  for (const target of [2, 4, 8, 1]) {
    const before = view().zoom
    tick(true)
    assert.equal(camera.eye.lens.power, target)
    assert.ok(Math.abs(view().zoom / before - 1) < .06, 'a tap should ease into the lens')
    const shake = view().rotation
    settle()
    const v = view()
    assert.equal(v.zoom, normal.zoom * target)
    assert.equal(v.rotation, normal.rotation)
    if (target > 1) assert.notEqual(shake, v.rotation)
    assert.ok(Math.abs(point(v) - target * point(normal)) < 1e-9)
    assert.deepEqual([v.centerX, v.centerY, v.centerZ], [normal.centerX, normal.centerY, normal.centerZ])
    assert.equal(v.shadowRadius, normal.shadowRadius)
  }
  // Rapid successive taps must still reach the last setting.
  tick(true); tick(true); tick(true)
  settle()
  for (let i = 0; i < 12; i++) tick(false, true, 1)
  assert.ok(camera.eye.rotation < -.03 && camera.eye.rotation > -.07)
  tick(false, false)
  assert.equal(camera.eye.lens.power, 1)
  settle()
  assert.equal(view().zoom, normal.zoom, 're-gripping during a blink starts at 1×')
  for (let i = 0; i < 24; i++) tick(false, false)
  assert.equal(camera.eye, null)
  assert.equal(camera.rotation, .73)
})

test('the low walking orbit stops at the skyline and eye-level pans keep distant tiles in view', () => {
  const tileSize = 144
  let loads = 0
  const stream = tileStream(
    { createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, bufferSubData() {}, deleteBuffer() {} },
    {
      tileSize,
      tile(i, j) {
        loads++
        return { data: [i * tileSize, j * tileSize, 0, 0, 0, (i + 1) * tileSize, (j + 1) * tileSize, 0, 0, 0] }
      },
    },
  )
  const f = initialFlight(airfield)
  Object.assign(f.pilot, { mode: 'walking', x: 112, y: 140, focus: 1 })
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

test('cruise trim follows the approach, pivots around the cabin and resets smoothly', () => {
  const f = Object.assign(initialFlight(), { z: 55, grounded: false, vy: -35, yaw: -Math.PI / 2 })
  const camera = flightLook()
  const read = () => framing(f, nextZoom(f, 0, 10), 1280, 720, false, false, 0, 0, 0, undefined, camera.view)
  function advance(ticks, stickTilt = 0) {
    for (let i = 0; i < ticks; i++) camera.step(undefined, dt, { flight: f, stickTilt })
    return read()
  }
  const degrees = v => Math.asin(v.sin) * 180 / Math.PI
  const cruise = advance(240)
  assert.ok(Math.abs(degrees(cruise) - 14) < .01)
  for (const tilt of [1, -1]) {
    for (let i = 0; i < 90; i++) {
      const v = advance(1, tilt)
      const cabin = v.project(f.x, f.y, f.z + 1.5)
      assert.ok(Math.abs(cabin.y / v.h - .56) < .001, degrees(v))
      assert.ok(Math.abs(v.zoom - cruise.zoom) < .001)
    }
  }
  assert.ok(Math.abs(degrees(read()) - 5) < .01)
  camera.reset()
  const moving = degrees(advance(1))
  assert.ok(moving > 5 && moving < 8)
  assert.equal(advance(100).sin, cruise.sin)
  const trim = degrees(advance(12, .5)) - 14
  for (let i = 0; i <= 210; i++) {
    f.vy = Math.min(0, -35 + i / 5)
    const v = advance(1)
    assert.ok(Math.abs(degrees(v) - 14 - trim) < .01)
    assert.equal(v.zoom, cruise.zoom)
    assert.equal(inverseFocal(v), inverseFocal(cruise))
    assert.ok(Math.abs(v.project(f.x, f.y, f.z + 1.5).y / v.h - .56) < .001)
  }
  f.z = 5
  assert.ok(Math.abs(degrees(advance(240)) - 35 - trim) < .01)
  camera.reset()
  assert.ok(Math.abs(degrees(advance(240)) - 35) < .01)
})

test('Shift gives keyboard pilots half cyclic with full tilt still available', () => {
  const sample = createInput()
  const keys = new Set(['ShiftLeft', 'ArrowUp', 'Period', 'BracketLeft'])
  let controls
  for (let i = 0; i < 30; i++) controls = sample(keys, .7)
  assert.equal(controls.forward, .5)
  assert.equal(controls.pedal, 0)
  assert.ok(controls.look.orbit > 0 && controls.cameraTilt < 0)
  keys.delete('ShiftLeft')
  for (let i = 0; i < 30; i++) controls = sample(keys, .7)
  assert.equal(controls.forward, 1)
})

test('the exit view stays on the open side of either cockpit door until the pilot moves', () => {
  for (const side of [-1, 1]) {
    const f = initialFlight(undefined, 0, true)
    f.pilot.side = side
    const camera = footCamera(behind(f.yaw))
    const still = { x: 0, y: 0, tilt: 0, orbit: 0 }
    step(f, { ...neutral(), vehicle: true })
    for (let i = 0; i < 600; i++) {
      step(f, neutral())
      orbitPilot(camera, f, still, true, dt)
    }
    assert.equal(f.pilot.mode, 'walking')
    assert.ok(side * Math.sin(camera.rotation - behind(f.yaw)) > .25)
  }
})

test('a large foreground object beside a stationary pilot fades without hiding the clear side', () => {
  const f = initialFlight(), blockers = foreground(), mesh = new Mesh()
  Object.assign(f.pilot, { mode: 'walking', focus: 1, x: 0, y: 0, z: 0 })
  mesh.box(.42, 4, 0, 7, 1, 9, 0)
  mesh.box(-6, 4, 0, .12, .12, 9, 0)
  const parts = staticParts(mesh)
  const pilot = { torsoEnd: 3, chest: [0, 0, 1.14], head: [0, 0, 1.62] }
  const v = framing(f, 0, 1280, 800, false, false, 0)
  if (blockers.begin(f, v, pilot, 'walking', false)) blockers.scan(parts)
  blockers.finish()
  assert.ok(blockers.covered.has(parts[0].key))
  assert.ok(!blockers.covered.has(parts[1].key))
})
