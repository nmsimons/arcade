import assert from 'node:assert/strict'
import test from 'node:test'
import { benchPitch } from '../src/games/chopperValley/boarding.ts'
import { door } from '../src/games/chopperValley/buildings/inventory.ts'
import { jambInset } from '../src/games/chopperValley/buildings/rooms.ts'
import { cockpitPose, riderPose } from '../src/games/chopperValley/cabin.ts'
import { passengerSeat } from '../src/games/chopperValley/carryPose.ts'
import { cast } from '../src/games/chopperValley/cast.ts'
import { workingPose } from '../src/games/chopperValley/chores.ts'
import { traveller } from '../src/games/chopperValley/crew.ts'
import { drawVisit, seatedDriver } from '../src/games/chopperValley/doors.ts'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { patrol } from '../src/games/chopperValley/gait.ts'
import { Mesh } from '../src/games/chopperValley/geometry.ts'
import { greeting } from '../src/games/chopperValley/greeting.ts'
import { fleetModels } from '../src/games/chopperValley/life.ts'
import { suv } from '../src/games/chopperValley/motorPool.ts'
import { crossingTime } from '../src/games/chopperValley/pilot.ts'
import { expressionFor } from '../src/games/chopperValley/portraits.ts'
import { people } from '../src/games/chopperValley/residents.ts'
import { cabPose } from '../src/games/chopperValley/truckCab.ts'
import { bays } from '../src/games/chopperValley/valley.ts'

function scene() {
  const f = initialFlight(undefined, 0, true)
  Object.assign(f, { x: 0, y: 0, z: 0, time: 0 })
  f.pilot.focus = 0
  for (const p of f.staff) {
    Object.assign(p, {
      trip: undefined,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      floor: () => 0,
      tread: undefined,
      injury: undefined,
    })
    stand(p, true)
  }
  return f
}

class Actor extends Mesh {
  pieces = []
  joints = []
  stamp(part) {
    this.pieces.push(part)
    this.joints.push(this.transform([0, 0, 0]))
    super.stamp(part)
  }
}

function render(f, p, { x = 0, y = 0, yaw = 0, pose } = {}) {
  const actor = new Actor()
  pose ??= workingPose(p, f.time, f.conversation?.id === p.profile.id ? f.conversation : undefined)
  traveller(actor, f, [x, y, 0], yaw, 0, pose, p)
  return actor
}

function bounds({ data }) {
  let left = Infinity,
    right = -Infinity,
    ground = Infinity,
    top = -Infinity
  for (let i = 0; i < data.length; i += 5) {
    left = Math.min(left, data[i + 1])
    right = Math.max(right, data[i + 1])
    ground = Math.min(ground, data[i + 2])
    top = Math.max(top, data[i + 2])
  }
  return { left, right, ground, top }
}

test('all residents keep their own proportions and walk through a standard door with boots on the ground', () => {
  const f = scene()
  assert.deepEqual(Object.keys(cast).sort(), people.map((p) => p.id).sort())
  const heights = [],
    widths = []
  for (const person of f.staff) {
    const id = person.profile.id
    const still = bounds(render(f, person))
    heights.push(still.top)
    widths.push(still.right - still.left)
    for (let i = 0; i <= 16; i++) {
      const gait = patrol(1.3 + i / 12, 12, person.index)
      const { left, right, ground, top } = bounds(render(f, person, { pose: { gait, duck: 0, reach: 0 } }))
      assert.ok(Math.max(-left, right) < door.width / 2 - jambInset, id + ' hits a jamb')
      assert.ok(top < door.height, id + ' hits the lintel')
      assert.ok(Math.abs(ground) < 0.012, id + ' loses ground contact')
    }
  }
  assert.ok(Math.max(...heights) - Math.min(...heights) > 0.15)
  assert.ok(Math.max(...widths) - Math.min(...widths) > 0.15)
})

