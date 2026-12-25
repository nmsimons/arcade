import assert from 'node:assert/strict'
import test from 'node:test'
import { brink, channel, crags, east, fallsTrail, landing, mouth, plungePool, riverLevel, sink, tracks, trail } from '../src/games/chopperValley/canyon.ts'
import { pitches } from '../src/games/chopperValley/cliffRoutes.ts'
import { cottageRooms } from '../src/games/chopperValley/lakeBuildings.ts'
import { clearings, pools, rail, springLevel, springWalk, timberLots } from '../src/games/chopperValley/lostTimber.ts'
import { ceilingStart, clamp, clearance, hoverLever, initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { deck, footbridge } from '../src/games/chopperValley/footbridge.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { soleSound } from '../src/games/chopperValley/pilotAudio.ts'
import { waterLevel, west } from '../src/games/chopperValley/lake.ts'
import { cut, springs } from '../src/games/chopperValley/relief.ts'
import { crown, descent, summit } from '../src/games/chopperValley/summit.ts'
import { firmGround, footing, recoverFooting, returnToFirmGround, support } from '../src/games/chopperValley/traversal.ts'
import { boundary, ground, pads, rockHeight, streamBed, terrainHeight } from '../src/games/chopperValley/valley.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { free } from '../src/games/chopperValley/vehicleContact.ts'

function outside(x, y, yaw = 0) {
  const f = initialFlight()
  Object.assign(f.pilot, { x, y, yaw, z: support(x, y), mode: 'walking', focus: 1 })
  stand(f.pilot)
  return f
}

function tick(f, walk = {}, vehicle = false) {
  step(f, { ...neutral(), walk: { x: 0, y: 0, climb: 0, across: 0, ...walk }, vehicle })
}

// Follow the marked path using only stick input. Require a continuous
// walking surface, including around the outside of each switchback.
function hike(f, route, pace = 0.69, stop = false, reach = 0.55) {
  const p = f.pilot
  for (const [x, y] of route) {
    for (let i = 0; ; i++) {
      const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy)
      if (d < reach) break
      if (i > 900) assert.fail(`Stuck at ${p.x},${p.y} towards ${x},${y}`)
      const speed = Math.min(pace, Math.max(0.17, d * 0.57)) / d
      tick(f, { x: dx * speed, y: dy * speed })
      assert.equal(p.travel.mode, 'ground', `Footing at ${p.x},${p.y}`)
    }
  }
  if (stop) for (let i = 0; i < 22; i++) tick(f)
}

function ascend(f, pitch, start, pace) {
  const p = f.pilot
  const phases = new Set()
  for (let i = 0; i < 1400; i++) {
    tick(f, { y: pitch.normal * pace, climb: 1, jump: i >= start && i < start + 47 })
    phases.add(p.travel.mode)
    if (i > 55 && p.travel.mode === 'ground' && p.z >= pitch.bottom + pitch.height - 0.02) break
  }
  for (const action of ['climb', 'hang', 'mantle'])
    assert.ok(phases.has(action), `Missing ${action} on pitch ${pitch.x},${pitch.y}`)
  assert.equal(p.travel.mode, 'ground')
  assert.ok(Math.abs(p.z - pitch.bottom - pitch.height) < 0.02)
  assert.ok((p.y - pitch.y) * pitch.normal > 0)
}

test('the camera clears the granite beside the upper turn of the falls trail', () => {
  const f = outside(1334, -40)
  const v = framing(f, 0, 900, 540, false, false, 0)
  const outcrop = rockHeight(1334, -33)
  assert.ok(v.centerZ + 7 * v.sin / v.cos > outcrop)
})

