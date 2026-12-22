import assert from 'node:assert/strict'
import test from 'node:test'
import { brink, channel, crags, east, landing, mouth, riverLevel, sink, tracks, trail } from '../src/games/chopperValley/canyon.ts'
import { pitches } from '../src/games/chopperValley/cliffRoutes.ts'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { deck, footbridge } from '../src/games/chopperValley/footbridge.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { soleSound } from '../src/games/chopperValley/pilotAudio.ts'
import { crown, descent, summit } from '../src/games/chopperValley/summit.ts'
import { recoverFooting, support } from '../src/games/chopperValley/traversal.ts'
import { ground, pads, streamBed, terrainHeight } from '../src/games/chopperValley/valley.ts'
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
  assert.equal(free(f, f.pilot.x, f.pilot.y, f.pilot.z), false)
  hike(f, [...trail].reverse().concat([[612, 68]]))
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