test('only the speaker reacts to a greeting and a dressing takes priority over the reply', () => {
  const f = scene()
  const kit = f.staff.find((a) => a.profile.id === 'kit'),
    nina = f.staff.find((a) => a.profile.id === 'nina')
  const original = render(f, kit).pieces,
    neighbour = render(f, nina).pieces
  const reply = { id: 'kit', ...greeting('happy', false, 0) }
  f.conversation = reply
  assert.equal(expressionFor(undefined, reply, -0.1), 'rest')
  assert.equal(expressionFor(undefined, reply, 0.07), 'happy')
  assert.equal(expressionFor(undefined, reply, 0.3), 'wink')
  assert.equal(expressionFor(undefined, reply, reply.duration - reply.reply), 'rest')
  f.time = reply.reply + 0.3
  kit.attention = 1
  const waving = render(f, kit).pieces
  assert.equal(waving[0], original[0])
  assert.notEqual(waving[1], original[1])
  assert.notEqual(waving.at(-1), original.at(-1))
  assert.equal(render(f, nina).pieces[1], neighbour[1])
  kit.injury = { kind: 'head' }
  const bandaged = render(f, kit).pieces[1]
  assert.notEqual(bandaged, waving[1])
  f.conversation = undefined
  assert.equal(render(f, kit).pieces[1], bandaged)
  kit.injury = undefined
  assert.equal(render(f, kit).pieces[1], original[1])
  // The resting smile should lift equally at both corners.
  const mouth = original[1].data,
    corners = [-Infinity, -Infinity]
  for (let i = 0; i < mouth.length; i += 5) {
    if (mouth[i + 3] === 0x28191d && mouth[i + 2] < 0.13 && Math.abs(mouth[i + 1]) > 0.03) {
      const side = Number(mouth[i + 1] > 0)
      corners[side] = Math.max(corners[side], mouth[i + 2])
    }
  }
  assert.ok(Number.isFinite(corners[0]) && Math.abs(corners[0] - corners[1]) < 0.0001)
})

test('three adjoining chopper seats and the SUV fit even the broadest shoulders, slings and bandages', () => {
  const f = scene()
  for (const person of f.staff)
    for (const injury of [
      undefined,
      { kind: 'arm', side: 1 },
      { kind: 'arm', side: -1 },
      { kind: 'leg', side: 1 },
      { kind: 'leg', side: -1 },
      { kind: 'head' },
    ]) {
      person.injury = injury
      const label = person.profile.id + ' ' + (injury?.kind ?? 'healthy')
      for (const station of [-1, 0, 1]) {
        const seated = cockpitPose(station || 1, 0, false, true)
        if (!station) seated.y = 0
        passengerSeat(seated.pose, person)
        const { left, right, top } = bounds(render(f, person, seated))
        assert.ok(
          left > (station - 0.5) * benchPitch && right < (station + 0.5) * benchPitch,
          label + ' spills into another seat',
        )
        assert.ok(top < 2.15, label + ' hits the chopper roof')
      }
      for (const [side, rear] of [
        [-1, true],
        [1, true],
        [1, false],
      ]) {
        const seat = cabPose(side, 0, false, 0, 0, undefined, undefined, true, 0, rear)
        const { left, right, top } = bounds(render(f, person, seat))
        assert.ok(
          (side > 0 ? left > 0 : right < 0) && Math.max(-left, right) < suv.halfWidth,
          label + ' leaves the SUV seat',
        )
        assert.ok(top < 1.795, label + ' hits the window rail')
      }
    }
})

test('passengers clear the SUV seat, step and opening in both directions even with a head injury', () => {
  const f = scene()
  // Sample the foot transfer, the seated pivot and the reach back to the latch.
  const phases = [0.4, 0.75, 0.82, 0.96, 1, 1.18, 1.34, 1.52, 1.68, 1.73, 1.79, 1.86, 2.36, 2.46]
  for (const person of f.staff)
    for (const injury of [undefined, { kind: 'head' }]) {
      person.injury = injury
      for (const [side, rear] of [
        [1, false],
        [1, true],
        [-1, true],
      ]) {
        const jamb = rear ? suv.rearJamb : suv.frontJamb
        const hinge = rear ? suv.rearHinge : suv.frontHinge
        for (const entering of [true, false])
          for (const t of phases) {
            const seat = cabPose(side, t, entering, 0, 0, undefined, undefined, true, 0, rear)
            const { data, joints } = render(f, person, seat)
            const label = `${person.profile.id} ${injury?.kind ?? 'healthy'} ${rear ? 'rear' : 'front'} ${entering ? 'in' : 'out'} at ${t}`
            // The rig ends with six pieces per side, each ending in the hand.
            if (t <= 0.82) {
              const freeHand = joints.at(side > 0 ? -7 : -1)
              assert.ok(freeHand[2] > (rear ? 0.726 : 0.673), label + ' drops a hand through the cushion')
            }
            for (let i = 0; i < data.length; i += 5) {
              const x = data[i],
                y = side * data[i + 1],
                z = data[i + 2]
              if (y < 0.975 && z < 0.45) {
                assert.ok(z >= (y < 0.75 ? 0.45 : 0.372) - 0.001, label + ' goes through the tread or footwell')
              }
              // The window leans in above the pressed shoulder of the door.
              if (z < 0.491) continue
              const skin =
                z < 1.052
                  ? 0.898
                  : z < 1.106
                    ? 0.898 - (0.058 * (z - 1.052)) / 0.054
                    : 0.84 - 0.052 * Math.min(1, (z - 1.106) / 0.689)
              if (y > skin - 0.035 && y <= skin + 0.005)
                assert.ok(x >= jamb && x <= hinge && z < 1.795, label + ' hits the door frame')
            }
          }
      }
    }
})