test('the falls sweep swimmers downstream and the north bank trail leads back to the upper river', () => {
  const f = outside(brink - 2, channel(brink) - 3)
  const p = f.pilot
  for (let i = 0; i < 180 && p.x < brink; i++) tick(f, { x: 1 })
  assert.equal(p.travel.mode, 'swim')
  assert.ok(p.x >= brink && p.x < brink + .1)
  // Reverse the stick as soon as the current takes hold, then keep
  // trying to kick upstream from the pool.
  for (let i = 0; i < 360; i++) {
    tick(f, { x: -1, jump: i % 45 === 0 })
    if (i >= 150) assert.ok(p.x >= plungePool && p.z < riverLevel(sink))
  }
  assert.equal(p.travel.mode, 'swim')
  const [beach, ...trail] = fallsTrail
  for (let i = 0; i < 480; i++) {
    const dx = beach[0] - p.x, dy = beach[1] - p.y
    const d = Math.hypot(dx, dy)
    if (d < .5) break
    tick(f, { x: dx / d, y: dy / d })
  }
  assert.ok(Math.hypot(beach[0] - p.x, beach[1] - p.y) < .5)
  assert.equal(p.travel.mode, 'ground')
  hike(f, trail, .75, true)
  assert.ok(p.x < brink && p.z > riverLevel(brink))
  for (let i = 0; i < 300 && p.travel.mode !== 'swim'; i++) tick(f, { y: 1 })
  assert.equal(p.travel.mode, 'swim')
  assert.equal(p.travel.waterZ, riverLevel(brink))
  assert.ok(!f.stopped)
})

test('Box Canyon has a continuous descent through the rapids and a deep, enclosed river sink', () => {
  assert.ok(brink > mouth + 600 && east > sink + 100)
  assert.equal(riverLevel(mouth), -1)
  assert.equal(riverLevel(810), -7)
  for (let x = mouth; x < sink; x++) {
    assert.ok(riverLevel(x + 1) <= riverLevel(x))
    if (x < brink) assert.ok(terrainHeight(x, channel(x)) < riverLevel(x))
  }
  for (const x of [732, 790]) assert.ok(streamBed(x, channel(x)) > riverLevel(x) - 0.6)
  assert.ok(riverLevel(brink) - riverLevel(sink) > 20)
  assert.ok(terrainHeight(sink, channel(sink)) > 20)
  for (const side of [-1, 1]) assert.ok(ground(sink + 25, channel(sink) + 50 * side) > 90)
})

test('the suspension bridge carries boots on timber and leaves the channel open beneath', () => {
  const { x, y, half, h, w } = footbridge
  const f = initialFlight()
  for (let n = -half; n <= half; n += 0.125) {
    const z = deck(y + n)
    assert.equal(ground(x, y + n, z), z)
    assert.equal(soleSound(f, { x, y: y + n, z }), 'boards')
    assert.ok(ground(x + w, y + n, z) > z + 0.9)
    if (Math.abs(n) < 6) assert.equal(ground(x, y + n, -8), riverLevel(x))
  }
  assert.equal(deck(y - half), h)
  assert.equal(deck(y + half), h)
  assert.ok(deck(y) < h - 1.5)
  assert.ok(deck(y) > riverLevel(x) + 8)
  assert.equal(soleSound(f, { x, y: y + half + 3, z: h }), 'gravel')
})

test('the camp path leads to the brink and back on foot without a road into the basin', () => {
  const f = outside(612, 68)
  hike(f, trail, 0.69, true)
  assert.ok(f.pilot.x > brink - 3)
  // Open ground beyond the former x cutoff is legal.
  assert.equal(free(f, f.pilot.x, f.pilot.y, f.pilot.z), true)
  hike(f, [...trail].reverse().concat([[612, 68]]))
})

