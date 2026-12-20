import { bayPose, service, serviceSeconds } from '../src/games/urbanFire/crossing/garages.ts'
import { apronWidth } from '../src/games/urbanFire/crossing/frontage.ts'
import { boxContact, wallBox } from '../src/games/urbanFire/civilianVehicles.ts'
import { traceShot } from '../src/games/urbanFire/combat.ts'
import { stepTraffic } from '../src/games/urbanFire/crossing/traffic.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { angleDelta, clamp, clear, distance, intersects, segmentEntry } from '../src/games/urbanFire/navigation.ts'
import {
  startOperation,
  stepOperation,
  decodeProgress,
  busAt,
  convoyPath,
  convoyLimit,
  holdingAt,
  order,
} from '../src/games/urbanFire/crossing/operation.ts'
import { createRegion, site, sites, eastGate, level } from '../src/games/urbanFire/crossing/region.ts'
import { camera } from '../src/games/urbanFire/crossing/camera.ts'
import { actorGeometry } from '../src/games/urbanFire/crossing/actors.ts'
import { jeepParts } from '../src/games/urbanFire/vehicleModels.ts'
import { projection } from '../src/games/urbanFire/crossing/studio/layout.ts'
import { streets, streetNetwork } from '../src/games/urbanFire/crossing/streets.ts'
import { renderSize } from '../src/games/urbanFire/crossing/resolution.ts'
import { createVehicleVisuals, vehiclePose } from '../src/games/urbanFire/appearance.ts'
import { landscape, vehicleMeshes } from '../src/games/urbanFire/crossing/landscape.ts'

const region = createRegion()
const obstacles = [...region.blocks, ...region.vehicles]
const dt = 1 / 60
const idle = { forward: 0, reverse: 0, turn: 0, shoot: false, tap: false }

test('Crossing roads, service bays, patrols and both convoy paths remain usable after level edits', () => {
  for (const id of sites) assert.ok(clear(site(id), site(id), obstacles, 24), id)
  assert.ok(!('caches' in level))
  for (const bay of region.garages) {
    const d = bay.truck === undefined ? 60 : 42
    const entrance = { x: bay.x - d * Math.sin(bay.angle), y: bay.y + d * Math.cos(bay.angle) }
    assert.ok(clear(entrance, bay, obstacles, 16), bay.id)
  }
  for (const [name, x, y, u, v] of level.patrols) assert.ok(clear({ x, y }, { x: u, y: v }, obstacles, 23), name)
  for (const route of ['central', 'east']) {
    const path = convoyPath(route)
    assert.deepEqual(path[0], site('hospital'))
    for (let i = 1; i < path.length; i++) assert.ok(clear(path[i - 1], path[i], obstacles, 24), route + ' leg ' + i)
    const finish = convoyLimit(route)
    assert.ok(busAt(route, finish - level.convoy.spacing).x > region.banks[0].x)
    assert.equal(busAt(route, finish - level.convoy.spacing).x + level.convoy.spacing, busAt(route, finish).x)
    const hold = holdingAt({ stage: 'port', route })
    assert.ok(hold < finish)
    assert.ok(distance(busAt(route, hold), { x: 8260, y: 4500 }) < 10)
    assert.equal(busAt(route, 0).x, 4168)
    assert.equal(busAt(route, -level.convoy.spacing).y, 1865)
    for (let d = 1; d < finish; d++) {
      const a = busAt(route, d - 1),
        b = busAt(route, d)
      assert.ok(distance(a, b) < 1.01)
      assert.ok(Math.abs(angleDelta(a.angle, b.angle)) < 0.06)
    }
    for (let d = 0; d < finish - 270; d += 15) assert.ok(region.paved(busAt(route, d)), route + ' bus on pavement ' + d)
  }
})

