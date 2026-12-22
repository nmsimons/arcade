import assert from 'node:assert/strict'
import test from 'node:test'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { frontDoor } from '../src/games/chopperValley/boarding.ts'
import { local, worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { landing, walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { activity } from '../src/games/chopperValley/crew.ts'
import { canPetDaisy, updateDaisy } from '../src/games/chopperValley/daisy.ts'
import { mainStreet } from '../src/games/chopperValley/district.ts'
import { aussieScale, gait, pawArc } from '../src/games/chopperValley/dogMotion.ts'
import { reconnect } from '../src/games/chopperValley/dogPath.ts'
import { seatPose } from '../src/games/chopperValley/dogRide.ts'
import { drawDog } from '../src/games/chopperValley/dogs.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { LiveMesh } from '../src/games/chopperValley/geometry.ts'
import { waterLevel } from '../src/games/chopperValley/lake.ts'
import { cabVisit, insideTruck, truckStep } from '../src/games/chopperValley/pickup.ts'
import { crossingTime, daisyDoor, doorway } from '../src/games/chopperValley/pilot.ts'
import { payload } from '../src/games/chopperValley/supplies.ts'
import { walkingHeight } from '../src/games/chopperValley/valley.ts'
import { atDesk } from '../src/games/chopperValley/workingDay.ts'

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
      const dog = JSON.stringify(session.flight.daisy)
      session.save()
      session = workingSession(store)
      assert.ok(session.resumed)
      assert.equal(session.warning, '')
      assert.deepEqual(JSON.parse(JSON.stringify(session.flight.daisy)), JSON.parse(dog))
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

test('Daisy wakes beside the stove, comes to the pilot for a head scratch and follows through the front door', () => {
  const game = shift()
  const dog = game.f.daisy
  assert.equal(dog.nap, 1)
  assert.notEqual(dog, game.f.dog)
  game.run(2.5)
  assert.equal(dog.nap, 0)
  assert.equal(atDesk(game.f), 'bed')
  assert.ok(dog.interest > 0.91)
  game.run(1.32, approach(-26.05, 24, 0.22))
  assert.equal(atDesk(game.f), undefined)
  assert.ok(canPetDaisy(game.f))
  game.run(1.56, (_, i) => ({ action: !i }))
  assert.equal(atDesk(game.f), undefined)
  assert.ok(dog.pet > 1 && dog.sit > 0.96)
  assert.ok(Math.abs(gap(game.f.pilot, dog) - 0.93) < 0.05)
  game.restore()
  game.run(0.92, approach(-27, 22.48))
  assert.equal(game.f.daisy.pet, 0)
  game.run(3.75, approach(-27, 16, 0.28))
  game.run(1.8)
  const f = game.f,
    d = f.daisy
  assert.ok(!f.rooms.cut)
  assert.ok(d.y < 18 && Math.abs(d.x + 27) < 0.33)
  assert.ok(gap(f.pilot, d) > 0.9 && gap(f.pilot, d) < 1.8)
  assert.equal(d.sit, 1)
})

test('Daisy stretches on the rug, rises without sinking through it and keeps a silhouette from the air', () => {
  const game = shift()
  const { f } = game,
    d = f.daisy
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
  assert.ok(stretching > asleep + 0.12 && alert > stretching + 0.07)
  const close = m.length
  m.pixelsPerMetre = 19
  assert.ok(Math.abs(height() - alert) < 0.06)
  assert.ok(m.length < close * 0.55)
  m.pixelsPerMetre = 6
  assert.ok(height() > 0.66)
  assert.ok(m.length > 0 && m.length < close * 0.25)
})

test('loaded paws stay planted when Daisy brakes and turns to follow the pilot', () => {
  const game = shift(),
    f = game.f,
    d = f.daisy,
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

test('Daisy stays on the connecting stairs in both room passes and steps aside on a reversal', () => {
  for (const [lot, turn] of [
    [mainStreet.hardware.lot, 180],
    [mainStreet.hotel.lot, 260],
  ]) {
    const game = shift(),
      f = game.f,
      p = f.pilot,
      d = f.daisy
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

test('on the narrow jetty Daisy greets Stanley and gives the pilot room to turn around', () => {
  const game = shift(),
    f = game.f,
    p = f.pilot,
    d = f.daisy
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

test('Daisy waits on the cut bank while the pilot swims and catches up on the return walk', () => {
  const game = shift(),
    f = game.f,
    p = f.pilot,
    d = f.daisy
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

test('a running vault over the rail gives Daisy a separate jump with a landing and a resumable arc', () => {
  const game = shift(),
    f = game.f
  const p = f.pilot,
    d = f.daisy
  Object.assign(p, { x: 16.7, y: 8.65, z: 0, yaw: Math.PI / 2 })
  stand(p)
  Object.assign(d, { x: 16.7, y: 7.18, z: 0, yaw: Math.PI / 2, awake: true, nap: 0 })
  f.time = 3
  f.rooms.resume(f, 0)
  const run = (_, i) => ({ walk: { x: 0, y: 0.55, jump: i >= 23 && i < 58 } })
  game.run(1.5, run)
  assert.ok(d.jump && p.y > 13)
  assert.ok(d.z > 1.16)
  game.restore()
  let highest = 0
  game.run(4, (world, i) => {
    const dog = world.daisy
    if (Math.abs(dog.y - 12) < 0.23) assert.ok(dog.z > 1.1)
    highest = Math.max(highest, dog.z)
    return i < 40 ? run(world, i + 90) : {}
  })
  assert.ok(highest < 1.55 && highest > 1.25)
  assert.equal(game.f.daisy.z, 0)
  assert.ok(gap(game.f.pilot, game.f.daisy) < 1.75)
  // The same search may not launch a dog up a cliff.
  assert.equal(reconnect(f, d, { x: d.x + 1, y: d.y, z: d.z + 8 }), undefined)
})

function besideDoor(f, road, side = -1) {
  const p = f.pilot,
    d = f.daisy,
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
  f.rider = { person: a, truck, side: 1, mode: 'riding', clock: 0, path: [], wait: 0, ground: 0 }
}

for (const road of [true, false])
  for (const side of [-1, 1]) {
    test(
      'Daisy boards the ' +
        (road ? 'pickup' : 'chopper') +
        ' with the pilot entering on the ' +
        (side < 0 ? 'left' : 'right'),
      () => {
        const game = shift()
        besideDoor(game.f, road, side)
        // Mid-entry saves replay controls from the last firm footing.
        game.restore()
        const stages = new Set()
        let maximum = 0,
          opened = 0,
          last = 0,
          leapt = false
        for (let i = 0; i < 610; i++) {
          const { x, y, z } = game.f.daisy
          game.run(dt, () => ({ vehicle: i === 0 || i === 268 }))
          const f = game.f,
            d = f.daisy,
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
          if (r && !stages.has(r.stage)) {
            stages.add(r.stage)
            game.restore()
          }
          if (r?.stage === 'riding') {
            assert.equal(r.door, 0)
            assert.equal(payload(f, 0), road ? 0 : 0.25)
            const seat = seatPose(r)
            assert.equal(seat.sit, 1)
            assert.ok(Math.sign(seat.y) === (road ? 1 : -side))
            const height = (road ? 0.673 : -0.415) - (r.tuck ?? 0) * 0.32
            assert.ok(Math.abs(seat.z - height) < 0.001)
          }
          if (r?.stage === 'leaving') {
            assert.equal(r.side, side)
            assert.equal(r.seat, road ? 1 : -side)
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
        assert.ok(leapt)
        assert.equal(opened, 1)
        assert.equal(last, 0)
        assert.ok(maximum < 0.22)
        assert.equal(game.f.daisy.ride, undefined)
        assert.equal(payload(game.f, 0), 0)
        assert.equal(game.f.pilot.mode, 'walking')
        assert.ok(gap(game.f.pilot, game.f.daisy) > 0.93 && gap(game.f.pilot, game.f.daisy) < 1.8)
      },
    )
  }

test('away from Riverside a stop and a second trip leave Daisy aboard until called through the pilot’s door', () => {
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
      assert.equal(daisyDoor(game.f), side)
      const seated = { ...game.f.daisy }
      game.run(4, change)
      game.run(7, change)
      const r = game.f.daisy.ride
      assert.equal(r.stage, 'riding')
      assert.ok(!r.waiting && !r.door)
      assert.ok(gap(game.f.daisy, seated) < 0.01)
      assert.equal(payload(game.f, 0), road ? 0 : 0.25)
      game.run(0.24, (_, i) => ({ callDaisy: i === 0 }))
      assert.equal(game.f.daisy.ride.call.side, side)
      game.restore()
      let jumped = false,
        opened = 0,
        last = 0
      for (let i = 0; i < 260; i++) {
        game.run(dt)
        const dog = game.f.daisy.ride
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
      assert.equal(game.f.daisy.ride, undefined)
      assert.ok(gap(game.f.daisy, game.f.pilot) < 1.6)
      game.run(5, change)
      assert.equal(game.f.daisy.ride.stage, 'riding')
      // Once she's back aboard, an ordinary return to base needs no call.
      Object.assign(road ? game.f.truck : game.f, road ? { x: -12, y: -0.8 } : { x: 0, y: 0 })
      game.run(4, change)
      assert.equal(game.f.daisy.ride, undefined)
      assert.ok(gap(game.f.daisy, game.f.pilot) < 1.6)
    }
})

test('returning by the other cockpit door gives Daisy time to stand and cross to the free seat', () => {
  const game = shift()
  const { f } = game
  Object.assign(f, { x: -677, y: 54 })
  besideDoor(f, false, -1)
  const board = (_, i) => ({ vehicle: !i })
  game.run(5, board)
  game.run(5, board)
  assert.equal(f.daisy.ride.side, 1)
  for (const side of [-1, 1]) {
    const x = f.x + 3.93 * Math.cos(f.yaw) - side * 2.1 * Math.sin(f.yaw)
    const y = f.y + 3.93 * Math.sin(f.yaw) + side * 2.1 * Math.cos(f.yaw)
    game.run(1.6, approach(x, y, 0.46))
  }
  const door = doorway(f, 1)
  game.run(1.74, approach(door.x, door.y, 0.43))
  assert.equal(daisyDoor(f), 1)
  let crossed = false
  for (let i = 0; i < 240; i++) {
    game.run(dt, () => ({ vehicle: !i }))
    const r = game.f.daisy.ride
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
  assert.equal(game.f.daisy.ride.side, -1)
  assert.equal(seatPose(game.f.daisy.ride).sit, 1)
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
  game.run(4.7, (_, i) => ({ vehicle: i === 0, callDaisy: i === 207 }))
  assert.match(f.pilot.feedback, /other door/)
  assert.equal(f.daisy.ride.stage, 'riding')
  assert.equal(f.daisy.ride.door, 0)
  for (const [dx, dy] of [
    [1.57, -3.73],
    [-1.52, -3.73],
    [-1.55, 0.63],
  ]) {
    game.run(2.42, approach(x + dx, y + dy, 0.38))
    game.run(0.35)
  }
  assert.equal(daisyDoor(f), -1)
  game.run(4, (_, i) => ({ callDaisy: i === 0 }))
  assert.equal(f.daisy.ride, undefined)
  assert.ok(f.daisy.x < x - 1.45 && gap(f.daisy, f.pilot) < 1.7)
})

test('one door opens once, Daisy jumps onto the near cushion and clears it before the pilot sits', () => {
  for (const road of [false, true])
    for (const side of [-1, 1]) {
      const game = shift()
      besideDoor(game.f, road, side)
      game.restore()
      const follows = road && side === 1
      let opened = 0,
        last = 0,
        passed = false,
        landed = false,
        crossed = false
      for (let i = 0; i < 260; i++) {
        game.run(dt, () => ({ vehicle: i === 0 }))
        const f = game.f,
          p = f.pilot,
          r = f.daisy.ride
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
        if (!follows) assert.equal(r.door, 0)
        if (r.stage === 'approach') {
          const b = road ? f.truck : f
          assert.ok(gap(b, f.daisy) < 3.25)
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
      assert.equal(crossed, !follows)
      assert.equal(game.f.pilot.mode, road ? 'driving' : 'seated')
      assert.equal(game.f.daisy.ride.side, road ? 1 : -side)
    }
})

test('if the pilot stops in her landing spot Daisy waits before jumping through the shared door', () => {
  for (const road of [false, true]) {
    const game = shift(),
      f = game.f,
      p = f.pilot,
      d = f.daisy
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
        updateDaisy(f, dt)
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

test('on the Riverside cut bank Daisy uses the dry exit and scooches across on re-entry', () => {
  const game = shift()
  const { f } = game
  besideDoor(f, false)
  game.run(5, (_, i) => ({ vehicle: !i }))
  const x = 5.5,
    y = (-11 * Math.sqrt(3)) / 2
  Object.assign(f, { x, y, z: walkingHeight(x, y, 0), yaw: 0 })
  updateDaisy(f, dt)
  const r = f.daisy.ride
  assert.equal(r.side, -f.pilot.side)
  game.run(0.5, (_, i) => ({ vehicle: !i }))
  assert.equal(f.pilot.side, r.side)
  assert.ok(r.tuck > 0.9)
  game.run(1.4)
  assert.equal(r.stage, 'leaving')
  assert.equal(r.side, f.pilot.side)
  game.run(1.6)
  assert.equal(f.pilot.mode, 'walking')
  assert.equal(f.daisy.ride, undefined)
  assert.ok(gap(f.daisy, f.pilot) < 1.65)
  assert.ok(f.daisy.z > waterLevel(f.daisy.x))
  let between = false
  game.run(4.3, (_, i) => {
    const back = f.daisy.ride
    if (back?.stage === 'boarding' && Math.abs(seatPose(back).y) < 0.1) between = true
    return { vehicle: !i }
  })
  assert.ok(between)
  assert.equal(f.pilot.mode, 'seated')
  assert.equal(f.daisy.ride.side, -f.pilot.side)
  assert.ok(!f.daisy.ride.waiting && !f.daisy.ride.door)
})

test('driving from the passenger side waits for the shared door to latch even with immediate throttle', () => {
  const game = shift(),
    f = game.f
  besideDoor(f, true, 1)
  let pressed = false,
    held = 0
  game.run(6, (world, i) => {
    const go = pressed
    if (world.pilot.mode === 'driving' && world.truck.ready) pressed = true
    if (go && world.daisy.ride?.stage !== 'riding') {
      assert.equal(world.truck.speed, 0)
      held++
    }
    return { vehicle: i === 0, walk: { x: 0, y: 0, throttle: go ? 1 : 0 } }
  })
  assert.ok(held > 2)
  assert.equal(f.daisy.ride.stage, 'riding')
  assert.ok(f.truck.speed > 3)
})

test('the pilot holds the shared door for a late arrival even with the rotor running and collective up', () => {
  const game = shift(),
    f = game.f
  besideDoor(f, false)
  Object.assign(f.daisy, { x: -3.74, y: 6.48 })
  f.engine.stage = 'running'
  f.engine.turbine = f.rpm = 1
  let held = 0,
    pressed = false
  game.run(5.5, (world, i) => {
    const boarding = world.pilot.mode === 'entering' && world.daisy.ride?.stage !== 'riding'
    const waiting =
      boarding && world.daisy.ride?.stage === 'approach' && frontDoor(crossingTime - world.pilot.clock) === 1
    const turnBack = waiting && !pressed
    if (boarding) {
      assert.ok(world.grounded)
      assert.equal(world.lever, 0)
    }
    if (waiting) {
      pressed = true
      held++
    }
    if (world.pilot.mode === 'seated') assert.equal(world.daisy.ride.stage, 'riding')
    return { vehicle: i === 0 || turnBack, collectiveTarget: 1 }
  })
  assert.ok(held > 12)
  assert.equal(f.daisy.ride.stage, 'riding')
  assert.equal(f.daisy.ride.door, 0)
  assert.ok(!f.grounded && f.z > 0.6)
})

test('a passenger claims the truck bench first, while a rear cabin fare can fly with Daisy', () => {
  for (const road of [true, false]) {
    const game = shift()
    besideDoor(game.f, road)
    guest(game.f, road)
    game.run(4.7, (_, i) => ({ vehicle: i === 0 }))
    assert.equal(game.f.rider.mode, 'riding')
    assert.equal(payload(game.f, 0), road ? 0 : 1.25)
    assert.equal(game.f.pilot.mode, road ? 'driving' : 'seated')
    if (road) {
      assert.match(game.f.pilot.feedback, /Daisy will wait/)
      const at = { ...game.f.daisy }
      game.run(2.22, () => ({ walk: { x: 0, y: 0, throttle: 0.65 } }))
      assert.equal(game.f.daisy.ride, undefined)
      assert.ok(gap(at, game.f.daisy) < 0.2)
      assert.ok(gap(at, game.f.truck) > 5)
    } else {
      assert.equal(game.f.daisy.ride.stage, 'riding')
      const f = game.f
      f.grounded = false
      f.z = 18
      Object.assign(f.pilot, { mode: 'exiting', rappel: { top: 19 } })
      // Stepping onto a line in midair must not open the other door.
      for (let i = 0; i < 240; i++) updateDaisy(f, dt)
      assert.equal(f.daisy.ride.side, -f.pilot.side)
      assert.equal(f.daisy.ride.stage, 'riding')
      assert.equal(f.daisy.ride.door, 0)
      assert.ok(f.daisy.z > 18)
    }
  }
})
