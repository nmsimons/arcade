import test from 'node:test'
import assert from 'node:assert/strict'
import { practiceSession } from '../src/games/chopperValley/autosave.ts'
import { cord, feed } from '../src/games/chopperValley/cord.ts'
import { initialFlight, dt, neutral, step } from '../src/games/chopperValley/flight.ts'
import { aircraftContact, beforeGridMove, beforeSlingMove, slingContact } from '../src/games/chopperValley/powerContacts.ts'
import { spans, standby, supports, switchyards } from '../src/games/chopperValley/powerGrid.ts'
import { eyeHeight, hookHeight, tetherLength, stepCargo } from '../src/games/chopperValley/tether.ts'
import { alongPath, dam, deckHeight, ground, obstruction, pads, trees } from '../src/games/chopperValley/valley.ts'
import { airport } from '../src/games/chopperValley/airport.ts'
import { stepDay } from '../src/games/chopperValley/workingDay.ts'

// A straight span across open grass beside the freight road. Drive the
// scenarios from the actual surveyed catenary, not a test-only collider.
const freight = spans.find(s => s.start.y > 550 && s.end.y < 550 && !s.high)
const [x, y, z] = freight.wires[0][4]
function fly(px, pz, extra = {}) {
  return Object.assign(initialFlight(), { x: px, y, z: pz, yaw: 0, grounded: false, lever: .54, ...extra })
}
function hit(f) {
  const before = beforeGridMove(f)
  return before && aircraftContact(f, before)
}

test('Blackwood has two connected three-phase circuits, with no overhead run across the dam or landing circles', () => {
  const main = spans.filter(s => s.high), feeder = spans.filter(s => !s.high)
  assert.equal(main[0].start.kind, 'gantry')
  assert.equal(main.at(-1).end.kind, 'gantry')
  assert.ok(main.some(s => s.start.kind === 'tower'))
  assert.ok(feeder.at(-1).end.x > 400)
  assert.ok(Math.hypot(feeder[0].start.x - switchyards[1].x, feeder[0].start.y - switchyards[1].y) <= 12)
  for (const circuit of [main, feeder]) for (const [i, { start, end, wires, balls, high }] of circuit.entries()) {
    if (i) assert.equal(start, circuit[i - 1].end)
    assert.equal(wires.length, 3)
    for (const p of balls) assert.ok(wires[1].includes(p))
    for (const [j, wire] of wires.entries()) {
      const a = start.taps[j], b = end.taps[j]
      assert.deepEqual(wire[0], a)
      assert.ok(wire.at(-1).every((v, k) => Math.abs(v - b[k]) < 1e-8))
      assert.ok(wire[(wire.length - 1) / 2][2] < (a[2] + b[2]) / 2)
      for (const [k, p] of wire.entries()) {
        const q = wire[k + 1] ?? p
        for (let t = 0; t < 1; t += .125) {
          const [u, v, h] = p.map((n, axis) => n + (q[axis] - n) * t)
          const elevation = ground(u, v)
          assert.ok(u > dam.x + 75 && h - elevation > 8)
          if (high) {
            assert.ok(elevation < 6, 'the transmission line stays on the valley floor')
            assert.ok(u < -530 || v > 450, 'west of the first spur')
            assert.ok(u < -340 || v > 580, 'around the south foot of the second spur')
          }
          for (const pad of pads) assert.ok(Math.hypot(pad.x - u, pad.y - v) > 12, pad.name)
        }
      }
    }
  }
  for (const p of supports) {
    if (p.kind === 'tower') assert.ok(p.z < 1, 'no summit foundations')
    assert.ok(!alongPath(p.x, p.y))
    assert.ok(!trees.some(t => Math.hypot(t.x - p.x, t.y - p.y) < 1.5))
    if (p.kind === 'pole') {
      assert.ok(obstruction(p.x, p.y, 0, null) > 10, 'vehicle')
      assert.ok(deckHeight(p.x, p.y, 0, true) > 10, 'walker')
    }
  }
})

test('the outposts, both shores of Upper Dam and both gate hoists have solid, level power sets', () => {
  assert.deepEqual(standby.map(s => s.site).sort(), [
    'Canyon camp', 'Fire lookout', 'Gate hoist', 'Gate hoist', 'Lake shore', 'Logging camp', 'South cove',
  ])
  for (const g of standby) {
    assert.equal(ground(g.x, g.y), g.z)
    for (const dx of [-1.22, g.batteryBank ? 3.4 : 1.22]) for (const dy of [-.81, .81]) {
      const a = g.x + dx * g.size, b = g.y + dy * g.size
      assert.ok(Math.abs(ground(a, b) - g.z) < .12 * g.size, g.site)
      assert.ok(!trees.some(t => Math.hypot(t.x - a, t.y - b) < 1.8), g.site)
    }
    assert.ok(obstruction(g.x, g.y, 0, null) > g.z + 1)
    assert.ok(deckHeight(g.x, g.y, 0, true) > g.z + 1)
    if (g.batteryBank) assert.ok(obstruction(g.x + 2.3 * g.size, g.y, 0, null) > g.z + 1)
  }
})