test('all road lanes stay clear and diagonal grip follows the pavement', () => {
  for (const line of region.lines) {
    const [x, y, u, v, w] = line
    assert.ok(clear({ x, y }, { x: u, y: v }, obstacles, w / 2 - 2), [x, y, u, v].join(','))
    const mid = { x: (x + u) / 2, y: (y + v) / 2 }
    if (region.dirtLines.has(line)) {
      // Dirt lanes can overlap a paved approach where the surfaces meet.
      assert.ok(
        region.sample(mid).loose ||
          region.lines.some((l) => !region.dirtLines.has(l) && projection(l, mid).range <= l[4] / 2),
      )
    } else assert.ok(region.paved(mid))
  }
  assert.ok(!region.paved({ x: 2830, y: 2000 }))
  assert.ok(!clear(site('hospital'), site('checkpoint'), obstacles, 12))
  assert.ok(!clear({ x: 1200, y: 3960 }, { x: 8500, y: 3960 }, obstacles, 12))
})

test('the Alder Valley fork and T intersections leave their centers free of lane markings', () => {
  const network = streetNetwork(region.lines)
  const markings = []
  streets(
    {
      cell() {},
      quad(a, b, c, d, col) {
        if (col === 0x958563 || col === 0x79807a) markings.push([a, b, c, d])
      },
    },
    region.lines,
  )
  for (const [x, y, count] of [
    [3100, 2060, 3],
    [4200, 2412, 3],
    [4200, 2060, 4],
  ]) {
    const arms = network.flat().filter((a) => a.x === x && a.y === y)
    assert.equal(arms.length, count)
    assert.ok(arms.every((a) => a.junction === arms[0].junction))
    assert.ok(markings.every((q) => q.every(([u, v]) => Math.hypot(u - x, v - y) > 29)))
  }
})

test('freight consists are aligned with tracks and crossings stay open', () => {
  const trackObstructions = obstacles.filter((b) => !['diesel', 'boxcar', 'hopper', 'tanker'].includes(b.kind))
  for (const { x, y, stock } of level.railway.sidings) {
    assert.ok(clear({ x, y: level.railway.head }, { x, y: level.height }, trackObstructions, 18))
    for (const [i, kind] of stock.entries()) {
      const car = region.vehicles.find((b) => b.x === x - 15 && b.y === y + i * 116)
      assert.equal(car?.kind, kind)
    }
    for (const [a, b, c, d] of level.roads)
      if (a <= x && x <= c && b === d) assert.ok(clear({ x: x - 15, y: b }, { x: x + 15, y: b }, obstacles, 24))
  }
})

test('jeep tires have circular tread rings and independent signed roll and front steering', () => {
  const s = startOperation(region),
    pose = vehiclePose(createVehicleVisuals(), s.jeep)
  pose.leftTravel = 9
  pose.rightTravel = -4.5
  pose.steer = 0.5
  const wheels = jeepParts(s.jeep, pose).slice(0, 4)
  for (const wheel of wheels) {
    const tread = wheel.verts.filter(([x, , z]) => Math.abs(Math.hypot(x, z) - 4.5) < 1e-5)
    assert.ok(tread.length >= 24)
    assert.equal(wheel.rotation[1], wheel.at[1] < 0 ? -2 : 1)
    assert.equal(wheel.rotation[2], wheel.at[0] > 0 ? 0.5 : 0)
  }
})

test('both quality settings retain whole device pixels and budget shadows independently', () => {
  for (const [w, h, dpr, fullWidth, lowWidth] of [
    [1280, 800, 1, 640, 640],
    [1280, 800, 2, 1280, 853],
    [1920, 1080, 2, 1920, 1280],
    [3840, 2160, 2, 3840, 1280],
    [390, 844, 3, 585, 390],
    [901, 541, 1.5, 676, 676],
  ]) {
    const full = renderSize(w, h, false, dpr), low = renderSize(w, h, true, dpr)
    assert.equal(full.width, fullWidth)
    assert.equal(low.width, lowWidth)
    assert.equal(full.shadow, 2048)
    assert.equal(low.shadow, 1024)
    for (const size of [full, low]) {
      const step = Math.round(w * dpr / size.width)
      assert.ok(step >= 2)
      assert.equal(size.width, Math.round(w * dpr / step))
      assert.equal(size.height, Math.round(h * dpr / step))
      assert.ok(size.width * size.height <= (size === full ? 8_400_000 : 1_000_000) + w + h)
    }
  }
})