test('a passenger supporting a head injury can release the rear sill without snapping the free elbow', () => {
  const f = scene()
  for (const person of f.staff) {
    person.injury = { kind: 'head' }
    let previous
    // Leaving on the left, the right arm steadies the passenger on
    // the sill while the left hand stays against the head dressing.
    for (let frame = 99; frame <= 131; frame++) {
      const seat = cabPose(-1, frame / 60, false, 0, 0, undefined, undefined, true, 0, true)
      const elbow = render(f, person, seat).joints.at(-2)
      if (previous) {
        const travel = Math.hypot(...elbow.map((v, i) => v - previous[i]))
        assert.ok(travel < 0.135, `${person.profile.id} elbow jumped at frame ${frame}`)
      }
      previous = elbow
    }
  }
})

test('drivers keep the same clothes and clear their own car door in both directions', () => {
  const f = scene(),
    models = fleetModels(Actor)
  let count = 0
  for (const p of f.staff) {
    const bay = bays.findIndex((b) => b.id === p.profile.car)
    if (bay < 0 || bays[bay].tray) continue
    count++
    const car = models.parked[bay].mobile,
      leaf = car.leaves[car.door]
    const seat = car.gear.seat,
      jacket = render(f, p).pieces[0]
    const parked = seatedDriver(Actor, seat, p.index, p)
    assert.equal(parked.pieces[0], jacket)
    assert.ok(bounds(parked).top < leaf.top)
    for (const entering of [false, true])
      for (let i = 1; i < 32; i++) {
        const m = new Actor()
        const visit = { entering, progress: i / 32, open: 1, distance: 0 }
        drawVisit(m, f, car, car.door, visit, p.index, 0, seat, p)
        assert.equal(m.pieces[0], jacket)
        const b = m.data
        for (let j = 0; j < b.length; j += 5) {
          const x = b[j],
            y = -b[j + 1],
            z = b[j + 2]
          if (y < leaf.outside - 0.107 || y > leaf.outside || z < leaf.bottom - 0.18) continue
          assert.ok(
            x >= leaf.start && x <= leaf.end && z >= leaf.bottom && z <= leaf.top,
            p.profile.id + ' clips the ' + p.profile.car + ' door at ' + visit.progress,
          )
        }
      }
  }
  assert.ok(count > 0)
})

test('a distant driver stays in the moving vehicle frame when the door opens', () => {
  const f = scene()
  const car = fleetModels(Mesh).sedan
  const m = new Mesh()
  m.pixelsPerMetre = 3
  m.transform = ([x, y, z]) => [42 - y, 65 + x, z]
  const visit = { entering: false, progress: 0.4, open: 1, distance: 0 }
  drawVisit(m, f, car, car.door, visit, 53, 0, car.gear.seat)
  const { left, right } = bounds(m)
  assert.ok(left > 63 && right < 67 && left < right)
})

test('hats, hair and packs clear the chopper slider when turning through it from either side', () => {
  const f = scene()
  for (const person of f.staff)
    for (const side of [-1, 1])
      for (const mode of ['boarding', 'leaving']) {
        for (const phase of [0.17, 0.25, 0.32, 0.4, 0.49, 0.57, 0.65]) {
          const rider = { person, side, mode, clock: phase * crossingTime, ground: 0 }
          const { data } = render(f, person, riderPose(rider))
          for (let i = 0; i < data.length; i += 5) {
            const y = side * data[i + 1]
            if (y > 0.93 && y < 1.06) assert.ok(data[i + 2] < 2.15, person.profile.id + ' clips the rail')
          }
        }
      }
})
