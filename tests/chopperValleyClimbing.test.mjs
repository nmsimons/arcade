import assert from 'node:assert/strict'
import test from 'node:test'
import { lines } from '../src/games/chopperValley/access.ts'
import { bootTimes } from '../src/games/chopperValley/boarding.ts'
import { worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { sill } from '../src/games/chopperValley/buildings/rooms.ts'
import { walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { riverside } from '../src/games/chopperValley/district.ts'
import { basis, hoverBlocker, hoverLever, initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { plant } from '../src/games/chopperValley/gait.ts'
import { onFoot } from '../src/games/chopperValley/input.ts'
import { cottageRooms } from '../src/games/chopperValley/lakeBuildings.ts'
import { rung } from '../src/games/chopperValley/ladder.ts'
import { helicopter, LiveMesh } from '../src/games/chopperValley/geometry.ts'
import { crossingTime } from '../src/games/chopperValley/pilot.ts'
import { beltEye, hanging, rig } from '../src/games/chopperValley/rappel.ts'
import { drawPilotHarness } from '../src/games/chopperValley/rescueWinchModel.ts'
import { footing } from '../src/games/chopperValley/traversal.ts'
import { outdoorPose } from '../src/games/chopperValley/traversalPose.ts'
import { airfield } from '../src/games/chopperValley/airfield.ts'
import { fixtures } from '../src/games/chopperValley/valley.ts'

const tick = (f, climb = 0, vehicle = false) =>
  step(f, { ...neutral(), vehicle, walk: { x: 0, y: 0, climb } })

function hover(region, start = 0) {
  const f = initialFlight(region, start)
  Object.assign(f, { z: f.z + 8, grounded: false, lever: hoverLever(0), steadyTime: 1 })
  step(f, { ...neutral(), toggleHover: true })
  return f
}

test('Y only operates a vehicle, even beside a bag or a rope', () => {
  const f = initialFlight(),
    p = f.pilot
  for (const { x, y } of [f.kit, lines[0]]) {
    Object.assign(p, { x, y, mode: 'walking', focus: 1 })
    stand(p)
    tick(f, 0, true)
    assert.equal(p.travel.mode, 'ground')
    assert.equal(f.kit.transfer, null)
  }
})

test('each silo, bin and water tower has a ladder with a walkable landing', () => {
  const towers = fixtures.filter(b => ['grain', 'bin', 'water'].includes(b.use))
  assert.equal(towers.length, 7)
  for (const { line, use } of towers) {
    assert.ok(lines.includes(line) && line.ladder)
    const f = initialFlight(), p = f.pilot
    Object.assign(p, {
      mode: 'walking', focus: 1, yaw: Math.atan2(line.dy, line.dx),
      x: line.x - line.dx * .6, y: line.y - line.dy * .6, z: 0,
    })
    stand(p)
    step(f, { ...neutral(), interact: true })
    for (let i = 0; i < 500 && p.travel.mode !== 'ground'; i++) tick(f, 1)
    assert.equal(p.travel.mode, 'ground')
    assert.ok(Math.abs(p.z - line.top) < .1)
    // Step onto the cap, or sideways along the shelf in front of the tank.
    const start = { x: p.x, y: p.y }
    const walk = use === 'water' ? { x: .28, y: 0 } : { x: .28 * line.dx, y: .28 * line.dy }
    for (let i = 0; i < 35; i++) step(f, { ...neutral(), walk })
    assert.equal(p.travel.mode, 'ground')
    assert.ok(p.z >= line.top - .1 && Math.hypot(p.x - start.x, p.y - start.y) > .6, use)
  }
})

test('climb the Crew Quarters bunk, hold at the last rung and return to the room floor', () => {
  const lot = riverside.bunkhouse.lot
  const b = walkAt(lot)(0).floor.props.find(p => p.item === 'bunk')
  for (const key of ['KeyS', 'KeyQ']) {
    const f = initialFlight(), p = f.pilot
    f.rooms = cottageRooms()
    Object.assign(p, worldPoint(lot, b.x + b.w / 2 + .55, b.y + .66), {
      z: lot.z + sill, mode: 'walking', focus: 1, yaw: Math.PI,
    })
    stand(p)
    f.rooms.resume(f, 0)
    const cut = f.rooms.cut
    assert.equal(cut.lot, lot)
    const press = key => step(f, { ...neutral(), walk: onFoot(new Set([key]), 0) })
    if (key === 'KeyQ') step(f, { ...neutral(), interact: true })
    for (let i = 0; i < 100; i++) press(key === 'KeyQ' ? 'KeyW' : 'KeyA')
    assert.equal(p.travel.mode, 'ladder')
    assert.equal(p.z, lot.z + sill + 3 * rung)
    assert.equal(f.rooms.cut, cut)
    for (let i = 0; i < 90 && p.travel.mode === 'ladder'; i++)
      press(key === 'KeyQ' && i > 0 ? '' : key)
    assert.equal(p.travel.mode, 'ground')
    assert.equal(p.z, lot.z + sill)
    assert.equal(f.rooms.cut, cut)
  }
})

test('a standing jump beside the bottom rung leaves the ladder for a deliberate grab', () => {
  for (const line of lines.filter((l) => l.ladder)) {
    const f = initialFlight(), p = f.pilot
    const z = line.base ?? 0
    Object.assign(p, {
      mode: 'walking', focus: 1, yaw: Math.atan2(line.dy, line.dx),
      x: line.x - line.dx * 0.59, y: line.y - line.dy * 0.59, z,
    })
    stand(p)
    const walk = { x: 0, y: 0 }
    for (let i = 0; i < 10; i++) step(f, { ...neutral(), walk: { ...walk, jump: true } })
    assert.equal(p.travel.mode, 'air')
    assert.ok(p.z > z + 0.3)
    for (let i = 0; i < 65; i++) tick(f)
    assert.equal(p.travel.mode, 'ground')
    step(f, { ...neutral(), walk, action: true })
    assert.equal(p.travel.mode, 'ladder')
  }
})

test('a low or high exit works but an obstructed landing patch keeps the pilot inside', () => {
  for (const z of [1.5, 3.8, 24.1, 25, 25.1, 49.9, 50, 50.1, 100]) {
    const f = Object.assign(hover(), { z })
    tick(f, 0, true)
    assert.equal(f.pilot.mode, 'exiting')
    assert.equal(f.pilot.rappel.top, z)
  }
  for (const region of [
    { ...airfield, obstruction: () => 4 },
    { ...airfield, ground: () => -1 },
    { ...airfield, nearbyTrees: () => [{ x: 2.1, y: 0.6, z: 0, h: 4 }] },
  ])
    assert.equal(rig(hover(region)), undefined)
})

test('a rappel from either skid holds altitude, brakes and returns control in Blackwood and flight school', () => {
  for (const f of [hover(), hover(airfield), hover(airfield, 1), hover(airfield, 2)]) {
    const p = f.pilot,
      top = f.z
    p.side = f.region ? -1 : 1
    tick(f, 0, true)
    const r = p.rappel
    assert.equal(r.top, top)
    for (let i = 0; i < 200; i++) tick(f)
    assert.equal(p.travel.mode, 'rappel')
    for (let i = 0; i < 42; i++) tick(f, -1)
    for (let i = 0; i < 18; i++) tick(f)
    const z = p.z,
      phase = f.phase
    assert.ok(z < top - 1 && z > r.floor + 1)
    for (let i = 0; i < 55; i++) tick(f)
    assert.equal(p.z, z)
    assert.ok(f.phase > phase)
    for (let i = 0; i < 180; i++) tick(f, -1)
    assert.equal(p.travel.mode, 'ground')
    assert.equal(p.z, r.floor)
    assert.equal(f.z, top)
    assert.equal(footing(f, f.x, f.y, p.z), p.z)
    // Come back from a few real strides away. The last step uses the
    // same planted gait as boarding a parked aircraft.
    for (let i = 0; i < 11; i++) step(f, { ...neutral(), walk: { x: 0, y: 0.4 } })
    for (let i = 0; i < 20; i++) tick(f)
    assert.ok(Math.hypot(p.x - r.x, p.y - r.y) > 0.16)
    tick(f, 0, true)
    assert.equal(p.mode, 'approaching')
    for (let i = 0; i < 540; i++) tick(f, 1)
    assert.equal(p.mode, 'seated')
    assert.equal(p.rappel, null)
    assert.ok(f.autoHover && f.z === top)
    step(f, { ...neutral(), toggleHover: true })
    for (let i = 0; i < 60; i++) step(f, { ...neutral(), collectiveTarget: 1 })
    assert.ok(f.z > top + 0.5)
  }
})

test('every ladder has a clear approach, a loaded hand and toe, and a roof step within leg reach', () => {
  for (const l of lines.filter((l) => l.ladder)) {
    const f = initialFlight(),
      p = f.pilot
    Object.assign(p, {
      x: l.x - l.dx * 0.7,
      y: l.y - l.dy * 0.7,
      z: l.base ?? 0,
      mode: 'walking',
      focus: 1,
      yaw: Math.atan2(l.dy, l.dx),
    })
    stand(p)
    assert.equal(footing(f, p.x, p.y, p.z), l.base ?? 0)
    step(f, { ...neutral(), interact: true })
    let checked = 0
    for (const direction of [1, -1]) {
      if (direction < 0) step(f, { ...neutral(), interact: true })
      for (let i = 0; i < 420; i++) {
        tick(f, direction)
        if (p.travel.mode === 'ground') break
        const a = outdoorPose(p)
        let hand = false,
          sole = false
        const offset = (p.x - l.x) * l.dx + (p.y - l.y) * l.dy
        for (const side of [-1, 1]) {
          const boot = a.foot(side)
          const leg = plant(undefined, side, a.shift, 0, boot)
          if (p.travel.mode === 'mantle' || p.z > l.top - 1.15) {
            assert.ok(leg.reach >= a.hips - 0.005)
            if (offset + boot.x + 0.219 > 0.27) assert.ok(p.z + boot.clearance >= l.top - 0.005)
          }
          const atRung = h=>Math.abs((h-(l.base??0))/rung - Math.round((h-(l.base??0))/rung))<1e-5
          const glove = a.hand(side)
          if (Math.abs(glove[0] + offset) < 0.001 && atRung(p.z + glove[2] - 0.035)) hand = true
          if (Math.abs(boot.x + offset + 0.166) < 0.001 && atRung(p.z + boot.clearance - 0.055)) sole = true
        }
        if (p.z > (l.base ?? 0)+0.5 && p.z < l.top - 2.1) {
          assert.ok(hand && sole)
          checked++
        }
      }
      assert.equal(p.travel.mode, 'ground')
      assert.equal(p.z, direction > 0 ? l.top : l.base ?? 0)
    }
    assert.ok(checked > 160)
  }
})

test('climbing a fixed rope still pulls past alternating planted gloves', () => {
  const f = initialFlight()
  const p = f.pilot
  Object.assign(p, { x: -15, y: -62.65, z: 0, mode: 'walking', focus: 1, yaw: -Math.PI / 2 })
  stand(p)
  step(f, { ...neutral(), interact: true })
  let last,
    lastBoots,
    steps = 0,
    changes = 0,
    loaded = 0,
    exchange = 0
  for (let i = 0; i < 140; i++) {
    tick(f, 1)
    if (p.z < 0.55 || p.z > 4.1 || i < 25) continue
    const pose = outdoorPose(p)
    const hands = [-1, 1].map((s) => pose.hand(s)[2] + p.z)
    if (last) {
      const fixed = hands.map((z, k) => Math.abs(z - last[k]) < 1e-6)
      assert.ok(fixed.some(Boolean), `no fixed hand on tick ${i}`)
      if (fixed[0] !== fixed[1]) {
        const support = fixed[0] ? -1 : 1
        if (loaded !== support) {
          // A full-speed pull lasts about 21 ticks from grip to grip.
          if (changes > 1) assert.ok(i - exchange >= 19 && i - exchange <= 24)
          exchange = i
          changes++
        }
        loaded = support
      }
    }
    last = hands
    const boots = [-1, 1].map((s) => pose.foot(s))
    if (p.z > 0.82 && p.z < 3.54) {
      const heights = boots.map((b) => p.z + b.clearance)
      if (lastBoots) {
        const planted = heights.map((h, k) => Math.abs(h - lastBoots[k]) < 1e-6)
        assert.ok(planted.some(Boolean), `both boots slid on tick ${i}`)
        if (planted[0] !== planted[1]) steps |= planted[0] ? 1 : 2
      }
      lastBoots = heights
    }
    assert.ok(pose.elbowDown > 0.9)
  }
  assert.ok(changes >= 5)
  assert.equal(steps, 3, 'both boots took weight on the wall')
})

test('the powered line lifts the harness, gloves and loose end together, holds, then pays out on reversal', () => {
  for (const region of [undefined, airfield]) {
    const f = hover(region), p = f.pilot
    f.z += 35
    tick(f, 0, true)
    for (let i = 0; i < 210; i++) tick(f)
    const line = p.rappel, rope = line.tail
    for (let i = 0; i < 394; i++) tick(f, -1)
    for (let i = 0; i < 24; i++) tick(f)
    const lower = p.z
    const grips = [-1, 1].map(side => hanging(p).hand(side))
    for (let i = 0; i < 182; i++) {
      tick(f, 1)
      assert.equal(p.rappel, line)
      assert.equal(line.tail, rope)
      for (const side of [-1, 1]) assert.deepEqual(hanging(p).hand(side), grips[side > 0 ? 1 : 0])
      assert.ok(Math.abs(line.reeled - (p.z - lower)) < 1e-5)
    }
    const lift = p.z - lower
    assert.ok(lift > 13 && lift < 14)
    assert.ok(Math.abs(rope.p[rope.n][2] - lift) < .3)
    for (let i = 0; i < 22; i++) tick(f)
    const brake = p.z
    for (let i = 0; i < 75; i++) tick(f)
    assert.equal(p.z, brake)
    for (let i = 0; i < 206; i++) tick(f, -1)
    assert.equal(line.reeled, 0)
    assert.ok(p.z < lower)
    for (let i = 0; i < 220; i++) tick(f, -1)
    assert.equal(p.travel.mode, 'ground')
    assert.ok(rope.p[rope.n][2] < .35)
    tick(f, 0, true)
    for (let i = 0; i < 880 && p.mode !== 'seated'; i++) tick(f, 1)
    assert.ok(p.mode === 'seated' && !p.rappel && f.autoHover)
  }
})

test('the solo belt wraps on the ground, locks the snap, then pays it out again on landing', () => {
  for (const region of [undefined, airfield]) {
    const f = hover(region), p = f.pilot
    p.side = region ? -1 : 1
    tick(f, 0, true)
    for (let i = 0; i < 380; i++) tick(f, -1)
    const line = p.rappel, rope = line.tail
    const tip = () => rope.p[rope.n]
    const floor = p.z
    assert.equal(p.travel.mode, 'ground')
    assert.ok(tip()[2] < floor + .3)
    tick(f, 0, true)
    for (let i = 0; i < 90 && p.mode === 'approaching'; i++) tick(f)
    const mesh = new LiveMesh()
    function beltReach() {
      mesh.length = 0
      drawPilotHarness(mesh, f, hanging(p))
      let front = -.5
      for (let i = 0; i < mesh.length; i += 5)
        front = Math.max(front, (mesh.buffer[i] - p.x) * Math.cos(p.yaw) + (mesh.buffer[i + 1] - p.y) * Math.sin(p.yaw))
      return front
    }
    const reaches = []
    for (let i = 0; i < 42; i++) {
      if (i % 10 === 0) reaches.push(beltReach())
      tick(f)
      assert.equal(p.z, floor, 'clipping in must not lift the pilot')
      if (i === 17) {
        assert.ok(tip()[2] > floor + .24 && tip()[2] < floor + .84)
        assert.ok(hanging(p).look < -.26)
      }
    }
    assert.ok(reaches[0] < reaches[1] && reaches[1] < reaches[2] && reaches[2] < reaches[4])
    function clipped() {
      assert.equal(line.tail, rope)
      const [x, y, z] = beltEye(hanging(p))
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
      const [u, v, h] = tip()
      assert.ok(Math.hypot(u - p.x - c * x + s * y, v - p.y - s * x - c * y, h - p.z - z) < .002)
    }
    clipped()
    for (let i = 0; i < 70; i++) {
      tick(f, 1)
      clipped()
    }
    assert.ok(p.z > floor + 4)
    for (let i = 0; i < 155; i++) {
      tick(f, -1)
      assert.equal(line.tail, rope)
    }
    assert.equal(p.travel.mode, 'ground')
    assert.ok(tip()[2] < floor + .32)
    tick(f, 1, true)
    for (let i = 0; i < 510 && p.mode !== 'seated'; i++) {
      tick(f, 1)
      if (p.mode === 'entering') {
        assert.equal(line.tail, rope)
        assert.ok(tip()[2] > f.z + .75, 'no loose line under the skid during stowage')
      }
    }
    assert.equal(p.mode, 'seated')
    assert.equal(p.rappel, null)
  }
})

test('pausing partway up the ladder brings the free hand and boot to rest on real rungs', () => {
  const l = lines.find((line) => line.ladder)
  const f = initialFlight(),
    p = f.pilot
  Object.assign(p, { x: l.x, y: l.y - 0.45, z: 0, yaw: Math.PI / 2, mode: 'walking', focus: 1 })
  stand(p)
  step(f, { ...neutral(), interact: true })
  for (let i = 0; i < 72; i++) tick(f, 1)
  const z = p.z
  for (let i = 0; i < 32; i++) tick(f)
  assert.equal(p.z, z)
  const pose = outdoorPose(p)
  assert.equal(pose.hand(1)[2], pose.hand(-1)[2])
  assert.equal(pose.foot(1).clearance, pose.foot(-1).clearance)
  tick(f, -1)
  assert.ok(z - p.z < 0.01)
})

test('a pause at the foot of a rope keeps the grip until stepping away', () => {
  const f = initialFlight(),
    p = f.pilot
  Object.assign(p, { x: -11.86, y: 6, z: 0, mode: 'walking', focus: 1, yaw: Math.PI })
  stand(p)
  step(f, { ...neutral(), interact: true })
  for (let i = 0; i < 50; i++) tick(f)
  assert.equal(p.travel.mode, 'rope')
  assert.equal(outdoorPose(p).gripWeight(-1), 1)
  for (let i = 0; i < 20 && p.travel.mode === 'rope'; i++) tick(f, -1)
  assert.equal(p.travel.mode, 'ground')
  assert.equal(outdoorPose(p).gripWeight(-1), 1)
  for (let i = 0; i < 12; i++) tick(f)
  assert.equal(outdoorPose(p).hand, undefined)
})

test('one boot supports the pilot all the way from the upper rungs onto the roof and back', () => {
  for (const l of lines.filter((l) => l.ladder)) {
    const f = initialFlight(),
      p = f.pilot,
      t = p.travel
    Object.assign(p, {
      x: l.x - 0.64 * l.dx,
      y: l.y - 0.64 * l.dy,
      z: l.base ?? 0,
      yaw: Math.atan2(l.dy, l.dx),
      mode: 'walking',
      focus: 1,
    })
    stand(p)
    for (const direction of [1, -1]) {
      step(f, { ...neutral(), interact: true })
      let checked = 0
      for (let i = 0; i < 430; i++) {
        tick(f, direction)
        if (t.mode === 'ground') break
        if (p.z < l.top - 1.7) continue
        const pose = outdoorPose(p)
        const along = (p.x - l.x) * l.dx + (p.y - l.y) * l.dy
        const support = [-1, 1].some((s) => {
          const foot = pose.foot(s)
          const h = p.z + foot.clearance
          if (along + foot.x > 0.27 && Math.abs(h - l.top) < 0.001) return true
          const at = (h - (l.base??0) - 0.055) / rung
          return Math.abs(along + foot.x + 0.166) < 0.001 && Math.abs(at - Math.round(at)) < 0.001
        })
        assert.ok(support, 'Lost both footholds at ' + p.z)
        checked++
      }
      assert.ok(checked > 40)
      assert.equal(t.mode, 'ground')
    }
  }
})

function brakedLine(side, frames) {
  const f = initialFlight(), p = f.pilot
  p.side = side
  Object.assign(f, { z: 16, grounded: false, yaw: -.76, lever: hoverLever(0), steadyTime: 1 })
  step(f, { ...neutral(), toggleHover: true })
  tick(f, 0, true)
  for (let i = 0; i < 205; i++) tick(f)
  for (let i = 0; i < frames; i++) tick(f, -1)
  for (let i = 0; i < 30; i++) tick(f)
  assert.equal(p.travel.mode, 'rappel')
  return { f, p, line: p.rappel, arc: p.travel.ride }
}

// Check where each segment passes the underside of the tread and runner.
// Its two endpoints can both be clear while the rope cuts through the skid.
function checkSkid(path, side) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i]
    for (const [z, edge] of [[-1.061, 1.26], [-1.447, 1.062]]) {
      if (a[2] < z) continue
      const t = b[2] < z ? (a[2] - z) / (a[2] - b[2]) : 1
      assert.ok(side * (a[1] + t * (b[1] - a[1])) > edge + .015)
    }
  }
}

