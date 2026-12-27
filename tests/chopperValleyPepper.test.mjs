import assert from 'node:assert/strict'
import test from 'node:test'
import { ballRadius } from '../src/games/chopperValley/ball.ts'
import { flightSeat } from '../src/games/chopperValley/aircraft.ts'
import { practiceSession, workingSession } from '../src/games/chopperValley/autosave.ts'
import { frontDoor } from '../src/games/chopperValley/boarding.ts'
import { local, worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { landing, walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { activity } from '../src/games/chopperValley/crew.ts'
import { canPetPepper, updatePepper } from '../src/games/chopperValley/pepper.ts'
import { mainStreet, neighbours, riverside } from '../src/games/chopperValley/district.ts'
import { aussieScale, gait, pawArc } from '../src/games/chopperValley/dogMotion.ts'
import { reconnect } from '../src/games/chopperValley/dogPath.ts'
import { seatPose } from '../src/games/chopperValley/dogRide.ts'
import { drawDog } from '../src/games/chopperValley/dogs.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { LiveMesh } from '../src/games/chopperValley/geometry.ts'
import { outdoorPose } from '../src/games/chopperValley/traversalPose.ts'
import { waterLevel } from '../src/games/chopperValley/lake.ts'
import { cabVisit, canExit, insideTruck, truckStep } from '../src/games/chopperValley/pickup.ts'
import { crossingTime, pepperDoor, doorway } from '../src/games/chopperValley/pilot.ts'
import { payload } from '../src/games/chopperValley/supplies.ts'
import { streetGround, walkingHeight } from '../src/games/chopperValley/valley.ts'
import { atDesk } from '../src/games/chopperValley/workingDay.ts'

// There's no room to open the driver's door here.
const blockedDoor = { x: -18, y: 12, c: 1, s: 0, z: streetGround(-18, 12) }
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
function shift() {
  let saved = null
  const store = { getItem: () => saved, setItem: (_, s) => (saved = s) }
  let session = workingSession(store)
  return {
    get f() {
      return session.flight
    },
    run(seconds, controls = () => ({})) {
      for (let i = 0; i < Math.round(seconds / dt); i++)
        session.tick({ ...neutral(), ...controls(session.flight, i) }, 0)
    },
    restore() {
      const dog = JSON.stringify(session.flight.pepper)
      session.save()
      session = workingSession(store)
      assert.ok(session.resumed)
      assert.equal(session.warning, '')
      assert.deepEqual(JSON.parse(JSON.stringify(session.flight.pepper)), JSON.parse(dog))
    },
  }
}

function approach(x, y, pace = 0.32) {
  return ({ pilot: p }) => {
    const length = gap(p, { x, y })
    const speed = Math.min(pace, length * 0.48)
    const scale = length > 0.22 ? speed / length : 0
    return { walk: { x: (x - p.x) * scale, y: (y - p.y) * scale } }
  }
}

test('Pepper wakes beside the stove, comes to the pilot for a head scratch and follows through the front door', () => {
  const game = shift()
  const dog = game.f.pepper
  assert.equal(dog.nap, 1)
  assert.notEqual(dog, game.f.dog)
  game.run(2.5)
  assert.equal(dog.nap, 0)
  assert.equal(atDesk(game.f), 'bed')
  assert.ok(dog.interest > 0.91)
  game.run(1.32, approach(-26.05, 24, 0.22))
  assert.equal(atDesk(game.f), undefined)
  assert.ok(canPetPepper(game.f))
  game.run(1.56, (_, i) => ({ action: !i }))
  assert.equal(atDesk(game.f), undefined)
  assert.ok(dog.pet > 1 && dog.sit > 0.96)
  assert.ok(Math.abs(gap(game.f.pilot, dog) - 0.93) < 0.05)
  game.restore()
  game.run(0.92, approach(-27, 22.48))
  assert.equal(game.f.pepper.pet, 0)
  game.run(3.75, approach(-27, 16, 0.28))
  game.run(1.8)
  const f = game.f,
    d = f.pepper
  assert.ok(!f.rooms.cut)
  assert.ok(d.y < 18 && Math.abs(d.x + 27) < 0.33)
  assert.ok(gap(f.pilot, d) > 0.9 && gap(f.pilot, d) < 1.8)
  assert.equal(d.sit, 1)
})

test('coming home off centre, the pilot and Pepper clear either door and reach the bed', () => {
  const home = neighbours.pilot.lot
  const doors = walkAt(home)(0).floor.doors.filter(door => door.outside)
  assert.equal(doors.length, 2)
  for (const door of doors) for (const offset of [-.78, .78]) {
    const game = shift()
    game.run(2.5)
    const { pilot: p, pepper: dog, rooms } = game.f
    const sill = worldPoint(home, door.x, door.y)
    const inward = Math.sign(home.y - sill.y)
    const x = sill.x + offset, y = sill.y - 3 * inward
    Object.assign(p, { x, y, z: 0, yaw: inward * Math.PI / 2 })
    rooms.update(game.f, dt)
    rooms.update(game.f, dt)
    stand(p)
    Object.assign(dog, { x, y: y - 1.25 * inward, z: 0, yaw: p.yaw, awake: true, nap: 0 })
    // Walk straight from the edge of the porch, without nudging sideways.
    game.run(3.75, () => (p.y - sill.y) * inward < 1.61 ? { walk: { x: 0, y: .38 * inward } } : {})
    assert.equal(rooms.cut?.lot, home)
    assert.ok((p.y - sill.y) * inward > 1.6)
    assert.ok((dog.y - sill.y) * inward > .71)
    assert.ok(gap(p, dog) > .78)
    // Pepper is still sitting within the inward swing of the leaf.
    assert.equal(rooms.open, true)
    game.run(2, approach(sill.x, sill.y + 3.5 * inward, .38))
    assert.equal(rooms.open, false)
    // Back out with Pepper behind us, then return at an angle.
    game.run(2, approach(sill.x + offset, sill.y - 1.6 * inward, .46))
    assert.ok((p.y - sill.y) * inward < -.9)
    game.restore()
    game.run(2.5, approach(sill.x, sill.y + 1.8 * inward, .5))
    if (inward > 0) game.run(2.2, approach(-27, 24, .43))
    game.run(2.8, approach(-26, 25.55))
    game.run(1.8)
    const f = game.f, d = f.pepper
    assert.equal(atDesk(f), 'bed')
    assert.equal(d.lost, false)
    assert.ok(f.rooms.contains(d.x, d.y, d.z))
  }
})

test('Pepper stretches on the rug, rises without sinking through it and keeps a silhouette from the air', () => {
  const game = shift()
  const { f } = game,
    d = f.pepper
  const m = new LiveMesh()
  function height() {
    m.length = 0
    drawDog(m, f, d, true)
    let top = 0,
      bottom = Infinity
    for (let i = 2; i < m.length; i += 5) {
      const h = m.buffer[i] - d.z
      top = Math.max(top, h)
      bottom = Math.min(bottom, h)
    }
    assert.ok(Math.abs(bottom) < 0.017)
    return top
  }
  const asleep = height()
  game.run(1)
  const stretching = height()
  game.run(1.3)
  const alert = height()
  assert.ok(Math.abs(aussieScale - 0.736) < 1e-8)
  assert.ok(stretching > asleep + 0.12 && alert > stretching + 0.07)
  const close = m.length
  m.pixelsPerMetre = 19
  assert.ok(Math.abs(height() - alert) < 0.06)
  assert.ok(m.length < close * 0.55)
  m.pixelsPerMetre = 6
  assert.ok(Math.abs(height() - alert) < 0.075)
  assert.ok(m.length > 0 && m.length < close * 0.25)
})

function company(offset, stage = 'guide') {
  const session = practiceSession('arm')
  const f = session.flight
  const r = f.day.jobs.find(j => j.rescue).rescue
  const guest = f.staff.find(a => a.profile.id === r.id)
  const d = f.pepper
  r.stage = stage
  Object.assign(f.pilot, { mode: 'walking', x: 4, y: 10, z: 0, yaw: 0, focus: 1 })
  Object.assign(guest, { trip: undefined, x: 2.52, y: 10, z: 0, yaw: 0 })
  Object.assign(d, { x: 1.32, y: 10 + offset, z: 0, yaw: 0, sit: 0, nap: 0, awake: true, ride: undefined, trail: [] })
  stand(f.pilot, true)
  stand(guest, true)
  f.rooms.resume(f, 0)
  return { f, d, guest, session }
}

test('Pepper slips through the treatment aisle and catches up before Jason leaves the hospital', () => {
  const { f, d } = company(0, 'treated')
  const { lot } = riverside.surgery
  const nav = walkAt(lot, f.day)(0)
  const at = (x, y) => ({ ...worldPoint(lot, x, y), z: lot.z + .075 })
  // The cot, first aid box and staff leave no room for the usual wide berth.
  const place = (id, x, y) => Object.assign(f.staff.find(a => a.profile.id === id), at(x, y), { trip: undefined })
  f.staff = [place('sal', -6.18, -3.83), place('anita', -5.5, -2.92), place('lucia', -7.29, -3.66)]
  Object.assign(f.pilot, at(-4.5, -3.32))
  Object.assign(d, at(-6.12, -3.05), { yaw: lot.turn })
  f.rooms.resume(f, 0)
  const hall = at(0, -3.25)
  for (let i = 0; i < 270; i++) {
    if (i > 60 && f.pilot.x > hall.x) f.pilot.x -= 2.4 * dt
    const before = local(lot, d.x, d.y)
    f.time += dt
    updatePepper(f, dt)
    const after = local(lot, d.x, d.y)
    assert.ok(nav.clear(after) && nav.direct(before, after))
    assert.ok(gap(before, after) < .2)
    for (const a of f.staff) assert.ok(gap(d, a) >= .49)
  }
  assert.equal(f.rooms.showing.lot, lot)
  assert.ok(gap(d, hall) < 1.5)
})

test('Pepper runs around a stationary group outside, including a passenger waiting to board', () => {
  const { f, d, guest } = company(0, 'treated')
  const others = f.staff.filter(a => a !== guest).slice(0, 2)
  f.staff = others
  f.riders = [{ person: guest, mode: 'waiting' }]
  const people = [others[0], guest, others[1]]
  for (const [i, a] of people.entries()) Object.assign(a, { x: 4, y: 10 + (i - 1) * 1.1, z: 0, trip: undefined })
  Object.assign(f.pilot, { x: 7, y: 10 })
  d.trail = Array.from({ length: 28 }, (_, i) => ({ x: 1.6 + i * .2, y: 10, z: 0 }))
  for (let i = 0; i < 240; i++) {
    const before = { x: d.x, y: d.y }
    f.time += dt
    updatePepper(f, dt)
    assert.ok(gap(d, before) < .23)
    for (const a of people) assert.ok(gap(d, a) > .73)
  }
  assert.ok(gap(d, f.pilot) < 1.5)
})

test('Pepper passes an escort on both sides, turns at the fence and never walks through their legs', () => {
  for (const offset of [0, .3, -.3, .8, -1]) {
    const { d, guest, session } = company(offset)
    let min = Infinity, max = -Infinity
    for (let i = 0; i < 660; i++) {
      const before = { x: d.x, y: d.y }
      const walk = i < 150 ? { x: .55, y: 0 } : i > 386 && i < 500 ? { x: -.5, y: .1 } : { x: 0, y: 0 }
      session.tick({ ...neutral(), walk }, 0)
      assert.ok(gap(guest, d) > .6, 'escort overlap on step ' + i)
      assert.ok(gap(before, d) < .24, 'a detour must be run on foot')
      if (gap(guest, d) < 2) {
        min = Math.min(min, d.y - guest.y)
        max = Math.max(max, d.y - guest.y)
      }
    }
    assert.ok(Math.max(-min, max) > .85)
  }
})

test('Pepper springs up to a stopped guest, touches with her paws and drops back without moving the guest', () => {
  for (const stage of ['guide', 'escort']) {
    const { f, d, guest, session } = company(.46, stage)
    const m = new LiveMesh()
    let contact = false, landed = false, stamp
    for (let i = 0; i < 330; i++) {
      session.tick(neutral(), 0)
      assert.ok(gap(guest, d) > .6)
      if (d.lastHello) stamp ??= d.lastHello
      assert.equal(d.lastHello, stamp)
      if (d.hello?.up === 1 && !contact) {
        m.length = 0
        drawDog(m, f, d, true)
        let bottom = Infinity, closest = Infinity
        for (let k = 0; k < m.length; k += 5) {
          const z = m.buffer[k + 2]
          bottom = Math.min(bottom, z)
          if (z > .54 && z < .84) closest = Math.min(closest, Math.hypot(m.buffer[k] - guest.x, m.buffer[k + 1] - guest.y))
        }
        assert.ok(bottom > .06)
        assert.ok(closest > .055 && closest < .22, 'front paws reach the guest’s thigh')
        assert.ok(guest.speed < .65)
        assert.equal(guest.injury.kind, 'arm')
        contact = true
      }
      if (contact && d.hello?.phase === 'away' && gap(guest, d) > 1) landed = true
    }
    assert.ok(contact && landed)
    assert.equal(f.day.jobs.find(j => j.rescue).rescue.stage, stage)
    assert.equal(f.riders.length, 0)
  }
})

test('at a gallop Pepper’s hind paws pass outside the forepaws as she gathers', () => {
  const d = { ...shift().f.pepper, speed: 7, nap: 0, sit: 0, footfalls: undefined }
  const gaitCycle = gait(d)
  for (const side of [-1, 1]) {
    let passed = false
    for (let i = 0; i < 60; i++) {
      d.stride = i / 60
      const fore = pawArc(d, gaitCycle, side, true)
      const rear = pawArc(d, gaitCycle, side, false)
      if (rear.x <= fore.x) continue
      assert.ok(side * (rear.y - fore.y) * aussieScale > .05)
      passed = true
    }
    assert.ok(passed)
  }
})

test('loaded paws stay planted when Pepper brakes and turns to follow the pilot', () => {
  const game = shift(),
    f = game.f,
    d = f.pepper,
    p = f.pilot
  Object.assign(p, { x: -4.7, y: 8, z: 0, yaw: 0 })
  stand(p)
  Object.assign(d, { x: -6, y: 8, z: 0, yaw: 0, nap: 0, sit: 0, awake: true })
  f.time = 3
  f.rooms.resume(f, 0)
  const marks = [
    [0, 1, 8, 0.42],
    [1.46, 3.5, 9, 0.4],
    [2.5, 3.5, 10, 0.37],
    [3, -2.5, 10, 0.5],
  ]
  let last = [],
    contacts = 0,
    recovery = false
  game.run(6, (world, i) => {
    const g = gait(d)
    const c = Math.cos(d.yaw),
      s = Math.sin(d.yaw)
    last = (d.footfalls?.paws ?? []).map((paw, index) => {
      if (paw.lift && Math.abs(d.footfalls.turn) > 0.3) recovery = true
      if (!paw.planted) return
      const { x, y } = pawArc(d, g, index < 2 ? -1 : 1, index % 2 === 0)
      const point = {
        x: d.x + aussieScale * (c * x - s * y) + paw.dx,
        y: d.y + aussieScale * (s * x + c * y) + paw.dy,
      }
      if (last[index]) {
        contacts++
        assert.ok(gap(point, last[index]) < 1e-6)
      }
      return point
    })
    if (marks.length && gap(p, { x: marks[0][1], y: marks[0][2] }) < 0.23) marks.shift()
    if (!marks.length || i * dt < marks[0][0]) return {}
    const [, x, y, speed] = marks[0]
    return approach(x, y, speed)(world)
  })
  assert.ok(contacts > 120 && recovery)
  assert.ok(d.x < 0 && Math.cos(d.yaw) < -0.82)
})

test('Pepper stays on the connecting stairs in both room passes and steps aside on a reversal', () => {
  for (const [lot, turn] of [
    [mainStreet.hardware.lot, 180],
    [mainStreet.hotel.lot, 260],
  ]) {
    const game = shift(),
      f = game.f,
      p = f.pilot,
      d = f.pepper
    // Leave only the dog in the indoor actor batch.
    f.staff = []
    f.time = 3
    const floor = walkAt(lot)(0).floor,
      stairs = floor.stair
    const at = landing(floor, 1),
      dir = lot.turn ? 1 : -1
    Object.assign(p, worldPoint(lot, stairs.x, at.y + 0.31), { z: lot.z + 0.075, yaw: (dir * Math.PI) / 2 })
    stand(p)
    f.rooms.resume(f, 0)
    Object.assign(d, worldPoint(lot, stairs.x, at.y + 1.1), { z: p.z, yaw: p.yaw, awake: true, nap: 0 })
    const mesh = new LiveMesh()
    let high = 0,
      closest = Infinity
    game.run(11, (_, i) => {
      const q = local(lot, d.x, d.y)
      const t = 0.5 - q.y / stairs.d
      high = Math.max(high, t)
      closest = Math.min(closest, gap(p, d))
      if (t > 0.01 && t < 0.99) {
        assert.ok(Math.abs(d.z - lot.z - 0.075 - floor.height * t) < 0.055)
        assert.ok(Math.abs(q.x - stairs.x) < stairs.w / 2 - 0.15)
        for (const level of [0, 1]) {
          mesh.length = 0
          activity(mesh, f, 0, undefined, true, level)
          assert.ok(mesh.length > 0, 'Missing from storey ' + level + ' at ' + t)
        }
      }
      const y = local(lot, p.x, p.y).y
      const speed =
        i < turn ? (y > -stairs.d / 2 - 1.78 ? 0.235 : 0) : i > turn + 60 && y < stairs.d / 2 + 1.62 ? -0.25 : 0
      return { walk: { x: 0, y: dir * speed } }
    })
    if (turn === 180) assert.ok(high > 0.5 && high < 1)
    else assert.ok(high > 1)
    assert.ok(closest > 0.45)
    assert.ok(Math.abs(d.z - lot.z - 0.075) < 0.01)
  }
})

test('on the narrow jetty Pepper greets Stanley and gives the pilot room to turn around', () => {
  const game = shift(),
    f = game.f,
    p = f.pilot,
    d = f.pepper
  const x = -1127,
    y = -258.1
  Object.assign(p, { x, y, z: 23.72, yaw: Math.PI / 2 })
  stand(p)
  Object.assign(d, { x, y: y - 1.36, z: p.z, yaw: p.yaw, awake: true, nap: 0 })
  f.time = 3
  f.rooms.resume(f, 0)
  let closest = Infinity,
    greeted = false
  game.run(10, (world, i) => {
    closest = Math.min(closest, gap(p, d), gap(d, f.dog))
    assert.ok(Math.abs(x - d.x) < 0.82 && Math.abs(d.z - 23.72) < 0.01)
    if (gap(d, f.dog) < 1.3 && d.interest > 1.2 && d.gaze < 0 && f.dog.gaze < 0) greeted = true
    return i < 300 ? approach(x, -248.4, 0.31)(world) : approach(x, y, 0.34)(world)
  })
  assert.ok(closest > 0.53)
  assert.ok(greeted)
  assert.ok(gap(d, p) < 1.4 && d.y < -256 && d.sit === 1)
})

test('Pepper waits on the cut bank while the pilot swims and catches up on the return walk', () => {
  const game = shift(),
    f = game.f,
    p = f.pilot,
    d = f.pepper
  Object.assign(p, { x: 5, y: -7.5, z: 0, yaw: -Math.PI / 2 })
  stand(p)
  f.rooms.resume(f, 0)
  f.time = 3
  Object.assign(d, { x: 5, y: -6.2, z: 0, nap: 0, awake: true, yaw: p.yaw })
  game.run(3.5, (_, i) => {
    assert.ok(d.z > waterLevel(d.x))
    return { walk: { x: 0, y: i < 132 ? -1 : 0 } }
  })
  assert.equal(p.travel.mode, 'swim')
  assert.ok(d.lost && d.speed === 0 && d.y < -9)
  game.run(6, () => ({ walk: { x: 0, y: p.y < -5 ? 0.46 : 0 } }))
  assert.equal(p.travel.mode, 'ground')
  assert.equal(d.lost, false)
  assert.ok(d.y > -6.1 && gap(p, d) < 1.5)
})

function assertBallistic(points) {
  assert.ok(points.length > 9)
  for (let i = 2; i < points.length; i++) {
    const acceleration = (key) => (points[i][key] - 2 * points[i - 1][key] + points[i - 2][key]) / (dt * dt)
    assert.ok(Math.hypot(acceleration('x'), acceleration('y')) < 1e-6)
    assert.ok(Math.abs(acceleration('z') + 22) < 1e-6)
  }
}

for (const post of [false, true])
  test(
    'Pepper tucks her paws over a ' +
      (post ? 'fence post' : 'rail') +
      ' in one continuous running arc across a save',
    () => {
      const game = shift(),
        f = game.f,
        x = post ? 15.8 : 16.7
      const p = f.pilot,
        d = f.pepper
      Object.assign(p, { x, y: 8.65, z: 0, yaw: Math.PI / 2 })
      stand(p)
      Object.assign(d, { x, y: 7.18, z: 0, yaw: Math.PI / 2, awake: true, nap: 0 })
      f.time = 3
      f.rooms.resume(f, 0)
      // The same search may not launch a dog up a cliff.
      assert.equal(reconnect(f, d, { x: d.x + 1, y: d.y, z: d.z + 8 }), undefined)
      const m = new LiveMesh(),
        flight = []
      m.pixelsPerMetre = 65
      let clearance = Infinity,
        high = 0
      for (let i = 0; i < 180; i++) {
        game.run(dt, () => (i < 130 ? { walk: { x: 0, y: 0.55, jump: i >= 23 && i < 58 } } : {}))
        const world = game.f,
          { pepper: dog } = world
        if (dog.jump) {
          const { x, y, z } = dog
          flight.push({ x, y, z })
          high = Math.max(high, z)
          assert.ok(dog.speed > 4.7)
        }
        if (Math.abs(dog.y - 12) < 1) {
          m.length = 0
          drawDog(m, world, dog, true)
          for (let j = 0; j < m.length; j += 5) {
            const x = m.buffer[j],
              y = m.buffer[j + 1],
              z = m.buffer[j + 2]
            if (Math.abs(y - 12.027) < 0.048) clearance = Math.min(clearance, z - 0.92)
            if (Math.abs(y - 12) < 0.095 && Math.abs(x - 15.8) < 0.096) clearance = Math.min(clearance, z - 1.12)
          }
        }
        if (i === 64) {
          assert.ok(dog.jump)
          game.restore()
        }
      }
      assertBallistic(flight)
      assert.ok(high > (post ? 1.09 : 0.89) && high < (post ? 1.21 : 1.02))
      assert.ok(clearance > 0.04 && clearance < 0.2)
      assert.ok(flight.length * dt < 0.67)
      game.run(1)
      assert.equal(game.f.pepper.z, 0)
      assert.ok(game.f.pepper.y > 15 && gap(game.f.pilot, game.f.pepper) < 1.75)
    },
  )

function besideDoor(f, road, side = -1) {
  const p = f.pilot,
    d = f.pepper,
    b = road ? f.truck : f
  const pos = road ? truckStep(b, side) : doorway(f, side)
  Object.assign(p, pos, { z: b.z, yaw: (road ? 0 : f.yaw) - (side * Math.PI) / 2 })
  stand(p)
  f.time = 3
  f.rooms.resume(f, 0)
  Object.assign(d, { awake: true, nap: 0, x: pos.x - 1.13, y: pos.y - 0.13, z: b.z })
  if (!road) Object.assign(d, { x: pos.x + side * 1.01, y: pos.y + 0.92 })
}

function guest(f, truck) {
  const a = f.staff.find((a) => a.profile.id === 'bo')
  f.staff = f.staff.filter((q) => q !== a)
  f.rider = { person: a, truck, front: truck, side: 1, mode: 'riding', clock: 0, path: [], wait: 0, ground: 0 }
}

test('a ball in hand drops, bounces, and comes aboard and back out in Pepper’s mouth', () => {
  for (const road of [true, false])
    for (const side of [-1, 1]) {
      const game = shift()
      besideDoor(game.f, road, side)
      game.f.ball.place = 'hand'
      if (road && side === -1) guest(game.f, true)
      // Include the case where the pilot is already lined up, while
      // Pepper's earlier following route is waiting to try again.
      game.run(0.36)
      game.f.pepper.retry = game.f.time + 0.39
      game.restore()
      let dropped = false,
        lowered = false,
        taken = false,
        rode = false,
        away = false
      for (let i = 0; i < 690; i++) {
        game.run(dt, () => ({ vehicle: i === 0 || i === 376 }))
        const { ball, pepper: d, pilot } = game.f
        if (ball.place === 'flying' && !dropped) {
          assert.ok(ball.z - pilot.z > 0.71 && gap(ball, pilot) < 0.43)
          dropped = true
          game.restore()
        }
        if (ball.chase?.scoop) lowered = true
        if (!taken && ball.place === 'mouth') {
          assert.ok(dropped && lowered && ball.bounces > 0)
          assert.ok(gap(ball, d) < 0.55 && Math.abs(ball.z - d.z) < 0.18)
          taken = true
        }
        if (taken || (d.ride && d.ride.stage !== 'approach')) assert.equal(ball.place, 'mouth')
        if (d.ride?.stage === 'riding' && !rode && pilot.mode === (road ? 'driving' : 'seated')) {
          rode = true
          game.restore()
        }
        if (rode && !d.ride && pilot.mode === 'walking') away = true
      }
      assert.ok(rode && taken && away)
      game.run(2, (_, i) => ({ action: i === 0 }))
      assert.equal(game.f.ball.place, 'hand')
    }
})

test('a drop while Pepper clears a fence leaves time to land, collect the ball and climb in', () => {
  for (const road of [true, false])
    for (const side of [-1, 1]) {
      const game = shift()
      const f = game.f,
        d = f.pepper
      besideDoor(f, road, side)
      f.ball.place = 'hand'
      const at = (width) =>
        road ? { x: f.truck.x, y: f.truck.y + side * width, z: 0 } : { x: f.x + side * width, y: f.y, z: 0 }
      const to = at(3.4)
      d.jump = { from: at(5.9), to, time: 0.05, duration: 0.73 }
      d.trail = [to]
      game.restore()
      game.run(0.32, (_, i) => ({ vehicle: i === 0 }))
      assert.ok(game.f.pepper.jump && game.f.pepper.z > 0.5)
      assert.equal(game.f.ball.place, 'flying')
      game.restore()
      game.run(5.1)
      assert.equal(game.f.pepper.ride?.stage, 'riding')
      assert.equal(game.f.ball.place, 'mouth')
    }
})

test('Pepper can round the nose of the chopper to collect the ball and board', () => {
  const game = shift()
  besideDoor(game.f, false, 1)
  Object.assign(game.f.pepper, { x: -2.9, y: 5.64 })
  game.f.ball.place = 'hand'
  game.run(8, (_, i) => ({ vehicle: i === 0 }))
  assert.equal(game.f.pepper.ride?.stage, 'riding')
  assert.equal(game.f.ball.place, 'mouth')
})

test('trying a blocked truck door or cancelling the approach keeps the ball in hand', () => {
  for (const side of [-1, 1]) {
    const game = shift()
    besideDoor(game.f, true, side)
    game.f.ball.place = 'hand'
    if (side === 1) guest(game.f, true)
    game.run(dt, () => ({ vehicle: true, walk: { x: 0, y: 0, drop: side === -1 } }))
    assert.equal(game.f.pilot.mode, 'walking')
    assert.equal(game.f.ball.place, 'hand')
    assert.equal(game.f.pepper.ride, undefined)
  }
})

for (const road of [true, false])
  for (const side of [-1, 1]) {
    test(
      'Pepper boards the ' +
        (road ? 'pickup' : 'chopper') +
        ' with the pilot entering on the ' +
        (side < 0 ? 'left' : 'right'),
      () => {
        const game = shift()
        besideDoor(game.f, road, side)
        // Mid-entry saves replay controls from the last firm footing.
        game.restore()
        const stages = new Set()
        const airborne = { boarding: [], leaving: [] }
        let maximum = 0,
          opened = 0,
          last = 0,
          leapt = false
        for (let i = 0; i < 610; i++) {
          const { x, y, z } = game.f.pepper
          game.run(dt, () => ({ vehicle: i === 0 || i === 268 }))
          const f = game.f,
            d = f.pepper,
            r = d.ride
          maximum = Math.max(maximum, Math.hypot(d.x - x, d.y - y, d.z - z))
          if (i >= 268) {
            const pilot = road
              ? (cabVisit(f)?.open ?? 0)
              : f.pilot.mode === 'exiting'
                ? frontDoor(f.pilot.clock)
                : 0
            const angle = Math.max(pilot, r?.door ?? 0)
            if (!last && angle > 0) opened++
            last = angle
            if (r?.door) assert.equal(r.side, road ? f.truck.side : f.pilot.side)
            if (!r) assert.ok(gap(d, f.pilot) < 1.75)
          }
          if (r && airborne[r.stage] && seatPose(r).leap > 0.01) airborne[r.stage].push({ x: d.x, y: d.y, z: d.z })
          if (r && !stages.has(r.stage)) {
            stages.add(r.stage)
            game.restore()
          }
          if (r?.stage === 'riding') {
            assert.equal(r.door, 0)
            assert.equal(payload(f, 0), road ? 0 : 0.25)
            const seat = seatPose(r)
            assert.equal(seat.sit, 1)
            assert.equal(Math.sign(seat.y), -side)
            const height = (road ? 0.673 : flightSeat.cushion - 1.45) - (r.tuck ?? 0) * 0.32
            assert.ok(Math.abs(seat.z - height) < 0.001)
          }
          if (r?.stage === 'leaving') {
            assert.equal(r.side, side)
            assert.equal(r.seat, -side)
            const pose = seatPose(r)
            if (!leapt && pose.leap > 0.68) {
              game.restore()
              leapt = true
            }
            if (pose.leap > 0) {
              assert.equal(r.door, 1)
              assert.ok(side * pose.y > 0)
              assert.ok(side * pose.yaw > 0)
            }
          }
          if (!r || r.stage === 'approach') {
            if (road) assert.equal(insideTruck(f.truck, d.x, d.y, 0.1), false)
            else assert.ok(Math.abs(d.x) > 1.21 || -d.y > 2.67 || d.y > 2.1)
          }
        }
        assert.deepEqual([...stages], ['approach', 'boarding', 'riding', 'leaving'])
        assertBallistic(airborne.boarding)
        assertBallistic(airborne.leaving)
        assert.ok(leapt)
        assert.equal(opened, 1)
        assert.equal(last, 0)
        assert.ok(maximum < 0.22)
        assert.equal(game.f.pepper.ride, undefined)
        assert.equal(payload(game.f, 0), 0)
        assert.equal(game.f.pilot.mode, 'walking')
        assert.ok(gap(game.f.pilot, game.f.pepper) > 0.93 && gap(game.f.pilot, game.f.pepper) < 1.8)
      },
    )
  }

test('away from Riverside a stop and a second trip leave Pepper aboard until called through the pilot’s door', () => {
  for (const road of [false, true])
    for (const side of [-1, 1]) {
      const game = shift()
      const f = game.f
      Object.assign(road ? f.truck : f, road ? { x: 363, y: 94 } : { x: -677, y: 54 })
      besideDoor(f, road, side)
      game.restore()
      const change = (_, i) => ({ vehicle: i === 0 })
      game.run(5, change)
      game.run(5, change)
      game.restore()
      assert.equal(game.f.pilot.mode, 'walking')
      assert.equal(pepperDoor(game.f), side)
      const seated = { ...game.f.pepper }
      game.run(4, change)
      game.run(7, change)
      const r = game.f.pepper.ride
      assert.equal(r.stage, 'riding')
      assert.ok(!r.waiting && !r.door)
      assert.ok(gap(game.f.pepper, seated) < 0.01)
      assert.equal(payload(game.f, 0), road ? 0 : 0.25)
      game.run(0.24, (_, i) => ({ callPepper: i === 0 }))
      assert.equal(game.f.pepper.ride.call.side, side)
      game.restore()
      let jumped = false,
        opened = 0,
        last = 0
      for (let i = 0; i < 260; i++) {
        game.run(dt)
        const dog = game.f.pepper.ride
        if (!dog) break
        if (dog.door && !last) opened++
        last = dog.door
        assert.equal(game.f.pilot.mode, 'walking')
        if (dog.stage === 'leaving') {
          assert.equal(dog.side, side)
          if (!jumped && seatPose(dog).leap > 0.57) {
            assert.equal(dog.door, 1)
            game.restore()
            jumped = true
          }
        }
      }
      assert.equal(opened, 1)
      assert.equal(last, 0)
      assert.ok(jumped)
      assert.equal(game.f.pepper.ride, undefined)
      assert.ok(gap(game.f.pepper, game.f.pilot) < 1.6)
      game.run(5, change)
      assert.equal(game.f.pepper.ride.stage, 'riding')
      // Once she's back aboard, an ordinary return to base needs no call.
      Object.assign(road ? game.f.truck : game.f, road ? { x: -12, y: -0.8 } : { x: 0, y: 0 })
      game.run(4, change)
      assert.equal(game.f.pepper.ride, undefined)
      assert.ok(gap(game.f.pepper, game.f.pilot) < 1.6)
    }
})

test('returning by the other cockpit door gives Pepper time to stand and cross to the free seat', () => {
  const game = shift()
  const { f } = game
  Object.assign(f, { x: -677, y: 54 })
  besideDoor(f, false, -1)
  const board = (_, i) => ({ vehicle: !i })
  game.run(5, board)
  game.run(5, board)
  assert.equal(f.pepper.ride.side, 1)
  for (const side of [-1, 1]) {
    const x = f.x + 3.93 * Math.cos(f.yaw) - side * 2.1 * Math.sin(f.yaw)
    const y = f.y + 3.93 * Math.sin(f.yaw) + side * 2.1 * Math.cos(f.yaw)
    game.run(1.6, approach(x, y, 0.46))
  }
  const door = doorway(f, 1)
  game.run(1.74, approach(door.x, door.y, 0.43))
  assert.equal(pepperDoor(f), 1)
  let crossed = false
  for (let i = 0; i < 240; i++) {
    game.run(dt, () => ({ vehicle: !i }))
    const r = game.f.pepper.ride
    assert.equal(r.stage, 'riding')
    const pose = seatPose(r)
    if (Math.abs(pose.y) < 0.1) {
      assert.equal(pose.sit, 0)
      assert.ok(pose.speed > 1)
      if (!crossed) game.restore()
      crossed = true
    }
  }
  assert.ok(crossed)
  assert.equal(game.f.pilot.mode, 'seated')
  assert.equal(game.f.pilot.side, 1)
  assert.equal(game.f.pepper.ride.side, -1)
  assert.equal(seatPose(game.f.pepper.ride).sit, 1)
})

test('when the dam building blocks the landing, walk around the nose and call her from the clear door', () => {
  const game = shift(),
    f = game.f
  besideDoor(f, false, 1)
  game.run(5, (_, i) => ({ vehicle: !i }))
  // Just enough room for a pilot between the skid and the wall.
  const x = -666.66,
    y = 50.24
  Object.assign(f, { x, y })
  game.run(4.7, (_, i) => ({ vehicle: i === 0, callPepper: i === 207 }))
  assert.match(f.pilot.feedback, /other door/)
  assert.equal(f.pepper.ride.stage, 'riding')
  assert.equal(f.pepper.ride.door, 0)
  for (const [dx, dy] of [
    [1.57, -3.73],
    [-1.52, -3.73],
    [-1.55, 0.63],
  ]) {
    game.run(2.42, approach(x + dx, y + dy, 0.38))
    game.run(0.35)
  }
  assert.equal(pepperDoor(f), -1)
  game.run(4, (_, i) => ({ callPepper: i === 0 }))
  assert.equal(f.pepper.ride, undefined)
  assert.ok(f.pepper.x < x - 1.45 && gap(f.pepper, f.pilot) < 1.7)
})

test('Pepper absorbs a jump down with her front legs first, then her hocks, without lifting her pads', () => {
  const { f } = shift()
  const mesh = new LiveMesh()
  mesh.pixelsPerMetre = 64
  for (const kind of ['truck', 'aircraft']) {
    const ride = { kind, stage: 'leaving', side: -1, clock: 0, angle: 0, ground: 0 }
    const poses = []
    let airborne = false
    for (; ride.clock < 1.5 && poses.length < 17; ride.clock += dt) {
      const d = { ...f.pepper, awake: true, nap: 0, ...seatPose(ride) }
      if (d.leap) airborne = true
      if (!airborne || d.leap) continue
      // Each close leg has three joint origins followed by the paw.
      const heights = []
      mesh.stamp = () => heights.push(mesh.transform([0, 0, 0])[2] - d.z)
      drawDog(mesh, f, d, true)
      const legs = heights.slice(-16)
      for (const pad of [3, 7, 11, 15]) assert.ok(Math.abs(legs[pad]) < 0.005)
      poses.push(legs)
    }
    assert.equal(poses.length, 17)
    const front = poses[3], rear = poses[7], standing = poses.at(-1)
    assert.ok(front[0] < standing[0] - 0.075 && front[2] < rear[2])
    assert.ok(rear[4] < standing[4] - 0.06 && rear[6] < front[6] - 0.015)
    assert.ok(standing[0] > 0.32 && standing[4] > 0.31)
  }
})

test('one door opens once, Pepper jumps onto the near cushion and clears it before the pilot sits', () => {
  for (const road of [false, true])
    for (const side of [-1, 1]) {
      const game = shift()
      besideDoor(game.f, road, side)
      game.restore()
      let opened = 0,
        last = 0,
        passed = false,
        landed = false,
        crossed = false
      for (let i = 0; i < 260; i++) {
        game.run(dt, () => ({ vehicle: i === 0 }))
        const f = game.f,
          p = f.pilot,
          r = f.pepper.ride
        const user = road
          ? (cabVisit(f)?.open ?? 0)
          : p.mode === 'entering'
            ? frontDoor(crossingTime - p.clock)
            : 0
        const amount = Math.max(user, r.door)
        if (amount > 0 && !last) opened++
        last = amount
        if (r.stage === 'riding') continue
        assert.equal(r.side, side)
        assert.equal(r.door, 0)
        if (r.stage === 'approach') {
          const b = road ? f.truck : f
          assert.ok(gap(b, f.pepper) < 3.25)
          continue
        }
        const pose = seatPose(r)
        if (Math.abs(pose.y) > 0.78 && Math.abs(pose.y) < 1.25) {
          assert.equal(amount, 1)
          assert.ok(pose.y * side > 0)
          assert.ok(pose.leap > 0)
          passed = true
        }
        if (r.clock > 0.63 && r.clock < 0.66) {
          assert.ok(side * pose.y > 0.34)
          assert.equal(pose.leap, 0)
          landed = true
        }
        if (Math.abs(pose.y) < 0.04 && !crossed) {
          assert.ok(landed)
          assert.ok(pose.speed > 1)
          game.restore()
          crossed = true
        }
      }
      assert.equal(opened, 1)
      assert.equal(last, 0)
      assert.ok(passed && landed)
      assert.ok(crossed)
      assert.equal(game.f.pilot.mode, road ? 'driving' : 'seated')
      assert.equal(game.f.pepper.ride.side, -side)
    }
})

test('if the pilot stops in her landing spot Pepper waits before jumping through the shared door', () => {
  for (const road of [false, true]) {
    const game = shift(),
      f = game.f,
      p = f.pilot,
      d = f.pepper
    besideDoor(f, road)
    game.run(5, (_, i) => ({ vehicle: !i }))
    const r = d.ride
    assert.equal(r.stage, 'riding')
    // At the start of a dismount the pilot can still be in the
    // driver's seat, even though the passenger door is committed.
    if (road) f.truck.side = r.side
    else p.side = r.side
    const step = road ? truckStep(f.truck, r.side) : doorway(f, r.side)
    p.mode = road ? 'dismounting' : 'exiting'
    p.clock = f.truck.clock = 0
    const elapse = (seconds) => {
      for (let i = 0; i < seconds / dt; i++) {
        f.time += dt
        updatePepper(f, dt)
      }
    }
    elapse(0.75)
    Object.assign(p, step, { mode: 'walking' })
    // Cover the whole landing zone including the shorter and longer hops.
    if (road) Object.assign(p, { x: f.truck.x, y: f.truck.y + 2.35 })
    else Object.assign(p, { x: f.x + 2.4, y: f.y })
    elapse(0.8)
    assert.equal(r.waiting, true)
    assert.equal(r.stage, 'riding')
    assert.equal(r.door, 0)
    p.x += 4
    elapse(0.62)
    assert.equal(r.stage, 'leaving')
    assert.ok(r.door > 0.6)
    elapse(1.8)
    assert.equal(d.ride, undefined)
  }
})

test('on the Riverside cut bank Pepper uses the dry exit and scooches across on re-entry', () => {
  const game = shift()
  const { f } = game
  besideDoor(f, false)
  game.run(5, (_, i) => ({ vehicle: !i }))
  const x = 5.5,
    y = (-11 * Math.sqrt(3)) / 2
  Object.assign(f, { x, y, z: walkingHeight(x, y, 0), yaw: 0 })
  updatePepper(f, dt)
  const r = f.pepper.ride
  assert.equal(r.side, -f.pilot.side)
  game.run(0.5, (_, i) => ({ vehicle: !i }))
  assert.equal(f.pilot.side, r.side)
  assert.ok(r.tuck > 0.9)
  game.run(1.4)
  assert.equal(r.stage, 'leaving')
  assert.equal(r.side, f.pilot.side)
  game.run(1.6)
  assert.equal(f.pilot.mode, 'walking')
  assert.equal(f.pepper.ride, undefined)
  assert.ok(gap(f.pepper, f.pilot) < 1.65)
  assert.ok(f.pepper.z > waterLevel(f.pepper.x))
  let between = false
  game.run(4.3, (_, i) => {
    const back = f.pepper.ride
    if (back?.stage === 'boarding' && Math.abs(seatPose(back).y) < 0.1) between = true
    return { vehicle: !i }
  })
  assert.ok(between)
  assert.equal(f.pilot.mode, 'seated')
  assert.equal(f.pepper.ride.side, -f.pilot.side)
  assert.ok(!f.pepper.ride.waiting && !f.pepper.ride.door)
})

test('riding shotgun puts Pepper at the wheel and trying the pedals earns a look, even after reload', () => {
  const game = shift()
  besideDoor(game.f, true, 1)
  const { x, y, c, s } = game.f.truck
  const change = (_, i) => ({ vehicle: !i })
  game.run(4.95, change)
  const atWheel = () => {
    const { truck, pilot, pepper } = game.f
    assert.equal(pilot.mode, 'driving')
    assert.ok(truck.shotgun)
    assert.equal(truck.ready, false)
    assert.equal(pepper.ride.side, -1)
    assert.equal(pepper.ride.stage, 'riding')
    assert.equal(seatPose(pepper.ride).atWheel, 1)
    assert.ok(pepper.glance > 0.6 && truck.driverLook === 1)
    assert.deepEqual([truck.x, truck.y, truck.c, truck.s, truck.steer, truck.power, truck.speed], [x, y, c, s, 0, 0, 0])
  }
  atWheel()
  game.restore()
  atWheel()
  game.run(2.2)
  assert.equal(game.f.truck.driverLook, 0)
  for (const throttle of [-1, 1]) {
    game.run(1.1, () => ({ walk: { x: 0, y: 0, throttle, across: 1 } }))
    atWheel()
  }
  game.run(0.51, change)
  assert.equal(game.f.pepper.ride.atWheel, 0)
  assert.equal(game.f.truck.side, 1)
  game.run(3.5)
  assert.equal(game.f.pilot.mode, 'walking')
  assert.equal(game.f.pepper.ride, undefined)
  assert.equal(game.f.truck.shotgun, false)
  for (const mark of [{ x: x - 3, y: y + 1.8 }, { x: x - 3, y: y - 1.7 }, truckStep(game.f.truck, -1)])
    game.run(1.65, approach(mark.x, mark.y))
  game.run(5, change)
  assert.equal(game.f.pepper.ride.side, 1)
  game.run(1, () => ({ walk: { x: 0, y: 0, throttle: 1 } }))
  assert.ok(game.f.truck.speed > 3)
})

test('with the driver’s door blocked the pilot slides across from the passenger side and can still drive', () => {
  const change = (_, i) => ({ vehicle: !i })
  const throttle = () => ({ walk: { x: 0, y: 0, throttle: 1 } })
  for (const waiting of [undefined, 1, -1]) {
    const game = shift()
    // Parked tight along a wall on the driver's side.
    const park = ({ truck }) => Object.assign(truck, blockedDoor)
    if (waiting) {
      // She keeps her seat away from the base, even behind the wheel.
      Object.assign(game.f.truck, { x: 363, y: 94 })
      besideDoor(game.f, true, -waiting)
      game.run(5, change)
      game.run(4, change)
      assert.equal(game.f.pepper.ride.side, waiting)
      park(game.f)
      Object.assign(game.f.pilot, truckStep(game.f.truck, 1))
      stand(game.f.pilot)
    } else {
      park(game.f)
      besideDoor(game.f, true, 1)
    }
    assert.ok(!canExit(game.f, -1) && canExit(game.f, 1))
    let last
    const watch = (f) => {
      const r = f.pepper.ride
      // Once the pilot is at the wheel she is never on the same cushion.
      if (f.pilot.mode === 'driving') assert.ok(!r || r.stage !== 'riding' || r.side === 1)
      if (r?.stage === 'riding' && !r.tuck) {
        const { y } = seatPose(r)
        if (last !== undefined) assert.ok(Math.abs(y - last) < 0.04)
        last = y
      }
      return {}
    }
    game.run(dt, change)
    game.run(5, watch)
    game.restore()
    game.run(1, watch)
    const { truck, pilot, pepper } = game.f
    assert.equal(pilot.mode, 'driving')
    assert.ok(!truck.shotgun && truck.ready)
    assert.deepEqual([pepper.ride.stage, pepper.ride.side, pepper.ride.atWheel ?? 0], ['riding', 1, 0])
    const { x, y } = truck
    game.run(1.2, throttle)
    assert.ok(Math.hypot(game.f.truck.x - x, game.f.truck.y - y) > 1)
  }
})

test('a pilot who slid across gets out by the driver’s door once it is clear', () => {
  const game = shift()
  Object.assign(game.f.truck, blockedDoor)
  besideDoor(game.f, true, 1)
  game.run(6, (_, i) => ({ vehicle: !i }))
  Object.assign(game.f.truck, { x: 363, y: 94, z: streetGround(363, 94) })
  assert.ok(canExit(game.f, -1) && canExit(game.f, 1))
  game.run(0.2, (_, i) => ({ vehicle: !i }))
  assert.equal(game.f.pilot.mode, 'dismounting')
  assert.equal(game.f.truck.side, -1)
})

test('Pepper crosses the parked SUV to clear either seat when the pilot returns through her door', () => {
  const game = shift()
  Object.assign(game.f.truck, { x: 363, y: 94 })
  besideDoor(game.f, true, -1)
  const change = (_, i) => ({ vehicle: !i })
  game.run(5, change)
  for (const side of [1, -1]) {
    game.run(4, change)
    const { pilot, truck, pepper } = game.f
    assert.equal(pepper.ride.side, side)
    Object.assign(pilot, truckStep(truck, side))
    stand(pilot)
    game.restore()
    const seat = () => seatPose(game.f.pepper.ride)
    let last = seat().y
    let stepped = false
    for (let i = 0; i < 235; i++) {
      game.run(dt, () => change(game.f, i))
      const pose = seat()
      assert.ok(Math.abs(pose.y - last) < 0.04)
      assert.equal(pose.z, 0.673)
      if (Math.abs(pose.y) < 0.04 && !stepped) {
        assert.equal(game.f.pilot.mode, 'mounting')
        assert.ok(pose.speed > 1 && pose.sit < 0.1)
        game.restore()
        stepped = true
      }
      last = pose.y
    }
    assert.ok(stepped)
    assert.equal(game.f.pepper.ride.side, -side)
    assert.equal(game.f.truck.shotgun, side === 1)
    assert.equal(game.f.truck.ready, side === -1)
  }
})

test('the pilot holds the shared door for a late arrival even with the rotor running and collective up', () => {
  const game = shift(),
    f = game.f
  besideDoor(f, false)
  Object.assign(f.pepper, { x: -3.74, y: 6.48 })
  f.engine.stage = 'running'
  f.engine.turbine = f.rpm = 1
  let held = 0,
    pressed = false
  game.run(5.5, (world, i) => {
    const boarding = world.pilot.mode === 'entering' && world.pepper.ride?.stage !== 'riding'
    const waiting =
      boarding && world.pepper.ride?.stage === 'approach' && frontDoor(crossingTime - world.pilot.clock) === 1
    const turnBack = waiting && !pressed
    if (boarding) {
      assert.ok(world.grounded)
      assert.equal(world.lever, 0)
    }
    if (waiting) {
      pressed = true
      held++
    }
    if (world.pilot.mode === 'seated') assert.equal(world.pepper.ride.stage, 'riding')
    return { vehicle: i === 0 || turnBack, collectiveTarget: 1 }
  })
  assert.ok(held > 12)
  assert.equal(f.pepper.ride.stage, 'riding')
  assert.equal(f.pepper.ride.door, 0)
  assert.ok(!f.grounded && f.z > 0.6)
})

test('Pepper rides between the pilot and a front seat SUV fare, or up front with a rear cabin fare', () => {
  for (const road of [true, false]) {
    const game = shift()
    besideDoor(game.f, road)
    guest(game.f, road)
    game.run(4.7, (_, i) => ({ vehicle: i === 0 }))
    assert.equal(game.f.rider.mode, 'riding')
    assert.equal(payload(game.f, 0), road ? 0 : 1.25)
    assert.equal(game.f.pilot.mode, road ? 'driving' : 'seated')
    if (road) {
      assert.equal(game.f.pepper.ride.stage, 'riding')
      assert.ok(Math.abs(seatPose(game.f.pepper.ride).y) < 0.02)
      const at = { ...game.f.pepper }
      game.run(2.22, () => ({ walk: { x: 0, y: 0, throttle: 0.65 } }))
      assert.ok(gap(at, game.f.pepper) > 5)
      assert.ok(gap(game.f.pepper, game.f.truck) < 0.26)
      assert.equal(game.f.rider.person.profile.id, 'bo')
      assert.equal(game.f.pepper.ride.door, 0)
    } else {
      assert.equal(game.f.pepper.ride.stage, 'riding')
      const f = game.f
      f.grounded = false
      f.z = 18
      Object.assign(f.pilot, { mode: 'exiting', rappel: { top: 19 } })
      // Stepping onto a line in midair must not open the other door.
      for (let i = 0; i < 240; i++) updatePepper(f, dt)
      assert.equal(f.pepper.ride.side, -f.pilot.side)
      assert.equal(f.pepper.ride.stage, 'riding')
      assert.equal(f.pepper.ride.door, 0)
      assert.ok(f.pepper.z > 18)
    }
  }
})

test('away from base Pepper stays inside, gives the passenger room and takes the window back after they exit', () => {
  const game = shift()
  Object.assign(game.f.truck, { x: 363, y: 94, c: 1, s: 0 })
  besideDoor(game.f, true)
  const change = (_, i) => ({ vehicle: !i })
  game.run(5, change)
  game.run(5, change)
  const seat = () => seatPose(game.f.pepper.ride)
  const window = seat().y
  assert.ok(window > 0.35)
  guest(game.f, true)
  game.run(0.36)
  assert.ok(seat().y > 0.1 && seat().y < window - 0.1)
  assert.ok(seat().speed > 0 && seat().sit < 1)
  game.restore()
  game.run(1)
  assert.ok(Math.abs(seat().y) < 0.02)
  assert.equal(pepperDoor(game.f), -1)
  const { pilot, truck } = game.f
  Object.assign(pilot, truckStep(truck, 1))
  assert.equal(pepperDoor(game.f), 0)
  Object.assign(pilot, truckStep(truck, -1))
  stand(pilot)
  game.run(4, change)
  assert.equal(game.f.pilot.mode, 'driving')
  let last = seat().y,
    leaving = false,
    moving = false
  game.run(8, (f, i) => {
    assert.equal(f.pepper.ride.stage, 'riding')
    assert.equal(f.pepper.ride.door, 0)
    if (f.rider?.mode === 'leaving') {
      leaving = true
      assert.ok(Math.abs(seat().y) < 0.02)
    }
    const next = seat().y
    assert.ok(next >= last && next - last < 0.03)
    moving ||= next > last
    last = next
    return change(f, i)
  })
  assert.ok(leaving && moving)
  assert.equal(seat().y, window)
  assert.equal(seat().sit, 1)
})

test('a whistle brings Pepper down the bank on dry ground after a long swim', () => {
  const game = shift(), { f } = game, { pilot: p, pepper: dog } = f
  Object.assign(p, { x: 5, y: -7.5, z: 0, yaw: -Math.PI / 2 })
  stand(p)
  f.rooms.resume(f, 0)
  f.time = 3
  Object.assign(dog, { x: 5, y: -6.2, z: 0, nap: 0, awake: true })
  game.run(3.5, (_, i) => ({ walk: { x: 0, y: i < 132 ? -1 : 0 } }))
  assert.ok(dog.lost && p.travel.mode === 'swim')
  // Come out on the same bank beyond the ordinary follow radius.
  Object.assign(p, { x: 31, y: 1, z: walkingHeight(31, 1, 0, f.parking) })
  p.travel.mode = 'ground'
  stand(p)
  game.run(1)
  assert.ok(gap(dog, p) > 20)
  game.run(9, (_, i) => {
    assert.ok(dog.z > waterLevel(dog.x, dog.y))
    return { callPepper: i === 0 }
  })
  assert.ok(gap(dog, p) < 1.6, JSON.stringify([dog.x, dog.y, dog.lost, p.x, p.y]))
  assert.ok(dog.woof > dog.calledAt)
})

test('an idle Pepper investigates, looks up and lies down, then follows without a command', () => {
  const { f } = shift(), { pilot: p, pepper: dog } = f
  Object.assign(p, { x: 5, y: -6, z: 0 })
  stand(p)
  f.rooms.resume(f, 0)
  Object.assign(dog, { x: 5, y: -4.8, z: 0, awake: true, nap: 0 })
  let moved = 0, sniffed = false, rested = false
  for (let i = 0; i < 180 / dt; i++) {
    f.time += dt
    updatePepper(f, dt)
    moved = Math.max(moved, gap(dog, p))
    sniffed ||= dog.sniff > .9
    rested ||= dog.nap > .95
  }
  assert.ok(moved > 1.75 && sniffed && rested && dog.woof, JSON.stringify([moved, sniffed, rested, dog.woof]))
  p.x += 3
  p.speed = 1
  for (let i = 0; i < 220; i++) updatePepper(f, dt)
  assert.ok(!dog.nap && gap(p, dog) < 1.6)
})

function riverCall() {
  const game = shift(), { f } = game
  Object.assign(f.pilot, { x: 5, y: -7.5, z: 0, yaw: -Math.PI / 2 })
  stand(f.pilot)
  f.rooms.resume(f, 0)
  f.time = 3
  Object.assign(f.pepper, { x: 5, y: -6.2, z: 0, awake: true, nap: 0 })
  game.run(5, (_, i) => ({ walk: { x: 0, y: i < 236 ? -1 : 0 } }))
  assert.equal(f.pilot.travel.mode, 'swim')
  assert.ok(f.pepper.lost)
  return game
}

test('a whistle midstream brings Pepper swimming alongside, including after a save and a turn back to shore', () => {
  const game = riverCall()
  game.run(4, (_, i) => ({ callPepper: !i }))
  const d = game.f.pepper
  assert.ok(d.paddle > .9 && d.soaked, JSON.stringify([d.x,d.y,d.z,d.trail,d.swim,game.f.pilot.y,game.f.pilot.feedback]))
  assert.ok(gap(d, game.f.pilot) < 1.6)
  game.restore()
  let shake = false
  game.run(10, ({ pilot, pepper }) => {
    shake ||= !!pepper.shake
    return { walk: { x: 0, y: pilot.y < -6 ? .65 : 0 } }
  })
  assert.ok(shake)
  assert.ok(!game.f.pepper.swim && !game.f.pepper.paddle && gap(game.f.pepper, game.f.pilot) < 1.6)
})

test('Pepper swims across to a pilot calling from the opposite bank', () => {
  const game = riverCall(), { f } = game
  Object.assign(f.pilot, { y: -40, z: 0 })
  f.pilot.travel.mode = 'ground'
  stand(f.pilot)
  let swam = false, shook = false
  game.run(20, ({ pepper }, i) => {
    swam ||= pepper.paddle > .9
    shook ||= !!pepper.shake
    return { callPepper: !i }
  })
  assert.ok(swam && shook, JSON.stringify([f.pepper.y, f.pepper.trail, f.pepper.swim, f.pilot.y]))
  assert.ok(gap(f.pepper, f.pilot) < 1.6 && !f.pepper.lost)
})

test('idle Pepper brings back a nearby loose ball', () => {
  const { f } = shift()
  Object.assign(f.pilot, { x: 5, y: -6, z: 0 })
  stand(f.pilot)
  f.rooms.resume(f, 0)
  Object.assign(f.pepper, { x: 5, y: -4.8, z: 0, awake: true, nap: 0, outing: 1 })
  Object.assign(f.ball, { place: 'ground', x: 9, y: -5, z: ballRadius })
  for (let i = 0; i < 45 / dt; i++) {
    f.time += dt
    updatePepper(f, dt)
  }
  assert.equal(f.ball.place, 'mouth')
  assert.ok(gap(f.pilot, f.pepper) < 1.5)
})

test('getting in halfway through petting Pepper straightens the pilot up before the door opens', () => {
  for (const side of [-1, 1])
    for (const [petting, key] of [[.33, 'vehicle'], [.84, 'vehicle'], [1.5, 'interact']]) {
      const game = shift()
      besideDoor(game.f, true, side)
      const { pilot: p, pepper: d, truck } = game.f
      game.run(.33)
      game.run(petting, (_, i) => ({ action: !i }))
      assert.ok(d.pet > .2, petting)
      game.run(dt, () => ({ [key]: true }))
      assert.equal(p.mode, 'toTruck')
      assert.equal(d.pet, 0)
      let last = outdoorPose(p).duck
      for (let i = 0; i < 120 && p.mode === 'toTruck'; i++) {
        const { duck } = outdoorPose(p)
        assert.ok(duck <= last + 1e-6 && last - duck < .13, duck + ' after ' + last)
        last = duck
        game.run(dt)
      }
      assert.equal(p.mode, 'mounting')
      assert.ok(truck.stance.duck < .02 && truck.stance.hips > .9, truck.stance.duck)
    }
})