test('the drawn camera snaps to the rounded world buffer without moving the jeep or changing coverage', () => {
  const target = Object.freeze({ x: 122.125, y: 689.723 })
  const w = 901, h = 541, base = camera(target, w, h)
  for (const dpr of [1, 1.5, 2, 3]) {
    const size = renderSize(w, h, false, dpr)
    const view = camera(target, w, h, undefined, size)
    assert.equal(view.halfWidth, base.halfWidth)
    assert.equal(view.halfHeight, base.halfHeight)
    for (const [axis, ratio] of [['x', size.width / w], ['y', size.height / h]]) {
      const origin = view.project({ x: 0, y: 0 })[axis] * ratio
      assert.ok(Math.abs(origin - Math.round(origin)) < 1e-8)
      assert.ok(Math.abs(view.project(target)[axis] * ratio) <= .5)
    }
  }
})

test('rebuilding the landscape preserves collision data and cells contain all world-space vertices', () => {
  const snapshot = structuredClone(region.blocks)
  for (const b of landscape(region)) {
    assert.equal(b.vertices.length % 21, 0)
    for (let i = 0; i < b.vertices.length; i += 7) {
      const x = b.vertices[i],
        y = b.vertices[i + 1]
      assert.ok(x >= b.left && x <= b.right && y >= b.top && y <= b.bottom)
    }
  }
  assert.deepEqual(region.blocks, snapshot)
})

test('the overhead camera preserves headings and scale everywhere on screen', () => {
  const center = site('hospital')
  for (const [width, height] of [
    [1280, 800],
    [1920, 800],
    [390, 844],
  ]) {
    const view = camera(center, width, height)
    assert.deepEqual(view.project(center), { x: 0, y: 0 })
    if (width === 1280) assert.ok(view.halfWidth >= 650)
    const { left, top, right, bottom } = view.bounds
    const ul = view.project({ x: left, y: top }),
      lr = view.project({ x: right, y: bottom })
    assert.ok(Math.abs(ul.x + width / 2) < 1e-6 && Math.abs(ul.y + height / 2) < 1e-6)
    assert.ok(Math.abs(lr.x - width / 2) < 1e-6 && Math.abs(lr.y - height / 2) < 1e-6)
    for (const y of [top, center.y, bottom - 100]) {
      const a = view.project({ x: left, y }),
        b = view.project({ x: left + 100, y: y + 100 })
      assert.ok(Math.abs(b.x - a.x - 100 * view.scale) < 1e-6)
      assert.ok(Math.abs(b.x - a.x - (b.y - a.y)) < 1e-6)
    }
  }
})

test('moving models have depth, preserve simulation state and keep the jeep separate from the convoy', () => {
  const s = startOperation(region)
  s.jeep.pos = site('hospital')
  const view = camera(s.jeep.pos, 1280, 800)
  const before = structuredClone(s.jeep)
  const { vertices, jeepStart } = actorGeometry(s, createVehicleVisuals(), view)
  assert.ok(jeepStart > 0 && jeepStart < vertices.length / 7)
  assert.equal(vertices.length % 21, 0)
  assert.ok(vertices.every(Number.isFinite))
  const heights = []
  for (let i = jeepStart * 7 + 2; i < vertices.length; i += 7) heights.push(vertices[i])
  assert.ok(Math.max(...heights) - Math.min(...heights) > 10)
  assert.deepEqual(s.jeep, before)
  s.jeep.state = 'exploding'
  assert.equal(actorGeometry(s, createVehicleVisuals(), view).vertices.length, jeepStart * 7)
})