test('an inward swing rolls over each skid, reverses and swings free without hitting a stop', () => {
  for (const side of [-1, 1]) {
    const { f, p, line, arc } = brakedLine(side, 84)
    const altitude = p.z
    let under = 0, beyond = 0, contacts = 0
    for (let i = 0; i < 270; i++) {
      const speed = arc.speed
      const walk = onFoot(new Set(i < 128 ? ['KeyD'] : []), -line.yaw, undefined, 'rappel')
      step(f, { ...neutral(), walk })
      assert.ok(Math.abs(p.z - arc.rise - altitude) < .001)
      assert.ok(Math.abs(speed - arc.speed) < .17, 'abrupt change in swing velocity')
      checkSkid(line.guides.path, side)
      if (line.guides.path.length > 4) contacts++
      under = Math.min(under, arc.away)
      beyond = Math.max(beyond, arc.away)
    }
    assert.ok(contacts > 60 && under < -2 && beyond > 1)
  }
})

test('shortening a swinging line gathers the arc smoothly all the way to the skid', () => {
  for (const frames of [35, 84, 150]) {
    const { f, p, line } = brakedLine(1, frames)
    let velocity = [0, 0, 0]
    for (let i = 0; i < 370 && p.mode === 'walking'; i++) {
      const previous = [p.x, p.y, p.z]
      const key = i < 91 ? (frames === 35 ? 'KeyA' : 'KeyD') : 'KeyW'
      step(f, { ...neutral(), walk: onFoot(new Set([key]), -line.yaw, undefined, 'rappel') })
      if (p.mode !== 'walking') break
      const next = [p.x, p.y, p.z].map((v, k) => (v - previous[k]) * 60)
      const change = Math.hypot(...next.map((v, k) => v - velocity[k]))
      assert.ok(change < .45, 'the winch snapped the pilot back')
      velocity = next
    }
    assert.equal(p.mode, 'entering')
    assert.ok(Math.hypot(velocity[0], velocity[1]) < .5)
  }
})