test('the SUV passes the old cutoff, stops at the visible rockfall and can back out', () => {
  assert.ok(ground(748, -5) > terrainHeight(748, -5) + .6)
  assert.ok(ground(748, -3) > terrainHeight(748, -3) + .6)
  for (const speed of [0, 4, 15]) {
    const f = initialFlight()
    const start = { x: 740, y: -4, z: ground(740, -4) + .025 }
    Object.assign(f.truck, start, { c: 1, s: 0, ready: true, blend: 1, speed })
    Object.assign(f.pilot, start, { mode: 'driving', focus: 1, yaw: 0 })
    for (let i = 0; i < 240; i++) tick(f, { throttle: 1 })
    assert.ok(f.truck.x > boundary && f.truck.x < 748)
    assert.ok(Math.abs(f.truck.speed) < .1)
    for (let i = 0; i < 180; i++) tick(f, { throttle: i < 20 ? 0 : -1 })
    assert.ok(f.truck.x < start.x)
  }
})

// Flood the actual survey, allowing diagonal travel and ignoring rotor width.
function canFly(start, height, reached, blocked) {
  const seen = new Set()
  const queue = [start]
  for (const [x, y] of queue) {
    if (blocked(x, y)) continue
    if (reached(x, y)) return true
    for (const u of [x - 4, x, x + 4]) for (const v of [y - 4, y, y + 4]) {
      const k = u * 1000 + v
      if (seen.has(k)) continue
      seen.add(k)
      if (terrainHeight(u, v) <= height) queue.push([u, v])
    }
  }
  return false
}

test('visible mountains close the southern map edge beyond the first Riverside crest', () => {
  const edge = (x, y) => y >= boundary
  const outsideApproach = (x, y) => x < 520 || x > 1016 || y < 520
  assert.equal(canFly([792, 552], ceilingStart + 30, edge, outsideApproach), false)
  // These headings used to reach the limit in open air. Check the slope
  // immediately ahead of the rotor, across its width, when travel stops.
  for (const x of [744, 792, 824]) {
    const f = Object.assign(initialFlight(), {
      x, y: 555, z: ceilingStart + 4, grounded: false, lever: 1, yaw: Math.PI / 2, vy: 26, discPitch: .48, pitch: .48,
    })
    for (let i = 0; i < 700; i++) step(f, { ...neutral(), forward: 1, collectiveTarget: 1 })
    assert.ok(f.y > 600 && f.y < boundary - 30 && Math.abs(f.vy) < .1)
    assert.ok(Math.max(...[-5, 0, 5].map(d => terrainHeight(f.x + d, f.y + 10))) > f.z)
  }
})

test('both high saddles are necessary even with extra lift and no rotor clearance', () => {
  function escape(height, exclude) {
    const out = (x, y) => x <= 856 || y <= 136 || x >= east || y >= boundary
    const closed = (x, y) => exclude && Math.hypot(x - exclude[0], y - exclude[1]) < 54
    return canFly([clearings[0].x, clearings[0].y], height, out, closed)
  }
  assert.equal(escape(ceilingStart - 20), false)
  assert.equal(escape(ceilingStart), true)
  for (const saddle of [[1154, 386], [1210, 526]])
    assert.equal(escape(ceilingStart + 30, saddle), false)
})

test('a full cabin can fly both ways through the divide at full collective with room for the rotor', () => {
  const route = [[668, 369], [843, 464], [964, 373], [1084, 376], [1146, 380], [1175, 413],
    [1194, 493], [1212, 532], [1266, 554], [1376, 592]]
  for (const path of [route, [...route].reverse()]) {
    const [[x, y], [a, b]] = path
    const yaw = Math.atan2(b - y, a - x)
    const f = Object.assign(initialFlight(), { x, y, yaw, grounded: false, z: ceilingStart, lever: 1 })
    const wind = a > x ? -4 : 4
    // Aim at the next bend every 0.3 seconds, using pedals and lateral
    // cyclic to counter drift. Never set position or altitude in flight.
    for (const [u, v] of path.slice(1)) {
      while (Math.hypot(u - f.x, v - f.y) > 17) {
        const error = Math.atan2(v - f.y, u - f.x) - f.yaw
        const drift = f.vy * Math.cos(f.yaw) - f.vx * Math.sin(f.yaw)
        const pedal = clamp(1.6 * Math.sin(error), -1, 1)
        const right = clamp(pedal - .1 * drift, -.8, .8)
        const input = { ...neutral(), forward: .55, right, pedal, collectiveTarget: 1 }
        for (let i = 0; i < 18; i++) {
          step(f, input, wind, 3)
          assert.ok(!f.crash && !f.impact && !f.stopped && !f.grounded && clearance(f) > 10)
        }
        assert.ok(f.time < 105, 'make progress over the first crest and through both turns')
      }
    }
  }
})