test('banked helicopters clear the tallest scenery and cast shadows from beyond the viewport', () => {
  let highest = -Infinity
  for (const { vertices } of landscape(region))
    for (let i = 2; i < vertices.length; i += 7) highest = Math.max(highest, vertices[i])
  const s = startOperation(region)
  const heli = {
    pos: { x: 4021, y: 1020 },
    vel: { x: 0, y: 0 },
    angle: 0,
    rotorAngle: 0,
    state: 'active',
    recoil: 0,
    losTimeMs: 0,
    shootCooldown: 1000,
  }
  s.helicopters.push(heli)
  const visuals = createVehicleVisuals(),
    pose = vehiclePose(visuals, heli)
  const view = camera(heli.pos, 800, 540)
  for (const roll of [-0.26, 0.26])
    for (const pitch of [-0.2, 0.2]) {
      Object.assign(pose, { roll, pitch })
      for (const rotor of [0, Math.PI / 4]) {
        heli.rotorAngle = rotor
        const { vertices, jeepStart, airStart } = actorGeometry(s, visuals, view)
        assert.ok(airStart > jeepStart && airStart < vertices.length / 7)
        for (let i = airStart * 7 + 2; i < vertices.length; i += 7) {
          assert.ok(vertices[i] > highest)
          assert.ok(vertices[i] < 256)
        }
      }
    }
  heli.pos = { x: view.bounds.left - 100, y: 1020 }
  const offscreen = actorGeometry(s, visuals, view)
  assert.ok(offscreen.vertices.length / 7 > offscreen.airStart)
})

test('every building has a clear paved entrance perpendicular to its street', () => {
  const buildings = region.blocks.filter((b) => !['pine', 'container', 'crane', 'ruin', 'bayWall'].includes(b.kind))
  assert.equal(region.doors.length, buildings.length)
  const [x, y, r] = level.helipad
  assert.ok(clear({ x, y }, { x, y }, obstacles, r))
  let diagonal = 0
  for (const [i, d] of region.doors.entries()) {
    const b = buildings[i]
    const dx = -Math.sin(d.angle),
      dy = Math.cos(d.angle)
    const at = (t) => ({ x: d.x + dx * t, y: d.y + dy * t })
    const curb = at(d.run)
    assert.ok(intersects(at(-1), at(-1), b))
    assert.ok(!intersects(at(1), at(1), b))
    assert.ok(
      clear(
        d,
        curb,
        obstacles.filter((o) => o !== b),
        apronWidth(d.kind, d.span) / 2,
      ),
    )
    assert.ok(region.paved(at(d.run * 0.5)))
    assert.ok(
      region.lines.some(([x, y, u, v, w]) => {
        const len = Math.hypot(u - x, v - y)
        const normal = Math.abs((u - x) * dx + (v - y) * dy) < 1e-5
        const projection = ((curb.x - x) * (u - x) + (curb.y - y) * (v - y)) / len
        const cross = ((curb.x - x) * (v - y) - (curb.y - y) * (u - x)) / len
        return normal && projection >= -1e-5 && projection < len + 1e-5 && Math.abs(Math.abs(cross) - w / 2) < 1e-5
      }),
    )
    if (Math.abs(dx * dy) > 0.01) {
      diagonal++
      assert.equal(b.angle, d.angle)
      assert.ok(region.near(d, 1).includes(b))
      assert.ok(Math.abs(segmentEntry(at(20), at(-20), b) - 0.5) < 1e-6)
    }
  }
  assert.ok(diagonal > 0)
})

test('angled walls stop the jeep at the same facade that stops rounds', () => {
  const s = startOperation(region)
  const d = region.doors.find((d) => Math.abs(Math.sin(2 * d.angle)) > 0.5 && d.run > 32)
  const dx = -Math.sin(d.angle),
    dy = Math.cos(d.angle)
  s.jeep.pos = { x: d.x + dx * 30, y: d.y + dy * 30 }
  s.jeep.angle = Math.atan2(-dy, -dx)
  for (let i = 0; i < 90; i++) stepOperation(s, { ...idle, forward: 1 }, dt)
  assert.ok(Math.abs(distance(d, s.jeep.pos) - 12) < 0.01)
  const hit = traceShot(s, s.jeep.pos, { x: d.x - dx * 10, y: d.y - dy * 10 }, false)
  assert.equal(hit.kind, 'wall')
  assert.ok(distance(hit.point, d) < 0.01)
})

test('parked vehicles share the parking angle, with no static duplicates or initial penetrations', () => {
  const s = startOperation(region)
  const batches = vehicleMeshes(region)
  assert.equal(batches.length, region.vehicles.length)
  for (const { body, model, index } of s.traffic.models) {
    assert.ok(batches[index].vertices.length > 0)
    assert.ok(Math.abs(angleDelta(body.angle, (model.angle ?? 0) - Math.PI / 2)) < 1e-6)
    assert.ok(!region.blocks.includes(model))
    for (const b of obstacles) if (b !== model) assert.ok(!(boxContact(body, wallBox(b))?.depth > 0.01))
  }
})