test('both boots clear the step and the reach stays smooth on the way to the line and back', () => {
  const mesh = new LiveMesh()
  for (const side of [-1, 1]) {
    const f = hover(), p = f.pilot
    p.side = side
    tick(f, 0, true)
    const planted = { exiting: 0, entering: 0 }
    let previous
    for (let i = 0; i < 550 && p.mode !== 'seated'; i++) {
      const time = p.mode === 'entering' ? crossingTime - p.clock : p.clock
      if (time >= bootTimes.lead.step && f.z - p.z < .85) {
        const vertices = helicopter(f, 0, undefined, mesh)
        const body = basis(f.yaw, f.pitch, f.roll)
        const out = body(0, side, 0), up = body(0, 0, 1)
        // A smooth wrist path can still flip the elbow or spin the sleeve.
        // Track the rendered pilot between consecutive 60 Hz crossing frames.
        const current = vertices.slice(mesh.bodyStart, mesh.pilotEnd)
        let contact = false
        for (let j = 0; j < current.length; j += 5) {
          if (previous && p.mode !== 'walking') {
            const distance = Math.hypot(
              current[j] - previous[j], current[j + 1] - previous[j + 1], current[j + 2] - previous[j + 2],
            )
            assert.ok(distance < .1, 'pilot snapped between the door and the line')
          }
          const x = current[j] - f.x, y = current[j + 1] - f.y, h = current[j + 2] - f.z - 1.45
          const r = x * out[0] + y * out[1] + h * out[2]
          if (r < .987 || r > 1.249) continue
          const z = x * up[0] + y * up[1] + h * up[2]
          // Allow the sole to bear against the top as the aircraft rocks.
          assert.ok(z >= -.99 || z <= -1.046, 'boot crossed through the tread')
          if (Math.abs(z + .988) < .002) contact = true
        }
        previous = p.mode === 'walking' ? undefined : current
        if (contact && p.mode !== 'walking') planted[p.mode]++
      }
      tick(f, i < 194 ? 0 : i < 226 ? -1 : i < 265 ? 0 : 1)
    }
    assert.equal(p.mode, 'seated')
    assert.ok(planted.exiting >= 8 && planted.entering >= 8)
  }
})