function landInClearing(x, y) {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const f = Object.assign(initialFlight(), {
      x, y, yaw, grounded: false, z: ground(x, y) + .5, vz: -.95, lever: hoverLever(0) - .12,
    })
    for (let i = 0; i < 90 && !f.grounded; i++) step(f, neutral())
    assert.ok(f.grounded && !f.crash && !f.impact)
    assert.equal(f.z, ground(x, y))
  }
}

test('the spring meadow curves up at the corners and leaves room to land off centre', () => {
  const { x, y } = clearings[1]
  for (const side of [-1, 1]) assert.ok(terrainHeight(x + side * 16, y + 9) > ground(x, y) + 10)
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6
    landInClearing(x + 5 * Math.cos(angle), y + 5 * Math.sin(angle))
  }
})

test('Lost Timber has two landable clearings connected by the station, trestle and spring walk', () => {
  for (const { x, y } of clearings) landInClearing(x, y)
  const f = outside(clearings[0].x, clearings[0].y)
  const route = [[1376, 592], [1379, 606], [1376, 616], [1375, 618.5], [1372, 618.5], [1369, 618],
    [1357, 618], [1354, 616], [1304, 616], ...springWalk, [1260, 690], [1256, 704]]
  hike(f, route, 1, true, .3)
  hike(f, route.reverse(), 1, true, .3)
  assert.equal(ground(1304, rail.y), rail.z)
  assert.equal(ground(1304, rail.y, 50), terrainHeight(1304, rail.y))
})

test('each Lost Timber clearing has a walking route through both doors of its building', () => {
  const approaches = [
    [[1379, 606], [1376, 616], [1378, 619.45]],
    [[1260, 693], [1260, 688], [1249.25, 688]],
  ]
  for (const [i, lot] of timberLots.entries()) {
    const f = outside(clearings[i].x, clearings[i].y)
    f.rooms = cottageRooms()
    const route = approaches[i]
    hike(f, [...route, [lot.x, lot.y]], 1, true, .24)
    assert.equal(f.rooms.cut?.lot, lot)
    assert.equal(f.pilot.z, lot.z + .075)
    const [x, y] = route.at(-1)
    hike(f, [[2 * lot.x - x, 2 * lot.y - y]], .72, true, .18)
    assert.equal(f.rooms.name, '')
  }
})

test('the boardwalk leads into swimmable springs and a shallower wading pool above the canyon river', () => {
  for (const pool of pools) {
    const { x, y, depth } = pool
    const f = outside(1260, y), p = f.pilot
    assert.ok(Math.abs(streamBed(x, y) + depth - springLevel) < .001)
    assert.equal(ground(x, y), springLevel)
    assert.equal(ground(x, channel(x)), riverLevel(x))
    for (const target of [x, 1260]) {
      for (let i = 0; Math.abs(target - p.x) > .15; i++) {
        assert.ok(i < 400, 'walk back out of the water')
        tick(f, { x: .66 * Math.sign(target - p.x) })
      }
      if (target === x) {
        assert.equal(p.travel.mode, depth > 1 ? 'swim' : 'ground')
        assert.equal(p.travel.waterZ, springLevel)
        assert.ok(p.travel.ripples.length)
      }
    }
    assert.equal(p.travel.mode, 'ground')
    assert.ok(p.z > springLevel)
  }
})