function ram(s, car, front = false) {
  const a = car.angle,
    c = Math.cos(a),
    sn = Math.sin(a)
  const gap = (front ? 1 : -1) * (car.length / 2 + 43)
  s.jeep.angle = front ? a + Math.PI : a
  s.jeep.pos = { x: car.pos.x + c * gap - sn * 4, y: car.pos.y + sn * gap + c * 4 }
  s.jeep.vel = { x: Math.cos(s.jeep.angle) * 195, y: Math.sin(s.jeep.angle) * 195 }
  for (let i = 0; i < 110; i++) stepOperation(s, { ...idle, forward: 1 }, dt)
  assert.ok(s.cues.includes('bump'))
}
test('an offset ram rotates parked cars, wrecks and ambulances and shifts their bullet cover', () => {
  for (const kind of ['car', 'wreck', 'ambulance']) {
    const s = startOperation(region)
    const { body } = s.traffic.models.find(
      (m) =>
        m.model.kind === kind &&
        (kind === 'ambulance' ? m.body.pos.y > 4800 : Math.abs(Math.sin(2 * m.body.angle)) > 0.1),
    )
    const initial = { ...body.pos },
      angle = body.angle
    assert.equal(traceShot(s, initial, initial, false).car, body)
    ram(s, body)
    assert.ok(distance(body.pos, initial) > 20)
    assert.ok(Math.abs(angleDelta(body.angle, angle)) > 0.1)
    assert.equal(traceShot(s, initial, initial, false), null)
    assert.equal(traceShot(s, body.pos, body.pos, false).car, body)
    const retry = startOperation(region, s.progress)
    assert.deepEqual(traceShot(retry, initial, initial, false).car.pos, initial)
  }
})

test('a tank shunts a row of civilian vehicles and enemy fire can wake a resting wreck', () => {
  const s = startOperation(region)
  const [a, b] = s.traffic.models.filter((m) => m.model.y === 1960).map((m) => m.body)
  const ax = a.pos.x,
    bx = b.pos.x
  const tank = s.tanks[0]
  tank.pos = { x: ax - 30, y: a.pos.y }
  tank.vel = { x: 110, y: 0 }
  stepTraffic(s, dt, busAt)
  assert.ok(a.vel.x > 0 && tank.vel.x < 110)
  for (let i = 0; i < 24; i++) stepTraffic(s, dt, busAt)
  assert.ok(b.pos.x > bx)
  const wreck = s.traffic.models.find((m) => m.model.kind === 'wreck').body
  const y = wreck.pos.y
  s.bullets.push({ pos: { x: wreck.pos.x, y: y + 19 }, vel: { x: 0, y: -250 }, isEnemy: true, life: 500 })
  stepOperation(s, idle, dt)
  assert.ok(wreck.hit > 0)
  stepOperation(s, idle, dt)
  assert.ok(wreck.pos.y < y)
})

test('coaches react to a ram and coupled stock can only roll along its siding', () => {
  const s = startOperation(region)
  const coach = s.traffic.buses[0],
    p = { ...coach.pos }
  ram(s, coach)
  assert.ok(distance(p, coach.pos) > 1)
  const yard = startOperation(region)
  const train = yard.traffic.trains[0]
  const origin = train.map((car) => ({ ...car.pos }))
  ram(yard, train[0], true)
  const travel = train[0].pos.y - origin[0].y
  assert.ok(travel > 0.1 && travel <= 16)
  for (const [i, car] of train.entries()) {
    assert.equal(car.pos.x, origin[i].x)
    assert.ok(Math.abs(car.pos.y - origin[i].y - travel) < 1e-6)
    assert.equal(car.angle, -Math.PI / 2)
  }
})