test('a gentle stick lean keeps the brake on and a release carries the tangent into free fall', () => {
  for (const side of [-1, 1]) {
    const { f, p, line, arc } = brakedLine(side, 84)
    const altitude = p.z
    const angle = -line.yaw - Math.PI / 2
    const pad = { axes: [0, -.54, 0, 0], buttons: [] }
    for (let k = 0; k < 53; k++) {
      step(f, { ...neutral(), walk: onFoot(new Set(k >= 18 ? ['KeyQ'] : []), angle, pad, 'rappel') })
      assert.ok(Math.abs(p.z - arc.rise - altitude) < .001)
    }
    assert.ok(arc.away < -.6 && arc.speed < -1)
    const speed = arc.speed, c = Math.cos(line.yaw), s = Math.sin(line.yaw)
    step(f, { ...neutral(), walk: onFoot(new Set(['KeyQ']), angle, undefined, 'rappel') })
    assert.equal(p.travel.mode, 'air')
    assert.ok(Math.abs((p.vx - f.vx) * c + (p.vy - f.vy) * s + speed) < .02)
    for (let k = 0; k < 30; k++) {
      const body = basis(f.yaw, f.pitch, f.roll)
      const out = body(0, 1, 0), up = body(0, 0, 1)
      const path = line.tail.p.slice(0, line.tail.n + 1).map(([x, y, z]) => {
        const dot = axis => (x-f.x)*axis[0] + (y-f.y)*axis[1] + (z-f.z-1.45)*axis[2]
        return [0, dot(out), dot(up)]
      })
      checkSkid(path, side)
      tick(f)
    }
  }
})