test('the southeast ridges isolate Lost Timber even with generous off-road traction', () => {
  // Allow any approach from the west, ignore obstacles and water, and
  // give the SUV a .60 slope in any direction (dry combined limit .41).
  const seen = new Set()
  const queue = []
  function visit(x, y) {
    if (x < 610 || x > east || Math.abs(y) > boundary) return
    const key = x * 2000 + y
    if (seen.has(key)) return
    seen.add(key)
    const dx = terrainHeight(x + 1, y) - terrainHeight(x - 1, y)
    const dy = terrainHeight(x, y + 1) - terrainHeight(x, y - 1)
    if (x === 610 || Math.hypot(dx, dy) <= 1.2) queue.push([x, y])
  }
  for (let y = -boundary; y <= boundary; y += 2) visit(610, y)
  for (const [x, y] of queue) {
    assert.ok(x < 1180 || y < 500)
    for (const u of [-2, 0, 2]) for (const v of [-2, 0, 2]) visit(x + u, y + v)
  }
})

test('the hollow beside the narrows has a walkable way back to the trail', () => {
  const f = outside(757.29, -6.5, Math.PI / 2)
  const trailZ = f.pilot.z
  hike(f, [[757.29, -3.05], [758, 0]], .58, true, .27)
  assert.ok(f.pilot.z < trailZ - 3)
  hike(f, [[758, -6.7]], .65, true)
  assert.ok(Math.abs(f.pilot.z - trailZ) < .35)
})

test('a pilot saved on the old shoulder resumes at the same spot with solid footing', () => {
  const f = outside(757.29, -3.05)
  const z = f.pilot.z
  f.pilot.z = 12.60
  stand(f.pilot)
  recoverFooting(f, true)
  assert.deepEqual([f.pilot.x, f.pilot.y, f.pilot.z], [757.29, -3.05, z])
  hike(f, [[757.29, -6.5]], .6, true)
})

test('Lost Timber allows a normal step back up the shallow side of a crease', () => {
  const f = outside(1376, 688)
  assert.equal(firmGround(f), undefined)
  for (let i = 0; i < 120; i++) tick(f, { y: -.5 })
  assert.ok(f.pilot.y < 682)
  assert.equal(f.pilot.travel.mode, 'ground')
})

test('recover a trapped pilot near the Old Workings, but never skip a walkable slope', () => {
  const f = outside(1312, 42)
  const p = f.pilot
  assert.ok(returnToFirmGround(f))
  assert.equal(p.z, support(p.x, p.y))
  assert.ok(Math.hypot(p.x - 1312, p.y - 42) < 10)
  assert.equal(returnToFirmGround(f), false)
  const y = p.y
  for (let i = 0; i < 90; i++) tick(f, { y: -.5 })
  assert.ok(p.y < y - 1)
  for (const [x, y] of [[750, -5], [802, -22], [903, -92], [1376, 632]]) {
    assert.equal(firmGround(outside(x, y)), undefined)
  }
})

test('unmarked cliffs stop uphill running and repeated jumps but leave a downhill escape', () => {
  for (const [x, y, dx, dy] of [
    [750, -5, 0, 1], [802, -22, 0, 1], [903, -92, 0, 1],
    [-131, -108, -1, 0], [375, -301, .91, .25],
  ]) {
    for (const jumping of [false, true]) {
      const f = outside(x, y, Math.atan2(dy, dx)), p = f.pilot
      const start = p.z
      for (let i = 0; i < 240; i++) {
        tick(f, { x: dx, y: dy, jump: jumping && i % 60 < 19 })
        if (p.travel.mode === 'ground') assert.ok(p.z < start + 1, `scaled the wall at ${x},${y}`)
      }
      for (let i = 0; i < 65; i++) tick(f)
      assert.equal(p.travel.mode, 'ground')
      assert.ok(p.z < start + 1)
      const edge = p.x * dx + p.y * dy
      for (let i = 0; i < 95; i++) tick(f, { x: -dx, y: -dy })
      assert.ok(p.x * dx + p.y * dy < edge - .6, `couldn't retreat at ${x},${y}`)
    }
  }
})