test('water stops wheels while the raised east span stops vehicles and rounds', () => {
  for (const [x, limit] of [
    [5200, level.river.north],
    [level.river.east, eastGate.y],
  ]) {
    const s = startOperation(region)
    s.jeep.pos = { x, y: level.river.north - 42 }
    for (let i = 0; i < 180; i++) stepOperation(s, { ...idle, forward: 1, shoot: true }, dt)
    assert.equal(s.jeep.pos.y, limit - 12)
    if (x === level.river.east) assert.ok(s.bullets.every((b) => b.pos.y < limit))
    else assert.ok(s.bullets.some((b) => b.pos.y > limit))
  }
})

test('discoveries persist at checkpoints, ground air patrols and reject invalid saves', () => {
  const s = startOperation(region)
  for (const id of ['garage', 'relay', 'hospital', 'controls']) {
    s.jeep.pos = site(id)
    stepOperation(s, idle, dt)
    if (id === 'garage') {
      assert.equal(s.jeep.health, 4)
      for (let frame = 0; frame < 120; frame++) stepOperation(s, idle, dt)
    }
    assert.equal(s.progress.checkpoint, id)
    assert.ok(s.savePending)
    s.savePending = false
  }
  assert.equal(s.progress.route, 'east')
  assert.equal(s.helicopters.length, 0)
  const saved = decodeProgress(JSON.stringify(s.progress))
  const retry = startOperation(region, saved)
  assert.equal(retry.helicopters.length, 0)
  assert.equal(retry.jeep.health, 5)
  assert.deepEqual(retry.jeep.pos, site('controls'))
  assert.ok(!retry.walls.includes(eastGate))
  assert.equal(decodeProgress('invalid'), null)
  for (const patch of [
    { version: -1 },
    { route: 'bad' },
    { checkpoint: 'quay' },
    { stage: 'brief' },
    { used: [-1] },
    { armor: 999 },
    { weapon: 3 },
    { serviced: [false] },
    { serviced: [1, 2, 3, 4, 5] },
  ]) {
    assert.equal(decodeProgress(JSON.stringify({ ...saved, ...patch })), null)
  }
})

// Closed-loop driving with normal steering and held fire. No teleporting,
// invulnerability, removed patrols, skipped objectives or convoy time jumps.
function driveTo(s, x, y, shoot = true) {
  for (let i = 0; i < 3600; i++) {
    const j = s.jeep,
      range = distance(j.pos, { x, y })
    assert.equal(j.state, 'active')
    if (range < 22 || s.progress.stage === 'complete') return
    const d = angleDelta(Math.atan2(y - j.pos.y, x - j.pos.x), j.angle)
    stepOperation(
      s,
      {
        turn: clamp(d * 5, -1, 1),
        forward: range < 95 || Math.cos(d) < 0.82 ? 0.38 : 1,
        reverse: 0,
        shoot,
        tap: false,
      },
      dt,
    )
    s.cues.length = 0
  }
  assert.fail('could not reach ' + [x, y])
}

function coast(s, frames, reverse = 0) {
  for (let i = 0; i < frames; i++) stepOperation(s, { ...idle, reverse }, dt)
}

function outfitAtCamp(s) {
  driveTo(s, 4200, 840)
  driveTo(s, 4140, 817)
  driveTo(s, 4081, 817)
  coast(s, 180)
  assert.equal(s.jeep.health, 5)
  assert.equal(s.progress.armor, 5)
  // Reverse across the road onto the truck's ramp.
  coast(s, 211, 1)
  coast(s, 165)
  assert.equal(s.progress.weapon, 1)
  assert.equal(s.progress.serviced.length, 2)
  driveTo(s, 4210, 817)
  driveTo(s, 4200, 1150)
}