test('braking a rappel swings the boots through while the guide grip and altitude stay fixed', () => {
  for (const side of [-1, 1]) {
    const f = hover(),
      p = f.pilot
    p.side = side
    tick(f, 0, true)
    for (let i = 0; i < 185; i++) tick(f)
    for (let i = 0; i < 61; i++) tick(f, -1)
    for (let i = 0; i < 18; i++) tick(f)
    const stop = p.z,
      guide = hanging(p).hand(-side),
      boots = []
    for (let i = 0; i < 50; i++) {
      tick(f)
      const pose = hanging(p)
      assert.equal(p.z, stop)
      assert.deepEqual(pose.hand(-side), guide)
      boots.push(pose.foot(-side).x)
    }
    assert.ok(Math.max(...boots) - Math.min(...boots) > 0.065)
  }
})

test('the first boot takes the landing under the guide hand and Y can catch a half-released grip', () => {
  for (const side of [-1, 1]) {
    const f = hover(),
      p = f.pilot
    p.side = side
    tick(f, 0, true)
    for (let i = 0; i < 180; i++) tick(f)
    let planted = false
    for (let i = 0; i < 200 && p.travel.mode === 'rappel'; i++) {
      tick(f, -1)
      if (p.travel.mode !== 'rappel') break
      const pose = hanging(p),
        height = p.z - p.rappel.floor
      if (height + pose.foot(1).clearance < 0.001) {
        planted ||= height + pose.foot(-1).clearance > 0.025
        assert.equal(pose.gripWeight(-side), 1)
      }
    }
    assert.ok(planted)
    assert.equal(p.travel.mode, 'ground')
    assert.equal(outdoorPose(p).gripWeight(-side), 1)
    for (let i = 0; i < 5; i++) tick(f)
    const releasing = outdoorPose(p)
    const grip = releasing.gripWeight(-side)
    assert.ok(grip > 0.1 && grip < 0.97)
    tick(f, 1, true)
    for (let i = 0; i < 10 && p.mode === 'approaching'; i++) tick(f, 1)
    assert.equal(p.travel.mode, 'rappel')
    assert.ok(Math.abs(grip - hanging(p).gripWeight(-side)) < 0.05)
    for (let i = 0; i < 22; i++) tick(f, 1)
    assert.equal(hanging(p).gripWeight(-side), 1)
    assert.ok(p.z > p.rappel.floor)
  }
})