test('the marked switchbacks remain climbable on foot all the way to the summit', () => {
  const f = outside(990, -58)
  hike(f, descent.slice(0, -1).reverse(), .69, true)
  assert.ok(Math.abs(f.pilot.z - crown) < .5)
})

test('leave the helicopter, cross the river, climb the main wall and walk back down', () => {
  const f = initialFlight(undefined, pads.indexOf(landing), true)
  assert.equal(f.x, landing.x)
  assert.equal(f.z, landing.z)
  for (let i = 0; i < 194; i++) tick(f, {}, i === 0)
  assert.equal(f.pilot.mode, 'walking')
  const south = [footbridge.x, footbridge.y + footbridge.half]
  const north = [footbridge.x, footbridge.y - footbridge.half]
  hike(f, [[1054, 52], ...trail.slice(22, 26).reverse(), ...tracks[3], south, north, ...tracks[4].slice(1, -1)])
  const face = pitches.filter((p) => crags[p.group] === summit)
  assert.ok(face.length >= 7 && crown - summit.z > 120)
  for (const [i, pitch] of face.entries()) {
    hike(f, [[pitch.x, pitch.y + (i ? 2.3 : 2.8)]], 0.33, true, 0.11)
    ascend(f, pitch, 6, 0.57)
  }
  hike(f, [descent[0]], 0.44, true)
  assert.ok(Math.abs(f.pilot.z - crown) < 0.5)
  hike(f, descent.slice(1, -1))
  hike(f, [...tracks[4].slice(0, -1).reverse(), south, [994, 0]])
  assert.ok(f.pilot.y > south[1])
  assert.equal(f.pilot.travel.mode, 'ground')
})

test('the shorter granite climbs are reachable from their own ledges and top out on rock', () => {
  for (const pitch of pitches) {
    if (crags[pitch.group] === summit) continue
    const f = outside(pitch.x, pitch.y - 3 * pitch.normal, pitch.normal * Math.PI / 2)
    ascend(f, pitch, 12, 0.69)
  }
})

test('steep local minima across Blackwood have a walking exit or reachable recovery ground', () => {
  const f = initialFlight(), p = f.pilot, h = f.terrain
  const rays = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)])
  const map = { left: west + 8, right: east - 8, top: 8 - boundary, bottom: boundary - 8, step: 8 }
  let checked = 0
  for (const { left, right, top, bottom, step } of [map, cut, springs]) {
    for (let y = top; y <= bottom; y += step) for (let x = left; x <= right; x += step) {
      const z = h(x, y)
      if (z <= waterLevel(x, y) || z < 1 || rays.some(([a, b]) => h(x + .1 * a, y + .1 * b) < z - .00001)) continue
      if (!rays.some(([a, b]) => h(x + a, y + b) > z + Math.tan(55 * Math.PI / 180))) continue
      Object.assign(p, { mode: 'walking', x, y, z })
      if (footing(f, x, y, z) === undefined) continue
      checked++
      const recovery = firmGround(f)
      if (recovery) {
        assert.ok(returnToFirmGround(f))
        assert.equal(firmGround(f), undefined, 'another trap after recovery from ' + [x, y])
      }
      const escape = rays.some(([a, b]) => {
        let height = p.z
        for (let i = 1; i <= 12; i++) {
          height = footing(f, p.x + i * a / 8, p.y + i * b / 8, height)
          if (height === undefined) return false
        }
        return true
      })
      assert.ok(escape, 'trapped at ' + [x, y])
    }
  }
  assert.ok(checked > 1000)
})
