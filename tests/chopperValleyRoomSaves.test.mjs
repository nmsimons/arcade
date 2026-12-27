import test from 'node:test'
import assert from 'node:assert/strict'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { cottageRooms } from '../src/games/chopperValley/lakeBuildings.ts'
import { mainStreet, neighbours, riverside } from '../src/games/chopperValley/district.ts'
import { cottages } from '../src/games/chopperValley/lake.ts'
import { local, worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { walkAt, landing } from '../src/games/chopperValley/buildings/walking.ts'
import { sill } from '../src/games/chopperValley/errands.ts'
import { LiveMesh } from '../src/games/chopperValley/geometry.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { footing } from '../src/games/chopperValley/traversal.ts'

function day() {
  let data
  const store = {
    getItem: () => data ?? null,
    setItem: (_, value) => {
      data = value
    },
  }
  const session = workingSession(store)
  for (let i = 0; i < 160; i++) session.tick(neutral(), 0)
  return {
    f: session.flight,
    session,
    reload(edit) {
      session.save()
      if (edit) {
        const saved = JSON.parse(data)
        edit(saved.state)
        data = JSON.stringify(saved)
      }
      const copy = workingSession(store)
      assert.ok(copy.resumed, copy.warning)
      return copy
    },
  }
}

test('a jump beside the rear jamb at Pike Hardware can walk clear before and after a reload', () => {
  const { f, session, reload } = day()
  const angle = Math.PI / 2 - .15
  const toward = { x: .51 * Math.cos(angle), y: .51 * Math.sin(angle) }
  Object.assign(f.pilot, { x: 324.7, y: 94.3, z: 0, yaw: angle })
  for (let i = 0; i < 2; i++) f.rooms.update(f, 1 / 60)
  stand(f.pilot)
  for (let i = 0; i < 110; i++) {
    // With a normal fall he lands sooner and brakes on the pavement.
    // Finish the last few inches on foot to reach the same jamb as the old save.
    const walk = i < 64 ? { ...toward, jump: i >= 7 && i < 25 } : { x: 0, y: 0 }
    session.tick({ ...neutral(), walk }, 0)
    if (i === 60) assert.equal(f.pilot.travel.mode, 'ground')
  }
  const copy = reload()
  const old = reload(state => Object.assign(state.pilot, { x: 325.54594085, y: 95.31, z: 0 }))
  for (const s of [session, copy, old]) {
    const g = s.flight, p = g.pilot
    assert.equal(g.rooms.cut?.lot, mainStreet.hardware.lot)
    assert.equal(g.rooms.name, '')
    assert.ok(Math.abs(p.y - 95.31) < .1 && Math.abs(p.x - 325.546) < .1)
    assert.equal(footing(g, p.x, p.y, p.z), 0)
    for (let i = 0; i < 60; i++) s.tick({ ...neutral(), walk: { x: 0, y: -1 } }, 0)
    assert.ok(p.y < 93.3)
    assert.equal(p.travel.mode, 'ground')
  }
})

test('a full sprint onto the Valley Produce awning stops clear of the low roof, including in old saves', () => {
  const { f, session, reload } = day()
  Object.assign(f.pilot, { x: 309.4, y: 111.12, z: 0, yaw: -Math.PI / 2 })
  for (let i = 0; i < 2; i++) f.rooms.update(f, 1 / 60)
  stand(f.pilot)
  for (let i = 0; i < 110; i++) {
    const walk = { x: 0, y: i < 60 ? -1 : 0, jump: i >= 7 && i < 25 }
    session.tick({ ...neutral(), walk }, 0)
    if (i === 20) assert.equal(f.pilot.travel.mode, 'vault')
  }
  const old = reload(state => Object.assign(state.pilot, { y: 109.29043672, z: 3.26956328 }))
  for (const s of [session, old]) {
    const g = s.flight, p = g.pilot
    assert.equal(p.travel.mode, 'ground')
    assert.ok(p.z > 3 && p.z < 3.3)
    assert.equal(footing(g, p.x, p.y, p.z), p.z)
    const x = p.x
    for (let i = 0; i < 42; i++) s.tick({ ...neutral(), walk: { x: .5, y: 0 } }, 0)
    assert.ok(p.x - x > 1)
  }
})

function position(f, lot, level, xy, rise = walkAt(lot)(level).floor.z) {
  f.rooms = cottageRooms()
  Object.assign(f.pilot, worldPoint(lot, xy.x, xy.y), { z: lot.z + sill + rise })
  f.rooms.resume(f, level)
  stand(f.pilot)
}

test('a checkpoint under a log pile recovers on stable timber without restarting the shift', () => {
  const { f, reload } = day()
  for (const [x, y] of [[-18, -90.19], [26.5, -511.9]]) {
    Object.assign(f.pilot, { x, y, z: 0, yaw: 0 })
    stand(f.pilot)
    const session = reload()
    const p = session.flight.pilot
    assert.equal(session.flight.time, f.time)
    assert.ok(Math.hypot(p.x - x, p.y - y) < 1.3)
    assert.ok(p.z > 2.4 && p.feet.every(foot => foot.z === p.z))
    for (let i = 0; i < 148; i++) session.tick({ ...neutral(), walk: { x: 0.34, y: 0 } }, 0)
    assert.ok(p.x > x + 5)
    assert.equal(p.travel.mode, 'ground')
    assert.equal(p.z, 0)
  }
})

test('old saves inside the mill stock, a rail or the gap beside the freight clerk resume on clear footing', () => {
  const { f, reload } = day()
  for (const [x, y, z, height] of [[-6.6, -78.1, 0, 1.35], [15.8, 3, 0, 0], [51.12, 562.57, 1.04, 1.04]]) {
    Object.assign(f.pilot, { x, y, z, yaw: Math.PI / 2 })
    stand(f.pilot)
    const copy = reload()
    const p = copy.flight.pilot
    assert.equal(copy.flight.time, f.time)
    assert.equal(p.z, height)
    assert.ok(p.feet.every(foot => foot.z === height))
    assert.ok(Math.hypot(x - p.x, y - p.y) < 0.6)
    for (let i = 0; i < 100; i++) copy.tick({ ...neutral(), walk: { x: 0, y: 0.32 } }, 0)
    assert.ok(p.y > y + 4)
    assert.equal(p.z, z)
  }
})

test('a saved upstairs walk loads into the same open room above the street', () => {
  const { f, reload } = day()
  for (const lot of [
    cottages[1],
    mainStreet.bakery.lot,
    mainStreet.hardware.lot,
    mainStreet.hotel.lot,
    neighbours.orchard.lot,
    neighbours.homestead.lot,
  ]) {
    const nav = walkAt(lot)(1)
    const bedroom = nav.floor.rooms.find((r) => /bedroom|guest room/i.test(r.name))
    const point = nav.route(landing(nav.floor, -1), bedroom, 1.54).at(-1)
    position(f, lot, 1, point)
    const session = reload()
    const { rooms, pilot } = session.flight
    assert.equal(rooms.cut?.lot, lot)
    assert.equal(rooms.level, 1)
    assert.equal(rooms.name, bedroom.name, lot.id)
    assert.equal(rooms.enclosed, 1)
    for (let n = 0; n < 50; n++) session.tick(neutral(), 0)
    assert.equal(rooms.cut.lot, lot)
    assert.equal(pilot.z, f.pilot.z)
    assert.equal(pilot.floor(pilot.x, pilot.y), pilot.z)
  }
})

test('both halves of a saved flight of stairs keep their tread height in either direction', () => {
  const { f, reload } = day()
  for (const lot of [mainStreet.hotel.lot, mainStreet.bakery.lot]) {
    const { height, stair } = walkAt(lot)(0).floor
    for (const level of [0, 1]) {
      for (const t of [0.18, 0.55, 0.91]) {
        position(f, lot, level, { x: stair.x, y: stair.d * (0.5 - t) }, height * t)
        const session = reload()
        const { rooms, pilot } = session.flight
        assert.equal(rooms.name, 'Stairs')
        assert.ok(Math.abs(pilot.z - pilot.floor(pilot.x, pilot.y)) < 0.001)
        assert.ok(Math.abs(pilot.z - pilot.tread(pilot.x, pilot.y).z) < 0.18)
        for (let n = 0; n < 12; n++) session.tick(neutral(), 0)
        assert.equal(rooms.name, 'Stairs')
        assert.ok(Math.abs(pilot.z - f.pilot.z) < 0.001)
      }
    }
  }
})

test('an old save under new furniture gets the nearest clear floor, keeping the shift intact', () => {
  const { f, reload } = day()
  const lot = neighbours.pilot.lot
  const nav = walkAt(lot)(0)
  const shower = nav.floor.props.find((p) => p.item === 'shower')
  const shift = reload((save) => {
    Object.assign(save.pilot, worldPoint(lot, shower.x, shower.y))
    const art = save.staff.find((p) => p.id === 'art')
    delete art.routeSize
    // His old walk ended with fewer corners before the kitchen changed.
    Object.assign(art.trip, { next: 11, wait: null, duration: null, action: 'Checking the water trough' })
  }).flight
  const { pilot, rooms } = shift
  const point = local(lot, pilot.x, pilot.y)
  assert.equal(rooms.cut.lot, lot)
  assert.ok(nav.clear(point))
  assert.ok(Math.hypot(point.x - shower.x, point.y - shower.y) < 1.25)
  assert.equal(pilot.z, f.pilot.z)
  assert.equal(shift.time, f.time)
  assert.deepEqual(shift.day.jobs, f.day.jobs)
  const art = shift.staff.find((a) => a.profile.id === 'art')
  assert.equal(art.trip.next, art.trip.path.length)
  assert.equal(art.trip.inside, riverside.stable.lot)
  assert.equal(art.trip.wait, Infinity)
})

test('hotel guests and the innkeeper stay on their storeys as the pilot changes floors', () => {
  const { f } = day()
  const lot = mainStreet.hotel.lot
  const { height, stair } = walkAt(lot)(0).floor
  const mesh = new LiveMesh()
  const check = (from, to, storey) => {
    const floor = lot.z + sill + height * storey
    let low = Infinity,
      high = -Infinity
    for (let i = from + 2; i < to; i += 5) {
      low = Math.min(low, mesh.buffer[i] - floor)
      high = Math.max(high, mesh.buffer[i] - floor)
    }
    assert.ok(low > -0.033 && low < 0.045, 'doors and boots meet floor ' + storey)
    assert.ok(high > 1.48 && high < 2.13, 'only the occupants of floor ' + storey)
  }
  // On descent the walking level is still 1 when the room underneath
  // becomes visible. A guest drawn in both passes floats over the bar.
  for (const level of [0, 1])
    for (const t of [0.08, 0.6, 0.96]) {
      position(f, lot, level, { x: stair.x, y: stair.d * (0.5 - t) }, height * t)
      assert.equal(f.rooms.name, 'Stairs')
      const parcel = worldPoint(lot, 0, 1)
      assert.equal(f.rooms.contains(parcel.x, parcel.y, lot.z + sill + height), t > 0.89)
      const blend = !!f.rooms.cut.landing
      assert.equal(blend, t === 0.6)
      mesh.length = 0
      f.rooms.draw(mesh, f, undefined, true)
      if (blend) {
        check(mesh.storeyStart, mesh.storeyEnd, 0)
        check(mesh.storeyEnd, mesh.upperStoreyEnd, 1)
      } else check(0, mesh.length, Number(t > 0.5))
    }
})

test('the end rail closes only the drop on the highest landing, even on reload', () => {
  const { f } = day()
  for (const lot of [cottages[1], mainStreet.hotel.lot, mainStreet.bakery.lot, mainStreet.hardware.lot]) {
    const { stair } = walkAt(lot)(1).floor
    const end = stair.d / 2
    function surface(y) {
      const q = worldPoint(lot, stair.x, y)
      return f.rooms.surface(q.x, q.y)
    }
    position(f, lot, 1, { x: stair.x, y: end + 0.56 })
    assert.equal(surface(end + 0.18), null)
    assert.ok(Number.isFinite(surface(end + 0.38)))
    assert.ok(Number.isFinite(surface(-end - 0.18)))
    position(f, lot, 1, { x: stair.x, y: end + 0.06 })
    assert.ok(walkAt(lot)(1).clear(local(lot, f.pilot.x, f.pilot.y)))
    position(f, lot, 0, { x: stair.x, y: end + 0.56 })
    assert.ok(Number.isFinite(surface(end + 0.18)))
  }
})