test('auto-hover rejects unsettled flight without braking, levelling or queuing a capture', () => {
  const toggle = { ...neutral(), toggleHover: true }
  for (const change of [
    { vx: 0.8, vy: -0.8 }, { vz: -0.7 }, { vz: 0.7 }, { yawRate: -0.25 },
    { pitch: 0.22 }, { roll: -0.23 }, { discRoll: 0.3 }, { pitchRate: 0.4 }, { rollRate: -0.4 },
  ]) {
    const make = () => Object.assign(initialFlight(), {
      z: 34, grounded: false, lever: hoverLever(0), cushion: 0, steadyTime: 1, ...change,
    })
    const f = make(), manual = make()
    assert.ok(hoverBlocker(f))
    step(f, { ...toggle, forward: 0.5 })
    step(manual, { ...neutral(), forward: 0.5 })
    assert.ok(!f.autoHover && f.hoverHintUntil > f.time)
    for (const key of ['vx', 'vy', 'vz', 'yawRate', 'pitch', 'roll', 'discPitch', 'discRoll'])
      assert.equal(f[key], manual[key])
  }
  const f = Object.assign(initialFlight(), { z: 34, grounded: false, lever: hoverLever(0), cushion: 0 })
  for (let i = 0; i < 16; i++) step(f, neutral())
  step(f, toggle)
  assert.ok(!f.autoHover && hoverBlocker(f))
  for (let i = 0; i < 12; i++) step(f, neutral())
  assert.ok(!f.autoHover && !hoverBlocker(f))
  // Start another climb while still inside the vertical speed limit.
  for (let i = 0; i < 3; i++) step(f, { ...neutral(), collectiveTarget: 1 })
  assert.ok(Math.abs(f.vz) < 0.6 && hoverBlocker(f))
})