test('under and over a sagging span are open air, including the road and the other regions', () => {
  for (const h of [4, z + 4]) {
    const f = fly(x - 10, h, { vx: 31 })
    for (let i = 0; i < 60; i++) step(f, neutral())
    assert.ok(f.x > x + 13)
    assert.equal(f.impact, null)
    assert.equal(f.crash, null)
  }
  assert.equal(obstruction(x, y, 1, null), 0)
  assert.equal(deckHeight(x, y, .4, true), 0)
  const other = initialFlight(airport)
  Object.assign(other, { x, y, z: z - 3.1 })
  assert.equal(beforeGridMove(other), undefined)
})

test('an East field pilot who spots the marked span can still brake and climb out', () => {
  const f = initialFlight(undefined, pads.findIndex(p => p.name === 'East field'))
  f.lever = 0
  const east = spans.find(s => s.start.x < f.x && s.end.x > f.x)
  assert.equal(east.balls.length, 1)
  for (let i = 0; i < 450; i++) {
    const forward = i < 168 ? 0 : i < 285 ? 1 : 0
    step(f, { ...neutral(), lever: 1, forward })
  }
  assert.equal(f.impact, null)
  assert.equal(f.crash, null)
  assert.ok(f.y < east.balls[0][1] && f.z > east.balls[0][2] + 5)
})

test('rotor plane, cabin, skids, boom and tail rotor all catch a wire at the visible height', () => {
  for (const [offset, height, part] of [
    [-5.35, 3.1, 'Rotor strike'], [0, 1.5, 'Obstacle strike'], [0, .035, 'Obstacle strike'],
    [4, 1.9, 'Tail strike'], [7.1, 2.37, 'Tail strike'],
  ]) {
    const f = fly(x + offset, z - height)
    assert.equal(hit(f)?.part, part)
    step(f, neutral())
    assert.equal(f.crash?.reason, 'Power line strike')
    assert.equal(f.impact?.surface, 'metal')
    assert.ok(Math.abs(f.impact.x - x) < .1)
  }
  assert.equal(hit(fly(x - 5.6, z - 3.1)), undefined)
  assert.equal(hit(fly(x - 5, z - 1.6)), undefined)
  assert.equal(hit(fly(x - 5, z - 1.6, { discPitch: .3 }))?.part, 'Rotor strike')
  const f = fly(x, z - 3.24, { vz: 20 })
  assert.equal(hit(f), undefined)
  step(f, neutral())
  assert.ok(f.z + 3.1 > z + .12, 'blade passes all the way through in one tick')
  assert.equal(f.crash?.reason, 'Power line strike')
  for (let i = 0; i < 600 && !f.stopped; i++) step(f, neutral())
  assert.equal(f.stopped, 'Power line strike')
})

test('the interior of a rotor disc catches a narrow pole and the angled crossarms of a transmission tower', () => {
  const p = freight.start
  const f = fly(p.x - 4.7, 2, { y: p.y + .63, vx: 14 })
  assert.equal(hit(f)?.part, 'Rotor strike')
  step(f, neutral())
  assert.equal(f.crash?.reason, 'Rotor strike')
  const tower = supports.find(s => s.kind === 'tower')
  const [a, b, h] = tower.at(9, 23)
  assert.equal(hit(fly(a, h - 3.1, { y: b }))?.part, 'Rotor strike')
  const [u, v, w] = spans[1].balls[1]
  assert.ok(hit(fly(u, w - 3.1 + .41, { y: v }))?.live)
})

test('touching a pole and a live conductor together cannot deflect the rotor away from a wire strike', () => {
  const pole = supports.find(p => p.riser)
  const f = fly(pole.x + 3.5, pole.taps[0][2] - 3.1, { y: pole.y })
  const before = beforeGridMove(f)
  const shaft = before.members.filter(m => m.kind === 'pole')
  assert.equal(aircraftContact(f, { ...before, members: shaft })?.part, 'Rotor strike')
  step(f, neutral())
  assert.equal(f.crash?.reason, 'Power line strike')
})