for (const route of ['central', 'east']) {
  for (const flank of [false, true]) {
    const approach = flank ? 'service lane' : 'river road'
    test('normal driving and held fire evacuate both buses via ' + route + ' and the ' + approach, () => {
      const s = startOperation(region)
      outfitAtCamp(s)
      driveTo(s, 4200, 2060)
      assert.equal(s.progress.stage, 'cross')
      // Turn back through the hospital bays and pick off the flanking scout.
      driveTo(s, route === 'central' && flank ? 4220 : 4210, 1900)
      driveTo(s, 4200, 2060)
      if (route === 'central') {
        const side = flank ? 4520 : 3816
        for (const waypoint of [
          [4200, 2412],
          [side, 2412],
          [side, 2700],
          [4200, 2700],
          [4200, 3960],
        ])
          driveTo(s, ...waypoint)
        assert.equal(s.progress.stage, 'depot')
        assert.equal(order(s).target, 'freight')
      } else {
        for (const waypoint of [
          [3100, 2060],
          [2780, 1750],
          [2440, 1750],
          [2130, 2060],
          [1200, 2060],
        ])
          driveTo(s, ...waypoint)
        // Fit the second plate before the long detour through the locks.
        driveTo(s, 1200, 2310)
        driveTo(s, 1089, 2306)
        coast(s, 180)
        assert.equal(s.jeep.health, 6)
        coast(s, 110, 1)
        // Pass the bridge without firing at the tanks guarding it.
        for (const waypoint of [
          [1200, 3960],
          [1630, 3960],
          ...(flank
            ? [
                [1950, 4280],
                [2330, 4280],
              ]
            : [
                [1930, 3730],
                [2420, 3730],
              ]),
          [2650, 3960],
          [3220, 3960],
          [3540, 3680],
          [3930, 3680],
          [4200, 3960],
        ])
          driveTo(s, ...waypoint, waypoint[0] !== 4200 && waypoint[0] !== 3930)
        assert.equal(order(s).target, 'controls')
        assert.ok(s.progress.found.includes('west'))
        assert.equal(s.progress.convoy, 0)
      }
      for (const waypoint of [
        ...(flank
          ? [
              [4200, 4450],
              [5020, 4450],
              [5280, 4190],
            ]
          : [
              [4440, 3960],
              [4750, 3690],
              [5010, 3690],
            ]),
        [5280, 3960],
      ])
        driveTo(s, ...waypoint)
      // Repair and fit high velocity rounds at the freight truck.
      driveTo(s, 5476, 3960)
      driveTo(s, 5476, 4067, false)
      coast(s, 180)
      assert.equal(s.progress.weapon, 2)
      assert.equal(s.jeep.health, s.progress.armor)
      coast(s, 110, 1)
      driveTo(s, 6200, 3960)
      if (route === 'central') {
        driveTo(s, 6200, 4340)
        driveTo(s, 6200, 3960)
      }
      for (const waypoint of [
        [6620, 3960],
        [6850, 3710],
        [7120, 3710],
        [7370, 3960],
        [7700, 3960],
      ])
        driveTo(s, ...waypoint)
      assert.equal(s.progress.route, route)
      assert.equal(s.progress.stage, 'port')
      if (route === 'east') {
        assert.equal(s.tanks.filter((t) => t.group === 'bridge').length, 2)
        // Meet the convoy at the east span and clear the ambush.
        driveTo(s, 7700, 2720)
        driveTo(s, 7700, 3960)
      }
      for (const waypoint of [
        [8020, 3960],
        [8260, 4280],
        [8260, 4500],
        [8500, 4740],
        [8500, 5600],
      ])
        driveTo(s, ...waypoint)
      if (route === 'east') {
        // Repair before calling in the counterattack.
        driveTo(s, 7736, 5600)
        driveTo(s, 7736, 5503)
        coast(s, 180)
        assert.equal(s.jeep.health, 6)
        coast(s, 110, 1)
      } else driveTo(s, 7800, 5600)
      driveTo(s, 8870, 5600)
      assert.equal(s.progress.stage, 'defend')
      assert.equal(s.tanks.filter((t) => t.group === 'counter').length, 2)
      for (const waypoint of [
        [8500, 5600],
        [8500, 5030],
        [8500, 5600],
        [8200, 5600],
        [8870, 5600],
      ])
        driveTo(s, ...waypoint)
      assert.equal(s.progress.stage, 'complete')
      assert.equal(s.progress.convoy, convoyLimit(route))
      assert.equal(s.traffic.buses.length, 2)
      assert.ok(s.traffic.buses.every((b) => b.pos.x > 9120))
      const elapsed = s.progress.elapsed
      stepOperation(s, idle, dt)
      assert.equal(s.progress.elapsed, elapsed)
    })
  }
}