test('auto-hover trims a controlled drift, holds through wind and hands back the loaded collective', () => {
  const f = initialFlight()
  const toggle = { ...neutral(), toggleHover: true }
  step(f, toggle)
  assert.equal(f.autoHover, false)
  Object.assign(f, { grounded: false, z: 34, cushion: 0, lever: hoverLever(3), vz: 0.24 })
  for (let i = 0; i < 30; i++) step(f, neutral(), 4, 3)
  assert.equal(hoverBlocker(f), '')
  const drift = f.vx
  step(f, toggle, 4, 3)
  assert.ok(f.autoHover && f.vx > 0 && f.vx < drift && f.vz > 0)
  const held = { ...neutral(), forward: 1, pedal: 1, collectiveTarget: 0 }
  for (let i = 0; i < 120; i++) step(f, held, 4, 3)
  const { z, yaw, phase, hoverAnchor } = f
  const { x, y } = hoverAnchor
  for (const wind of [4, 0]) {
    let left = 0, right = 0, bank = 0
    for (let i = 0; i < 1800; i++) {
      step(f, held, wind, 3)
      assert.ok(Math.hypot(f.x - x, f.y - y) < 0.35)
      left = Math.min(left, f.x - x)
      right = Math.max(right, f.x - x)
      bank = Math.max(bank, Math.abs(f.roll))
    }
    assert.ok(left < -0.1 && right > 0.1 && bank > 0.016)
    assert.deepEqual([f.z, f.yaw, f.hoverAnchor], [z, yaw, hoverAnchor])
  }
  assert.equal(f.lever, hoverLever(3))
  assert.ok(f.phase > phase)
  step(f, { ...held, toggleHover: true }, 0, 3)
  assert.ok(!f.autoHover && f.lever === hoverLever(3))
  assert.equal(f.hoverAnchor, null)
})