test('climbing into a brace from underneath pushes the disc back down', () => {
  const tower = supports.find(s => s.kind === 'tower')
  // Stay inside the drooping conductor on the far side of the brace.
  const [a, b, h] = tower.at(6, 17.19, 3)
  const f = fly(a, h, { y: b, vz: 2 })
  assert.equal(hit(f), undefined)
  step(f, neutral())
  assert.equal(f.impact?.surface, 'metal')
  assert.equal(f.crash, null)
  assert.ok(f.vz < 0 && f.z <= h)
})

function sling(px, height, vx = 0, py = y) {
  const f = practiceSession('tether').flight
  const q = f.cargo
  Object.assign(f, { x: px, y: py, z: height + tetherLength + eyeHeight - hookHeight, vx })
  const top = f.z + hookHeight
  q.line = cord({ x: px, y: py, top }, top, tetherLength)
  feed(q.line, [px, py, top], tetherLength)
  Object.assign(q, { x: px, y: py, z: height, vx, grounded: false, lifted: true })
  return f
}

test('a direct aircraft strike drops the slung load during the crash without finishing the job', () => {
  const [a, b, h] = spans[3].wires[0][8]
  const f = sling(a, h - 3.1 - tetherLength - eyeHeight + hookHeight, 0, b)
  const q = f.cargo, height = q.z
  stepDay(f, neutral(), 0)
  assert.equal(f.crash?.reason, 'Power line strike')
  assert.equal(q.line, null)
  assert.ok(q.z < height && !q.grounded)
  for (let i = 0; i < 240 && !q.grounded; i++) stepDay(f, neutral(), 0)
  assert.ok(q.grounded && !q.delivered)
  assert.equal(q.x, q.from.x)
  assert.equal(f.day.earnings, 0)
})

test('a generator or bridle strike loses the load without paying the fare or crashing the aircraft', () => {
  for (const [offset, height, part] of [
    [.5, z - .94, 'Generator'], [.5, z - 1.92, 'Bridle'], [.1, z - eyeHeight - .095, 'Bridle'],
  ]) {
    const f = sling(x - offset, height)
    assert.equal(hit(f), undefined)
    stepCargo(f, dt, 0)
    assert.equal(f.cargo.line, null)
    assert.equal(f.cargo.x, f.cargo.from.x)
    assert.equal(f.cargo.y, f.cargo.from.y)
    assert.ok(f.cargo.grounded && !f.cargo.delivered)
    assert.equal(f.day.earnings, 0)
    assert.ok(f.day.notice.startsWith(part), f.day.notice)
    assert.equal(f.crash, null)
  }
  const f = sling(x, z + 2)
  stepCargo(f, dt, 0)
  assert.ok(f.cargo.line)
  assert.equal(f.impact, null)
})

test('a crossing between frames catches only the tether, and a slack loop follows its particles', () => {
  const f = sling(x - .29, z - 6, 35)
  assert.equal(hit(f), undefined)
  assert.equal(slingContact(f.cargo, beforeSlingMove(f.cargo), eyeHeight), undefined)
  stepDay(f, neutral(), 0)
  assert.ok(f.x > x + .2)
  assert.match(f.day.notice, /Tether struck a power line/)
  assert.equal(f.cargo.line, null)
  assert.equal(f.crash, null)
  assert.ok(Math.abs(f.impact.z - z) < .01)

  const q = sling(x - 2, z - 6).cargo
  assert.equal(slingContact(q, beforeSlingMove(q), eyeHeight), undefined)
  for (const p of q.line.p) p[0] += Math.max(0, 2 - Math.max(0, Math.abs(p[2] - z) - .6) * .7)
  assert.equal(slingContact(q, beforeSlingMove(q), eyeHeight)?.part, 'Tether')
})

test('a load can hit a shaft, a lattice arm or just the underside of a wooden crossarm', () => {
  const tower = supports.find(s => s.kind === 'tower')
  const [tx, ty, tz] = tower.at(3.6, 22)
  const p = freight.start
  for (const [a, b, h, reason] of [
    [tx, ty, tz, 'Generator struck a tower'],
    [p.x - 1.1, p.y, 7, 'Generator struck a pole'],
    [p.x - 1.56, p.y, 6, 'Tether struck a pole'],
  ]) {
    const f = sling(a, h, 0, b)
    assert.equal(hit(f), undefined)
    stepDay(f, neutral(), 0)
    assert.ok(f.day.notice.startsWith(reason), f.day.notice)
    assert.equal(f.impact?.surface, 'metal')
    assert.equal(f.cargo.line, null)
    assert.equal(f.cargo.x, f.cargo.from.x)
    assert.equal(f.crash, null)
    assert.equal(f.day.earnings, 0)
  }
})