test('workshop needs an uninterrupted stop, shows a working crew and only adds a plate once', () => {
  const s = startOperation(region)
  const bay = region.garages.find((g) => g.truck === undefined)
  s.jeep.pos = { x: bay.x, y: bay.y }
  s.jeep.health = 2
  const v = createVehicleVisuals()
  const view = camera(s.jeep.pos, 800, 540)
  const geometry = () => actorGeometry(s, v, view)
  const baseline = geometry().jeepStart
  const unmodified = geometry().airStart
  s.jeep.vel.x = 45
  service(s, 2)
  assert.equal(s.serviceTime, 0)
  s.jeep.vel.x = 0
  service(s, 0.7)
  assert.equal(s.jeep.health, 2)
  const crew = geometry()
  assert.ok(crew.jeepStart > baseline)
  assert.ok(crew.vertices.every(Number.isFinite))
  service(s, 0.1)
  assert.notDeepEqual(geometry().vertices, crew.vertices)
  s.jeep.hitFlash = 200
  service(s, 0.1)
  assert.equal(s.serviceTime, 0)
  assert.equal(geometry().jeepStart, baseline)
  s.jeep.hitFlash = 0
  service(s, 1)
  s.jeep.pos.x += 80
  service(s, 1)
  assert.equal(s.serviceTime, 0)
  assert.equal(s.jeep.health, 2)
  assert.equal(s.garageHints, true)
  s.jeep.pos.x -= 80
  service(s, serviceSeconds)
  assert.equal(s.garageHints, false)
  assert.equal(s.jeep.health, 5)
  assert.equal(geometry().jeepStart, baseline)
  assert.ok(geometry().airStart > unmodified)
  assert.ok(s.savePending)
  const reload = startOperation(region, decodeProgress(JSON.stringify(s.progress)))
  assert.equal(reload.garageHints, false)
  reload.jeep.health = 1
  reload.jeep.pos = { ...s.jeep.pos }
  service(reload, serviceSeconds)
  assert.equal(reload.jeep.health, 5)
  assert.deepEqual(reload.progress.serviced, [bay.id])
  assert.equal(reload.flash, 'Repairs complete')
})

test('mobile repairs follow a displaced truck and two distinct upgrades improve the gun', () => {
  const s = startOperation(region)
  const [a, b] = region.garages.filter((g) => g.truck !== undefined)
  const truck = s.traffic.models[a.truck].body
  s.jeep.health = 2
  s.jeep.pos = { x: a.x, y: a.y }
  truck.pos.x += 125
  truck.angle += Math.PI / 2
  service(s, serviceSeconds)
  assert.equal(s.jeep.health, 2)
  assert.equal(s.progress.weapon, 0)
  assert.equal(s.garageHints, true)
  s.jeep.pos = bayPose(s, a)
  service(s, serviceSeconds)
  assert.equal(s.garageHints, false)
  assert.equal(s.jeep.health, 4)
  assert.equal(s.progress.weapon, 1)
  const shoot = () => {
    const live = startOperation(region, decodeProgress(JSON.stringify(s.progress)))
    stepOperation(live, { ...idle, tap: true }, dt)
    const { vel, life } = live.bullets[0]
    return { speed: Math.hypot(vel.x, vel.y), life, reload: live.reload }
  }
  const base = startOperation(region)
  stepOperation(base, { ...idle, tap: true }, dt)
  const rapid = shoot()
  assert.ok(rapid.reload < base.reload)
  s.jeep.pos = bayPose(s, b)
  service(s, serviceSeconds)
  const fast = shoot()
  assert.equal(fast.reload, rapid.reload)
  assert.ok(fast.speed > rapid.speed)
  assert.ok(fast.life < rapid.life)
  assert.equal(s.progress.weapon, 2)
})

test('pre-garage saves retain extra armor and start with the original gun', () => {
  const old = { ...startOperation(region).progress, armor: 6, used: [1, 5] }
  delete old.serviced
  delete old.weapon
  const saved = decodeProgress(JSON.stringify(old))
  assert.equal(saved.weapon, 0)
  assert.deepEqual(saved.serviced, [])
  assert.equal(startOperation(region, saved).jeep.health, 6)
})