test('a release from high on the 50 m line carries the pilot into free fall', () => {
  for (const region of [undefined, airfield]) {
    const f = hover(region)
    f.z += 63
    const top = f.z, p = f.pilot
    tick(f, 0, true)
    for (let i = 0; i < 880; i++) tick(f, -1)
    assert.equal(p.travel.mode, 'rappel')
    assert.equal(p.z, top - 50)
    assert.equal(p.travel.vz, 0)
    for (let i = 0; i < 70; i++) tick(f, 1)
    assert.ok(p.z > top - 46)
    for (let i = 0; i < 36; i++) step(f, { ...neutral(), toggleHover: true, walk: { x: 0, y: 0, drop: true } })
    assert.ok(p.travel.freeFall && f.autoHover)
    for (let i = 0; i < 90; i++) step(f, { ...neutral(), walk: { x: 0.4, y: 0 } })
    assert.ok(p.travel.vz < -9 && !f.fall)
    for (let i = 0; i < 180 && !f.fall; i++) tick(f)
    assert.ok(f.fall && !f.crash && f.z === top)
    assert.equal(p.travel.mode, 'ground')
  }
})

test('a release or jump off the line uses the actual drop from the peak, with a 10 m limit', () => {
  for (const jump of [false, true]) for (const height of [5.1, 9.9, 10, 10.1, 31, 111]) {
    const f = hover(), p = f.pilot
    f.z = height + 50
    tick(f, 0, true)
    for (let i = 0; i < 880; i++) tick(f, -1)
    assert.equal(p.travel.mode, 'rappel')
    assert.ok(Math.abs(p.z - p.rappel.floor - height) < .001)
    const release = { ...neutral(), walk: { x: 0, y: 0, jump, drop: !jump } }
    for (let i = 0; i < 24; i++) step(f, release)
    tick(f)
    assert.equal(p.travel.mode, 'rappel')
    for (let i = 0; i < 35; i++) step(f, release)
    assert.equal(p.travel.mode, 'rappel')
    step(f, release)
    assert.equal(p.travel.mode, 'air')
    if (jump) assert.ok(p.travel.vz > 0 && p.speed > 2)
    let peak = p.z
    for (let i = 0; i < 600 && p.travel.mode === 'air'; i++) {
      assert.ok(!f.fall)
      peak = Math.max(peak, p.z)
      tick(f)
    }
    assert.equal(p.travel.mode, 'ground')
    assert.equal(!!f.fall, peak - p.z > 10)
    if (height === 10) assert.equal(!!f.fall, jump)
  }
})

test('airborne exit needs a captured hover, with a fresh press after settling', () => {
  for (const vx of [0, .5, 6, 34]) {
    const f = Object.assign(initialFlight(), { grounded: false, z: 45, vx, lever: hoverLever(0) })
    tick(f, 0, true)
    assert.equal(f.pilot.mode, 'seated')
    assert.match(f.pilot.feedback, /auto-hover/)
    assert.ok(!f.pilot.rappel)
  }
  const f = Object.assign(initialFlight(), { autoHover: true, grounded: false, z: 45, vx: .6 })
  tick(f, 0, true)
  assert.equal(f.pilot.mode, 'seated')
  for (let i = 0; i < 180; i++) tick(f)
  assert.equal(f.pilot.mode, 'seated')
  tick(f, 0, true)
  assert.equal(f.pilot.mode, 'exiting')
  for (let i = 0; i < 250; i++) step(f, { ...neutral(), walk: { x: 0, y: 0, drop: true } })
  assert.equal(f.pilot.travel.mode, 'rappel')
})

test('after losing auto-hover the falling pilot inherits the moving aircraft’s momentum', () => {
  const f = initialFlight(), p = f.pilot
  Object.assign(f, { autoHover: true, hoverAnchor: { x: f.x, y: f.y }, grounded: false, z: 45, lever: hoverLever(0) })
  tick(f, 0, true)
  Object.assign(f, { autoHover: false, hoverAnchor: null, vx: 6 })
  for (let i = 0; i < 210; i++) tick(f, -1)
  assert.ok(!f.autoHover && f.z < 42 && f.x > 8 && p.z < f.z)
  assert.ok(Math.abs(p.x - f.x) < 2 && p.rappel.top === f.z)
  for (let i = 0; i < 36; i++) step(f, { ...neutral(), walk: { x: 0, y: 0, drop: true } })
  assert.ok(p.travel.freeFall && p.vx > 0 && !p.rappel)
  for (let i = 0; i < 300 && !f.fall; i++) tick(f)
  assert.ok(f.fall)
  assert.equal(p.travel.mode, 'ground')
})
