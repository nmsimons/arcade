import { mainStreet, riverside, ridge as roofRidge } from '../src/games/chopperValley/district.ts'
import { streetLevel } from '../src/games/chopperValley/townPaving.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { jog } from './helpers/chopper-valley-pilot.mjs'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { onFoot } from '../src/games/chopperValley/input.ts'
import { footCamera, orbitPilot } from '../src/games/chopperValley/view.ts'
import { jogSpeed } from '../src/games/chopperValley/pilot.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { plant } from '../src/games/chopperValley/gait.ts'
import { support } from '../src/games/chopperValley/traversal.ts'
import { outdoorPose } from '../src/games/chopperValley/traversalPose.ts'
import { cargo, lines } from '../src/games/chopperValley/access.ts'
import { deckHeight, fixtures, obstruction } from '../src/games/chopperValley/valley.ts'

const [tallCase, lowCase] = cargo
const caseFace = tallCase.x + tallCase.w

function outside(x = 2, y = 4, yaw = 0) {
  const f = initialFlight(),
    p = f.pilot
  Object.assign(p, { x, y, z: support(x, y), mode: 'walking', focus: 1, yaw })
  stand(p)
  const tick = (walk = {}, interact = false) =>
    step(f, { ...neutral(), walk: jog(walk), interact })
  function advance(n, walk) {
    for (let i = 0; i < n; i++) tick(walk)
  }
  return { f, p, t: p.travel, tick, advance }
}

test('a running jump off the mill roof lands on the logs and leaves the pilot free to walk off', () => {
  const { f, p, t, advance } = outside(-18, -76, -Math.PI / 2)
  for (let i = 0; i < 130; i++) {
    step(f, { ...neutral(), walk: { x: 0, y: i < 90 ? -1 : 0, jump: i >= 24 && i < 44 } })
    if (p.y < -89.7) assert.ok(p.z > 2.43, 'no frame below the top row')
  }
  assert.equal(t.mode, 'ground')
  assert.ok(Math.abs(p.y + 92) < 2 && Math.abs(p.z - 2.438) < 0.001)
  assert.ok(p.feet.every(foot => Math.abs(foot.z - p.z) < 0.01))
  advance(115, { x: 1 })
  assert.ok(p.x > -12)
  assert.equal(t.mode, 'ground')
  assert.equal(p.z, 0)
})

test('the mill and logging camp piles support a single jump and a walk off either side or end', () => {
  const piles = fixtures.filter(b => b.use === 'timber')
  assert.equal(piles.length, 4)
  for (const b of piles) {
    assert.equal(obstruction(b.x, b.y), b.h, 'retain the aircraft clearance')
    for (const [offset, height] of [[0, 2.438], [2.5, 1.852], [2.8, 1.266], [3.1, 0.68], [3.4, 0]]) {
      assert.ok(Math.abs(support(b.x, b.y + offset) - height) < 0.001)
      assert.equal(deckHeight(b.x, b.y + offset, 0, true), support(b.x, b.y + offset))
    }
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const { p, t, tick, advance } = outside(b.x + 7 * x, b.y + 7 * y, Math.atan2(-y, -x))
      const toward = { x: -x, y: -y }
      const approach = x ? 16 : 32
      advance(approach, toward)
      tick({ ...toward, jump: true })
      assert.equal(t.mode, 'vault')
      const { grip } = t
      assert.equal(support(grip.x - 0.01 * x, grip.y - 0.01 * y), grip.z, 'palms meet the upper row')
      advance(79 - approach, toward)
      advance(40)
      assert.equal(t.mode, 'ground')
      assert.ok(Math.hypot(p.x - b.x, p.y - b.y) < 1 && p.z > 2.4)
      advance(150, { x: x * 0.6, y: y * 0.6 })
      assert.equal(t.mode, 'ground')
      assert.equal(p.z, 0)
      assert.ok((p.x - b.x) * x + (p.y - b.y) * y > 5)
    }
  }
})

test('logs block a ground stride and only the vertical end has space to hang', () => {
  const side = outside(-18, -85, -Math.PI / 2)
  side.advance(80, { y: -1 })
  assert.ok(side.p.y > -88.7 && side.p.y < -88 && side.p.z === 0)
  side.tick({ y: -1, jump: true })
  side.advance(75)
  assert.equal(side.t.mode, 'ground')
  assert.ok(side.p.z > 2.4)

  const end = outside(-11, -92, Math.PI)
  end.advance(80, { x: -1 })
  assert.ok(end.p.x > -13.48 && end.p.x < -13 && end.p.z === 0)
  end.tick({ x: -1, jump: true })
  end.advance(75)
  assert.equal(end.t.mode, 'hang')
  end.tick({ drop: true })
  end.advance(55, { x: 1 })
  assert.equal(end.t.mode, 'ground')
  assert.ok(end.p.x > -11 && end.p.z === 0)
})

test('a held run links real obstacles without auto-jumping on flat ground', () => {
  // Fences, the cargo case beside the hangar, a parked car and the shop,
  // and a clear stretch of road. Count takeoffs after the initial press.
  const dxCase = Math.cos(Math.PI / 5), dyCase = Math.sin(Math.PI / 5)
  for (const [x, y, dx, dy, start, frames, links, z] of [
    [16, 0, 0, 1, 24, 181, 1, 0],
    [tallCase.x - 5.05 * dxCase, tallCase.y - 5.05 * dyCase, dxCase, dyCase, 27, 147, 1, 3.2],
    [316, 117, 0, -1, 38, 161, 1, roofRidge(mainStreet.produce,316,104.71)],
    [1, 48, 1, 0, 14, 181, 0, 0],
  ]) {
    const { p, t, tick } = outside(x, y, Math.atan2(dy, dx))
    let launches = 0
    for (let i = 0; i < frames; i++) {
      const before = t.mode
      const oldX = p.x, oldY = p.y
      tick({ x: dx, y: dy, jump: i >= start })
      if (i <= start) continue
      if (before === 'ground' && (t.mode === 'air' || t.mode === 'vault')) launches++
      assert.ok((p.x - oldX) * dx + (p.y - oldY) * dy > 0.012)
    }
    assert.equal(launches, links)
    assert.equal(t.mode, 'ground')
    assert.ok(Math.abs(p.z - z) < 0.09)
  }
})

test('a brief neutral tick partway through a reversal keeps the original stick bearing', () => {
  const { f } = outside(12, 6),
    camera = footCamera(0)
  const look = (x) =>
    orbitPilot(camera, f, onFoot(new Set(), camera, { axes: [x, 0], buttons: [] }), true, 1 / 60)
  for (let i = 0; i < 120; i++) look(1)
  assert.ok(camera.rotation < -0.35 && camera.rotation > -0.68)
  look(0)
  look(-1)
  assert.equal(camera.steering, 0)
  const straight = onFoot(new Set(['KeyW']), camera)
  assert.ok(Math.abs(straight.x * Math.cos(camera.rotation) - straight.y * Math.sin(camera.rotation)) < 1e-6)
  for (let i = 0; i < 10; i++) look(0)
  assert.equal(camera.steering, camera.rotation)
})

test('cuts and reversals load a planted boot, bank and transfer without spinning the sole', () => {
  for (const speed of [0.4, 1])
    for (const a of [-Math.PI / 2, Math.PI / 2, Math.PI])
      for (const offset of [0, 5, 11, 16, 23, 30]) {
        const { p, advance, tick } = outside()
        advance(52 + offset, { x: speed })
        let plant,
          held = 0,
          transfer = false,
          lean = 0
        for (let i = 0; i < 46; i++) {
          const yaw = p.yaw
          tick({ x: speed * Math.cos(a), y: speed * Math.sin(a) })
          assert.ok(Math.abs(p.yaw - yaw) < 0.21)
          const t = p.turn
          if (!t) continue
          lean = Math.max(lean, p.corner * Math.sign(t.angle))
          const sole = p.feet.find((b) => b.side === t.side)
          if (t.transferred) {
            if (!transfer) assert.equal(p.feet.find((b) => b.side !== t.side).lift, 0)
            transfer = true
          } else if (t.time >= t.contact) {
            const point = [sole.x, sole.y, sole.z, sole.yaw]
            plant ??= point
            assert.deepEqual(point, plant)
            assert.equal(sole.lift, 0)
            held++
          }
        }
        assert.ok(held >= 5 && transfer && lean > 0.27)
        assert.ok(Math.cos(p.yaw - a) > 0.999)
      }
})

test('hold height, jump buffering, no repeat, and crouch recovery', () => {
  const jump = (frames) => {
    const { p, t, tick } = outside()
    let peak = 0
    for (let i = 0; i < 85; i++) {
      tick({ jump: i < frames })
      peak = Math.max(peak, p.z)
    }
    assert.equal(t.mode, 'ground')
    return peak
  }
  assert.ok(jump(85) > jump(1) + 0.35)
  const { p, t, tick, advance } = outside()
  tick({ jump: true })
  advance(28)
  advance(8, { jump: true })
  assert.equal(t.mode, 'air')
  assert.ok(t.vz > 0)
  advance(70, { drop: true })
  assert.ok(t.crouch > 0.98 && outdoorPose(p).duck > 0.5)
  advance(30)
  assert.ok(t.crouch < 0.01)
})

test('the rail is vaulted with clearance and running momentum', () => {
  const { p, t, tick, advance } = outside(17, 1, Math.PI / 2)
  advance(31, { y: 1 })
  tick({ y: 1, jump: true })
  assert.equal(t.mode, 'vault')
  advance(15, { y: 1 })
  assert.ok(p.z > 0.55)
  advance(21, { y: 1 })
  assert.equal(t.mode, 'ground')
  assert.ok(p.y > 3.4 && p.vy > 3)
})

test('hang on a tall case, pull up, lower back over the edge and let go', () => {
  const { p, t, tick, advance } = outside(caseFace + 1.62, tallCase.y, Math.PI)
  advance(17, { x: -1 })
  advance(15, { x: -1, jump: true })
  advance(23)
  assert.equal(t.mode, 'hang')
  assert.ok(p.z < 0.3)
  tick({ climb: 1 })
  assert.equal(t.mode, 'mantle')
  advance(50)
  assert.equal(p.z, 2.08)
  advance(47, { x: 1, drop: true })
  assert.equal(t.mode, 'hang')
  tick()
  tick({ drop: true })
  assert.equal(t.mode, 'air')
  advance(25)
  assert.equal(t.mode, 'ground')
  assert.equal(p.z, 0)
})

test('both rescue ropes and every ladder support a stationary grip and two-way roof access', () => {
  for (const l of lines) {
    const { p, t, tick, advance } = outside(l.x - l.dx * 0.3, l.y - l.dy * 0.3)
    const mode = l.ladder ? 'ladder' : 'rope'
    tick({}, true)
    advance(35, { climb: 1 })
    assert.equal(t.mode, mode)
    const z = p.z
    advance(12)
    assert.equal(p.z, z)
    advance(9, { climb: -1 })
    assert.ok(p.z < z)
    advance(390, { climb: 1 })
    assert.equal(t.mode, 'ground')
    assert.ok(Math.abs(p.z - l.top) < 0.2)
    tick({}, true)
    assert.equal(t.mode, mode)
    advance(420, { climb: -1 })
    assert.equal(t.mode, 'ground')
    assert.equal(p.z, l.base ?? 0)
  }
})

test('jumping to a rope preserves sideways momentum when pushing off', () => {
  const { p, t, tick, advance } = outside(-11, 6, Math.PI)
  advance(7, { x: -1 })
  advance(20, { x: -1, jump: true })
  assert.equal(t.mode, 'rope')
  advance(12, { across: 1, climb: 1 })
  assert.ok(p.y < 6)
  tick({ jump: true })
  assert.equal(t.mode, 'air')
  assert.ok(p.vx > 2 && p.vy < 0)
  advance(12, { x: -1 })
  assert.equal(t.mode, 'air')
})

test('a wall needs a fresh press for a kick', () => {
  for (const kick of [false, true]) {
    const { p, t, advance, tick } = outside(-32, 42, Math.PI)
    advance(32, { x: -1 })
    advance(13, { x: -1, jump: true })
    advance(7, { x: -1, jump: !kick })
    assert.equal(t.mode, 'wall')
    tick({ x: -1, jump: true })
    assert.equal(t.mode, kick ? 'air' : 'wall')
    if (kick) assert.ok(p.vx > 3 && t.vz > 2)
  }
})

test('wade into the creek, swim across and climb out at the dock', () => {
  const { p, t, advance } = outside(5, -11, -Math.PI / 2)
  advance(64, { y: -1 })
  assert.equal(t.mode, 'swim')
  assert.ok(p.z < -1.8)
  advance(111, { x: -1, climb: 0, across: -1 })
  assert.ok(['hang', 'mantle'].includes(t.mode))
  advance(65)
  assert.equal(t.mode, 'ground')
  assert.equal(p.z, 0.18)
})

test('late, early and diagonal approaches to a rail clear it without resetting the next stride', () => {
  for (const degrees of [0, 25, 45, 65])
    for (const distance of [0.05, 0.8, 1.8, 2.5, 3.1]) {
      const angle = (degrees * Math.PI) / 180
      const x = Math.sin(angle),
        y = Math.cos(angle)
      const { p, t, tick, advance } = outside(
        16 - x * (distance + 2.025),
        3 - y * (distance + 2.025),
        Math.atan2(y, x),
      )
      advance(31, { x, y })
      let vaulted = false
      for (let i = 0; i < 90; i++) {
        tick({ x, y, jump: i < (distance > 2.6 ? 18 : 1) })
        if (t.mode === 'vault') vaulted = true
        if (Math.abs(p.y - 3) < 0.08) assert.ok(p.z > 0.52)
        if (vaulted && t.mode === 'ground') {
          assert.ok(p.y > 3.2 && p.speed > 1.6)
          const foot = p.feet.find((b) => !b.start)
          assert.ok(foot && p.feet.some((b) => b.lift > 0))
          const strike = [foot.x, foot.y, foot.yaw]
          advance(3, { x, y })
          assert.deepEqual([foot.x, foot.y, foot.yaw], strike)
          break
        }
      }
      assert.ok(vaulted && t.mode === 'ground')
    }
})

test('leap from rest, take a short step off the flight cases, and jump just past the edge', () => {
  const run = outside()
  run.advance(18, { x: 1, jump: true })
  assert.ok(run.p.x > 2.8 && run.p.z > 0.8)
  const { t, p, tick } = outside(lowCase.x + .25, lowCase.y, Math.PI / 2)
  while (t.mode === 'ground' && p.clock < 1) tick({ y: 1 })
  assert.equal(t.mode, 'air')
  tick({ y: 1 })
  tick({ y: 1, jump: true })
  assert.ok(t.vz > 3 && p.z > 0.9)
})

test('parked truck hood and cab have separate landings and a clear run off the other side', () => {
  for (const [x, h] of [
    [-10.43, 1.095],
    [-12, 1.854],
    [316, 1.6],
    [317.4, 1],
  ]) {
    const { t, p, advance, tick } = outside(x, x < 0 ? -3 : 110, Math.PI / 2)
    advance(27, { y: 1 })
    tick({ y: 1, jump: true })
    for (let i = 0; i < 80 && t.mode !== 'ground'; i++) tick({ y: 1 })
    assert.ok(Math.abs(p.z - h) < 0.05)
    advance(86, { y: 1 })
    assert.equal(t.mode, 'ground')
    assert.equal(p.z, x < 0 ? 0 : streetLevel)
    assert.equal(p.z, support(p.x, p.y))
    assert.ok(p.y > (x < 0 ? 1 : 115))
  }
})

test('a running jump carries the same stride through a rail, truck and high case', () => {
  // Measure world displacement. The velocity field alone misses a pause on
  // the input tick, the catch, or the handoff to the first planted step.
  for (const [x, y, dx, dy, at, height, airborne] of [
    [17, 1, 0, 1, 20, 0, false],
    [16, -1.15, 0, 1, 21, 0, true],
    [-10.43, -4.4, 0, 1, 23, 1.095, false],
    [-12, -3.8, 0, 1, 18, 1.854, false],
    [caseFace + 2.37, tallCase.y, -1, 0, 20, 2.08, false],
  ]) {
    const { p, t, tick, advance } = outside(x, y, Math.atan2(dy, dx))
    const move = { x: dx, y: dy }
    advance(at, move)
    const pace = p.speed
    assert.ok(pace > jogSpeed - 0.01)
    let crossed = false,
      planted = false
    for (let i = 0; i < 76; i++) {
      const startX = p.x,
        startY = p.y
      tick({ ...move, jump: i === 0 })
      if (i === 0) assert.equal(t.mode, airborne ? 'air' : 'vault')
      if (t.mode === 'vault') crossed = true
      const speed = ((p.x - startX) * dx + (p.y - startY) * dy) * 60
      assert.ok(Math.abs(speed - pace) < 0.025, `At ${x},${y} on tick ${i}: ${speed}`)
      assert.notEqual(t.mode, 'hang')
      if (t.mode === 'ground') {
        assert.ok(Math.abs(p.z - height) < 0.01)
        assert.ok(p.speed > jogSpeed - 0.01)
        if (planted) break
        planted = true
      }
    }
    assert.ok(crossed && planted)
  }
})

test('a press just after hitting the face can still convert the run-up into a high step', () => {
  const { p, t, tick, advance } = outside(caseFace + 2.37, tallCase.y, Math.PI)
  advance(44, { x: -1 })
  assert.ok(p.speed < 0.5)
  tick({ x: -1, jump: true })
  assert.equal(t.mode, 'vault')
  for (let i = 0; i < 45 && t.mode !== 'ground'; i++) {
    const x = p.x
    tick({ x: -1 })
    assert.ok(p.x < x)
  }
  assert.equal(t.mode, 'ground')
  assert.equal(p.z, 2.08)
  assert.ok(p.speed > 3.4)
})

test('a single held direction carries a running rope catch onto the roof from a side view', () => {
  const { p, t, tick, advance } = outside(-9.25, 6, Math.PI)
  const side = { x: -1, across: -1, climb: 0 }
  advance(23, side)
  const modes = new Set()
  for (let i = 0; i < 105; i++) {
    const x = p.x
    tick({ ...side, jump: i === 0 })
    if (t.mode === 'rope') {
      if (!modes.has('rope')) assert.ok(x - p.x > 0.04)
      assert.ok(Math.abs(p.y - 6) < 0.01)
    }
    modes.add(t.mode)
    if (t.mode === 'ground') break
  }
  assert.deepEqual([...modes], ['air', 'rope', 'mantle', 'ground'])
  assert.ok(p.z > 3.4 && p.z === support(p.x, p.y))
  assert.ok(p.vx < -jogSpeed + 0.01)
  const x = p.x
  tick(side)
  assert.ok(x - p.x > (jogSpeed - 0.01) / 60)
})

test('the toes clear the rail and stay on the near side of a tall face until lifted', () => {
  for (const [x, y, dx, dy, at] of [
    [17, 1, 0, 1, 31],
    [17, 1, 0, 1, 35],
    [16, -0.68, 0, 1, 32],
    [-12, -3.62, 0, 1, 27],
    [caseFace + 2.37, tallCase.y, -1, 0, 24],
    [caseFace + 2.37, tallCase.y, -1, 0, 41],
  ]) {
    const { p, t, tick, advance } = outside(x, y, Math.atan2(dy, dx))
    advance(at, { x: dx, y: dy })
    for (let i = 0; i < 72; i++) {
      tick({ x: dx, y: dy, jump: i === 0 })
      if (t.mode === 'ground') break
      const pose = outdoorPose(p)
      for (const side of [-1, 1]) {
        const boot = pose.foot(side)
        // The sole rolls about this point during a toe-down pose.
        const toe = boot.x + 0.219
        const floor = deckHeight(p.x + toe * dx - boot.y * dy, p.y + toe * dy + boot.y * dx, 0, true)
        assert.ok(p.z + boot.clearance + 0.01 >= floor, `Boot ${side} at ${x},${y} on tick ${i}`)
      }
    }
    assert.equal(t.mode, 'ground')
  }
})

test('two running vaults in a row keep the approach speed through both landings', () => {
  const { p, t, tick, advance } = outside(16, 0, Math.PI / 2)
  advance(24, { y: 1 })
  let count = 0
  for (let i = 0; i < 166; i++) {
    const before = t.mode
    const y = p.y
    tick({ y: 1, jump: i === 0 || i === 100 })
    if (t.mode === 'ground' && before === 'vault') count++
    assert.ok(Math.abs((p.y - y) * 60 - jogSpeed) < 0.025)
  }
  assert.equal(count, 2)
})

test('a jump out of a cut builds to the requested run before touchdown', () => {
  const { p, t, tick, advance } = outside(14, 1.5, 0)
  advance(36, { x: 1 })
  advance(13, { y: 1 })
  assert.ok(p.vy > 0.55 * jogSpeed && p.vy < 0.8 * jogSpeed)
  tick({ y: 1, jump: true })
  assert.equal(t.mode, 'vault')
  let speed = 0
  for (let i = 0; i < 65 && t.mode === 'vault'; i++) {
    const y = p.y
    tick({ y: 1 })
    speed = (p.y - y) * 60
    assert.ok(speed > 0.8 * jogSpeed && speed < jogSpeed * 1.08)
  }
  assert.equal(t.mode, 'ground')
  assert.ok(Math.abs(speed - jogSpeed) < 0.1 && p.vy > jogSpeed - 0.01)
})

test('a fast run has a flight phase between planted steps', () => {
  const { p, tick, advance } = outside(2, 1.6)
  advance(38, { x: 1 })
  let airborne = 0,
    planted = 0,
    strikes = 0
  for (let i = 0; i < 96; i++) {
    const contacts = p.feet.map((boot) => boot.lift === 0)
    tick({ x: 1 })
    if (p.feet.every((boot) => boot.lift > 0.025)) airborne++
    if (p.feet.some((boot) => !boot.start)) planted++
    if (p.feet.some((boot, j) => !contacts[j] && !boot.start)) strikes++
  }
  assert.ok(airborne >= 24 && planted >= 40)
  assert.ok(strikes >= 5 && strikes <= 7)
})

test('a jump pushes off immediately, decelerates to one apex and lands running', () => {
  for (const held of [false, true]) {
    const { p, t, tick, advance } = outside(2, 1.6)
    advance(48, { x: 1 })
    const start = p.x
    let peak = 0,
      frames = 0,
      slow = 0
    for (let i = 0; i < 60; i++) {
      const before = t.vz
      tick({ x: 1, jump: held || i === 0 })
      if (t.mode === 'ground') break
      assert.equal(t.mode, 'air')
      if (!i) assert.ok(p.z > 0.1 && t.vz > 6)
      else assert.ok(t.vz < before)
      peak = Math.max(peak, p.z)
      if (Math.abs(t.vz) < 1) slow++
      frames++
    }
    assert.ok(slow <= 6)
    assert.ok(held ? Math.abs(peak - 2) < 0.001 && frames === 50 : peak > 0.63 && peak < 0.8 && frames <= 29)
    assert.equal(t.mode, 'ground')
    assert.ok(Math.abs(p.x - start - ((frames + 1) * jogSpeed) / 60) < 1e-6)
    const foot = p.feet.find((boot) => !boot.start)
    const strike = [foot.x, foot.y, foot.z]
    advance(4, { x: 1 })
    assert.deepEqual([foot.x, foot.y, foot.z], strike)
  }
})

test('a tap or hold flows through an early or late approach to a rail, case or rooftop', () => {
  for (const [x, y, dx, dy, z] of [
    [16, 3, 0, 1, 0],
    [caseFace, tallCase.y, -1, 0, 2.08],
    [-12.7, 4.5, -1, 0, 3.1],
  ]) {
    for (const distance of [0.34, 0.7, 1.25, 2, 2.45, 3.4, 4, 4.5])
      for (const duration of [1, 24]) {
        const runUp = distance + 1.215
        const { p, t, tick, advance } = outside(x - dx * runUp, y - dy * runUp, Math.atan2(dy, dx))
        const move = { x: dx, y: dy }
        advance(22, move)
        let caught = false
        for (let i = 0; i < 82; i++) {
          const { x: a, y: b, z: h } = p
          tick({ ...move, jump: i < duration })
          const rate = ((p.x - a) * dx + (p.y - b) * dy) * 60
          assert.ok(rate > 1.5)
          if (distance >= 2.4) assert.ok(Math.abs(rate - jogSpeed) < 0.025)
          if (!caught) assert.ok(p.z >= h - 0.01, 'second takeoff on approach')
          if (t.mode === 'vault') caught = true
          if (t.mode === 'ground') break
        }
        assert.ok(caught && t.mode === 'ground')
        assert.ok(Math.abs(p.z - z) < 0.01)
        assert.ok((p.x - x) * dx + (p.y - y) * dy > 0.2)
        const a = p.x,
          b = p.y
        tick(move)
        assert.ok(((p.x - a) * dx + (p.y - b) * dy) * 60 > jogSpeed - 0.025)
      }
  }
})

test('steering away before hand contact cancels an early vault', () => {
  const { p, t, advance, tick } = outside(16, -2.52, Math.PI / 2)
  advance(22, { y: 1 })
  tick({ y: 1, jump: true })
  advance(12, { y: 1 })
  assert.equal(t.mode, 'vault')
  tick({ y: -1 })
  assert.equal(t.mode, 'air')
  advance(42, { y: -1 })
  assert.equal(t.mode, 'ground')
  assert.ok(p.y < 2.5 && p.vy < 0)
})

test('successive running jumps push from the last landing foot and drive the other knee', () => {
  const { p, t, tick, advance } = outside(2, 1.6)
  advance(22, { x: 1 })
  let last = 0,
    landings = 0
  for (let i = 0; i < 160; i++) {
    tick({ x: 1, jump: i % 26 === 0 })
    if (t.mode === 'ground') {
      const foot = p.feet.find((b) => !b.start)
      assert.ok(foot && foot.side !== last)
      last = foot.side
      landings++
    } else if (last && t.time > 0.16 && t.time < 0.21) {
      const pose = outdoorPose(p)
      assert.ok(pose.foot(-last).x > pose.foot(last).x + 0.45)
    }
  }
  assert.equal(landings, 6)
})

test('lookout climbs, descents and traverses keep the supporting boot planted and both legs in reach', () => {
  for (const [x, y, dx, dy] of [
    [-120, -108, -1, 0],
    [-131, -108, -1, 0],
    [-147, -108, 1, 0],
    [-125, -112, 0, 1],
  ])
    for (const speed of [1, 0.28]) {
      const { p, t, tick } = outside(x, y, Math.atan2(dy, dx))
      let previous,
        contacts = 0
      for (let i = 0; i < 150; i++) {
        const { x: a, y: b, z: h } = p
        tick({ x: dx * speed, y: dy * speed })
        assert.equal(t.mode, 'ground')
        assert.ok(Math.hypot(p.x - a, p.y - b, p.z - h) * 60 < jogSpeed * speed + 0.2)
        const { gait, action, foot } = outdoorPose(p)
        let hips = gait.height
        for (const boot of p.feet) {
          const pose = foot(boot.side)
          const leg = plant(undefined, boot.side, gait.shift, gait.pelvis, pose, action.hipRoll)
          hips = Math.min(hips, leg.reach)
          assert.ok(leg.ankle[2] < 0.8)
          if (!boot.start) {
            assert.ok(Math.abs(boot.z - support(boot.x, boot.y)) < 0.01)
            const point = [boot.side, boot.x, boot.y, boot.z, boot.slope]
            if (previous?.[0] === boot.side) {
              assert.deepEqual(point, previous)
              contacts++
            }
            previous = point
          }
        }
        assert.ok(hips > 0.6)
      }
      assert.ok(contacts > 30)
    }
})

test('a sloping trail stays a jump, with no false lip or downhill launch', () => {
  for (const [x, dx] of [
    [-131, -1],
    [-143, 1],
  ]) {
    const { p, t, tick, advance } = outside(x, -108, dx > 0 ? 0 : Math.PI)
    advance(22, { x: dx })
    const speed = p.speed
    for (let i = 0; i < 40; i++) {
      tick({ x: dx, jump: i === 0 })
      if (t.mode === 'ground') break
      assert.equal(t.mode, 'air')
      assert.ok(Math.abs(p.speed - speed) < 0.1)
    }
    assert.equal(t.mode, 'ground')
  }
})

test('a late catch preserves the pose, then a lateral reach keeps one hand fixed and respects the corner', () => {
  const { p, t, advance, tick } = outside(caseFace + 1.62, tallCase.y, Math.PI)
  advance(17, { x: -1 })
  advance(15, { x: -1, jump: true })
  const before = outdoorPose(p)
  const boots = [before.foot(-1), before.foot(1)]
  tick()
  assert.equal(t.mode, 'hang')
  const after = outdoorPose(p)
  assert.ok(Math.abs(before.hips - after.hips) < 0.001)
  for (const [i, side] of [-1, 1].entries()) {
    const b = after.foot(side)
    assert.ok(Math.abs(b.x - boots[i].x) < 0.001 && Math.abs(b.clearance - boots[i].clearance) < 0.001)
  }
  advance(25)
  const start = p.y
  const hands = () =>
    [-1, 1].map((side) => {
      const [x, y, z] = outdoorPose(p).hand(side)
      return [p.x - x, p.y - y, p.z + z]
    })
  for (let i = 0; i < 56; i++) {
    const old = hands()
    tick({ x: -1, across: 1, climb: 0 })
    const next = hands()
    assert.ok(next.some((v, index) => v.every((n, k) => Math.abs(n - old[index][k]) < 1e-6)))
    assert.ok(next.every(([x, y]) => support(x - 0.09, y) === 2.08))
  }
  assert.equal(t.mode, 'hang')
  assert.ok(start - p.y > 0.5)
  const corner = p.y
  advance(15, { across: 1 })
  assert.equal(p.y, corner)
  advance(5, { across: -1 })
  tick({ climb: 1 })
  advance(64)
  assert.equal(t.mode, 'ground')
  assert.ok(p.y > corner + 0.24)
  assert.equal(p.z, 2.08)
})

test('turning to lower from a case keeps a planted foot and clears the face in both directions', () => {
  const { p, t, tick } = outside(tallCase.x - .15, tallCase.y, 0)
  let lower = 0,
    climb = 0
  let contact
  let pivot = 0
  for (let i = 0; i < 155; i++) {
    const yaw = p.yaw
    tick(i < 94 ? { x: 1, drop: true } : { climb: 1 })
    if (t.mode === 'lower') lower++
    if (t.mode === 'mantle') climb++
    if (!['mantle', 'lower', 'hang'].includes(t.mode)) continue
    const pose = outdoorPose(p)
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw)
    const soles = [-1, 1].map((side) => {
      const b = pose.foot(side)
      const x = p.x + c * b.x - s * b.y,
        y = p.y + s * b.x + c * b.y
      assert.ok(p.z + b.clearance + 0.01 >= support(x + 0.219 * c, y + 0.219 * s))
      assert.ok(plant(undefined, side, pose.shift, 0, b).reach >= pose.hips - 0.01)
      return [x, y, p.z + b.clearance]
    })
    if (contact && Math.abs(p.yaw - yaw) > 0.02) {
      assert.ok(Math.abs(p.yaw - yaw) < 0.2)
      assert.ok(soles.some((a, j) => a.every((n, k) => Math.abs(n - contact[j][k]) < 1e-6)))
      pivot++
    }
    contact = soles
  }
  assert.ok(pivot > 12 && lower > 50 && climb > 40)
  assert.equal(t.mode, 'ground')
  assert.equal(p.z, 2.08)
})

test('bracing and kicking at an angle keeps wall contact and tangential speed past the rope', () => {
  for (const delay of [0, 3]) {
    const { p, t, tick, advance } = outside(-32, 42, Math.PI)
    advance(31, { x: -1 })
    const approach = { x: -1, y: -0.5 }
    tick(approach)
    let braced = false
    for (let i = 0; i < 20; i++) {
      tick({ ...approach, jump: i < 13 })
      if (braced) assert.equal(t.mode, 'wall')
      braced ||= t.mode === 'wall'
    }
    assert.ok(braced && p.vy < -1.6)
    advance(delay, { x: 1, y: -0.5 })
    const lateral = p.vy,
      rise = t.rise
    tick({ x: 1, y: -0.5, jump: true })
    assert.ok(p.vx > 3 && Math.abs(p.vy - lateral) < 0.05)
    assert.ok(Math.abs(t.rise - rise) < 0.13)
    for (let i = 0; i < 24; i++) {
      tick({ x: 1, y: -0.5, jump: true })
      assert.equal(t.mode, 'air')
    }
    assert.ok(p.vx > 4 && Math.cos(p.yaw) > 0.8)
  }
})

test('a midair reversal lines up the landing before the first stride', () => {
  const { p, t, tick, advance } = outside(2, 1.6)
  advance(40, { x: 1 })
  advance(11, { x: 1, jump: true })
  for (let i = 0; i < 43 && t.mode === 'air'; i++) tick({ x: -1, jump: i < 16 })
  assert.equal(t.mode, 'ground')
  assert.ok(p.vx < -2 && Math.cos(p.yaw) < -0.99)
  const support = p.feet.find((boot) => !boot.start)
  const x = support.x
  advance(4, { x: -1 })
  assert.equal(support.x, x)
})

test('rope transfers stay within leg reach above the roof, even with a running approach', () => {
  for (const running of [false, true]) {
    const { p, t, tick } = outside(running ? -9.25 : -11.86, 6, Math.PI)
    let top = 0,
      checks = 0
    for (let i = 0; i < 285; i++) {
      const move = running ? { x: -1, across: -1, climb: 0, jump: i === 23 } : { climb: top ? -1 : 1 }
      tick(move, !running && (i === 0 || (top > 0 && i === top + 1)))
      if (t.mode === 'ground' && p.z > 3.4) {
        top = i
        if (running) break
      }
      if (t.mode !== 'mantle' && !(top && t.mode === 'rope' && p.z > 1.76)) continue
      const pose = outdoorPose(p)
      for (const side of [-1, 1]) {
        const b = pose.foot(side)
        const l = plant(undefined, side, pose.shift, pose.gait?.pelvis ?? 0, b)
        assert.ok(l.reach >= pose.hips - 0.01)
        assert.ok(p.z + b.clearance >= support(p.x - b.x - 0.219, p.y - b.y) - 0.01)
      }
      checks++
    }
    assert.ok(top && checks > (running ? 30 : 72))
    assert.equal(t.mode, 'ground')
    if (!running) assert.equal(p.z, 0)
  }
})

test('oblique catches square both gloves to the lip and keep the ankles below the hips', () => {
  for (const angle of [-45, -30, 15, 30, 45, 55]) {
    const yaw = Math.PI - (angle * Math.PI) / 180
    const x = Math.cos(yaw),
      y = Math.sin(yaw)
    const { p, t, tick, advance } = outside(caseFace - x * 1.62, tallCase.y - y * 1.62, yaw)
    advance(17, { x, y })
    advance(15, { x, y, jump: true })
    advance(30)
    assert.equal(t.mode, 'hang')
    for (const side of [-1, 1]) {
      const [a, b] = outdoorPose(p).hand(side)
      const glove = p.x + Math.cos(p.yaw) * a - Math.sin(p.yaw) * b
      assert.ok(Math.abs(glove - caseFace) < 0.008)
    }
    tick({ climb: 1 })
    assert.equal(t.mode, 'mantle')
    for (let i = 0; i < 52 && t.mode === 'mantle'; i++) {
      const a = outdoorPose(p)
      for (const side of [-1, 1]) {
        const b = plant(undefined, side, a.shift, 0, a.foot(side))
        assert.ok(b.ankle[2] < a.hips - 0.115)
      }
      tick()
    }
    assert.equal(t.mode, 'ground')
  }
})

test('backing down a low vehicle roof transfers directly to the gravel', () => {
  const { p, t, tick } = outside(316, 113, Math.PI / 2)
  let descent = 0
  for (let i = 0; i < 110; i++) {
    tick(i < 50 ? { y: 1, drop: true } : {})
    assert.ok(p.z >= 0)
    if (t.mode === 'lower') descent++
    assert.notEqual(t.mode, 'hang')
  }
  assert.ok(descent > 40)
  assert.equal(t.mode, 'ground')
  assert.equal(p.z, 0)
  for (const boot of p.feet) assert.equal(boot.z + boot.lift, p.z)
})

test('a running stop, cut and jump respond before the next stride', () => {
  const { p, t, tick, advance } = outside(2, 1.6)
  advance(32, { x: 1 })
  const x = p.x
  assert.equal(p.speed.toFixed(2), jogSpeed.toFixed(2))
  advance(13)
  assert.ok(p.x - x < 0.44 && p.speed < 0.01)
  advance(20, { x: -1 })
  assert.ok(Math.cos(p.yaw) < -0.97 && p.vx < -5)
  advance(15, { x: 1 })
  assert.ok(p.vx > 0)
  tick({ x: 1, jump: true })
  assert.equal(t.mode, 'air')
  assert.ok(p.z > 0 && t.vz > 0)
})

test('releasing in the air shortens the jump without killing forward carry', () => {
  const lengths = [0, 1].map((x) => {
    const { p, t, advance, tick } = outside(2, 1.6)
    advance(28, { x: 1 })
    const start = p.x
    tick({ x: 1, jump: true })
    for (let i = 0; i < 60 && t.mode !== 'ground'; i++) tick({ x, jump: true })
    assert.equal(t.mode, 'ground')
    return p.x - start
  })
  assert.ok(lengths[0] > 1.8 && lengths[1] - lengths[0] > 0.65)
})

test('the swimmer glides, treads water, turns, kicks and runs back up the bank', () => {
  const { p, t, tick, advance } = outside(5, -11, -Math.PI / 2)
  advance(73, { y: -1 })
  const y = p.y
  advance(70)
  assert.equal(t.mode, 'swim')
  assert.ok(p.y < y - 0.1 && p.y > y - 0.44 && p.speed === 0)
  assert.ok(outdoorPose(p).duck < 0.25)
  advance(42, { x: 1 })
  assert.ok(Math.abs(p.yaw) < 0.1 && p.speed > 1.7 && t.stroke > 0.96 && outdoorPose(p).duck > 1.2)
  tick({ x: 1, jump: true })
  advance(20, { x: 1 })
  assert.ok(p.speed > 2.8 && t.mode === 'swim')
  for (let i = 0; i < 165; i++) {
    const last = p.z
    tick({ y: 1 })
    assert.ok(Math.abs(p.z - last) < 0.16)
  }
  assert.ok(p.z === 0 && t.mode === 'ground' && p.speed > 5)
})

test('a slow swimmer stands smoothly even when crossing the last shallows diagonally', () => {
  const { p, t, advance, tick } = outside(5, -11, -Math.PI / 2)
  advance(96, { y: -0.28 })
  assert.equal(t.mode, 'ground')
  assert.ok(t.waterZ - p.z > 0.6 && t.waterZ - p.z < 1)
  advance(64, { y: -0.28 })
  advance(80)
  assert.equal(t.mode, 'swim')
  for (let i = 0; i < 225 && t.mode === 'swim'; i++) {
    const before = p.z
    tick({ x: 0.06, y: 0.28 })
    assert.ok(Math.abs(p.z - before) < 0.14)
  }
  assert.equal(t.mode, 'ground')
})

test('in Wattle the pilot can swim downriver, reverse, and stay at the surface', async () => {
  const { survey } = await import('../src/games/chopperValley/wattle/survey.ts')
  const { river } = await import('../src/games/chopperValley/wattle/plan.ts')
  const f = initialFlight(survey),
    p = f.pilot
  const x = river(580)
  Object.assign(p, { x, y: 580, z: survey.ground(x, 580), mode: 'walking', focus: 1, yaw: Math.PI / 2 })
  stand(p)
  for (let i = 0; i < 210; i++) {
    step(f, { ...neutral(), walk: { x: 0, y: i < 80 ? 1 : -1 } })
    assert.equal(p.travel.mode, 'swim')
    if (i > 25) assert.ok(p.z > -2.32 && p.z < -1.8)
  }
  assert.ok(p.y < 580 && p.vy < -1.8)
})

test('a wall step needs a run-up and a reachable lip, and still allows a kick or drop', () => {
  for (const [x, y, pace, press] of [
    [-32, 42, 1, 32],
    [-28, 42, 0.61, 99],
    [-4, -72, 1, 33],
  ]) {
    const { p, t, tick } = outside(x, y, Math.PI)
    let touched = false
    for (let i = 0; i < 198; i++) {
      tick({ x: -pace, jump: i >= press && i < press + 15 })
      touched ||= t.mode === 'wall'
      assert.ok(!t.driveStep && t.mode !== 'mantle')
    }
    assert.ok(touched)
    assert.equal(t.mode, 'ground')
    assert.equal(p.z, 0)
  }
  for (const kick of [true, false]) {
    const { p, t, advance, tick } = outside(-6, 7, Math.PI)
    advance(70, { x: -1 })
    advance(24, { x: -1, jump: true })
    assert.ok(t.driveStep)
    const start = p.z
    if (kick) {
      advance(3, { x: 1 })
      tick({ x: 1, jump: true })
      assert.ok(p.vx > 3 && t.vz > 6)
    } else {
      tick({ drop: true })
      assert.ok(t.vz < 0)
    }
    assert.equal(t.mode, 'air')
    assert.equal(t.driveStep, null)
    advance(18, { x: 1, jump: kick })
    assert.ok(kick ? p.z > start + 0.91 : p.z < start)
    advance(38, { x: 1 })
    assert.equal(t.mode, 'ground')
  }
})

test('the awning carries a running climb and a controlled return to the pavement', () => {
  const { p, t, tick } = outside(329, 116, -Math.PI / 2)
  const phases = []
  for (let i = 0; i < 255; i++) {
    tick({
      y: i < 86 ? -1 : i > 115 && i <= 153 ? 1 : 0,
      jump: i >= 27 && i <= 82,
      drop: (i > 115 && i < 153) || i === 222,
    })
    if (phases.at(-1) !== t.mode) phases.push(t.mode)
    if (i === 113) {
      assert.ok(p.z > 2.91 && p.z < 3.31)
      assert.ok(p.y > 109 && p.y < 110.84)
    }
  }
  assert.deepEqual(phases, ['ground', 'air', 'vault', 'ground', 'lower', 'hang', 'air', 'ground'])
  assert.equal(p.z, 0)
  assert.ok(p.y > 110.84)
})

test('a shop canopy leaves the street, its underside and the hotel ladder accessible', () => {
  const below = outside(329, 110.22, -Math.PI / 2)
  let peak = 0
  for (let i = 0; i < 65; i++) {
    below.tick({ jump: i < 26 })
    peak = Math.max(peak, below.p.z)
  }
  assert.ok(peak > 0.55 && peak < 1.16)
  assert.equal(below.p.z, 0)
  below.advance(28, { y: 1 })
  assert.ok(below.p.y > 111 && below.p.z === 0)

  const hotel = outside(330.52, 127, Math.PI / 2)
  for (let i = 0; i < 88; i++) hotel.tick({ y: 1, jump: i >= 26 && i <= 76 })
  assert.equal(hotel.t.mode, 'ladder')
  hotel.tick({ drop: true })
  hotel.advance(70)
  assert.equal(hotel.t.mode, 'ground')
  assert.equal(hotel.p.z, 0)
})

test('a veranda has two routes, around the posts at street level or across the roof', () => {
  const clinic = riverside.surgery
  for (const [x, y, front, clearance, direction = 1] of [
    [-40, 48.83, 45.5, 2.51],
    [-17, 12.5, 9, 2.01],
    [clinic.x, clinic.y - 11.3, clinic.y - clinic.d / 2, 3.51, -1],
  ]) {
    const { p, t, advance, tick } = outside(x, y, -direction * Math.PI / 2)
    advance(90, { y: -direction })
    const depth = () => direction * (p.y - front)
    assert.ok(depth() > 0.55 && depth() < 0.85)
    assert.equal(p.z, 0)
    let peak = 0
    for (let i = 0; i < 64; i++) {
      tick({ jump: i < 25 })
      assert.ok(t.mode === 'ground' || t.mode === 'air')
      peak = Math.max(peak, p.z)
    }
    assert.ok(peak > 0.06 && peak + 1.72 < clearance)
    advance(86, { y: direction })
    assert.ok(depth() > 1.8)
    assert.equal(p.z, 0)
  }
  for (const [x, y, stop] of [
    [-38.27, 48.83, 47.6],
    [-44, 48.83, 46.9],
    [-63.54, 68.1, 66.7],
    [308, 112.21, 110.44],
  ]) {
    const { p, advance } = outside(x, y, -Math.PI / 2)
    advance(75, { y: -1 })
    assert.ok(p.y >= stop && p.y < stop + 0.24)
    assert.equal(p.z, 0)
  }
})

test('a roof edge carries the stride into a fall or a jump across the gap', () => {
  for (const cross of [false, true]) {
    const { p, t, tick } = outside(-34, -72)
    let departure = 0
    for (let i = 0; i < 195; i++) {
      tick({ x: 1, jump: cross && i >= 3 })
      if (!departure && t.mode !== 'ground' && p.x > -29) {
        departure = p.speed
        if (!cross) {
          assert.equal(t.mode, 'air')
          assert.ok(t.coyote > 0 && t.vz <= 0)
        }
      }
      if (cross && i === 124) break
    }
    assert.ok(departure > jogSpeed * 0.98)
    assert.equal(t.mode, 'ground')
    assert.equal(p.z, cross ? 6 : 0)
  }
})

test('walk straight off a high roof or lower to its rim even with the stick centred', () => {
  const walk = outside(-10, -72)
  walk.advance(110, { x: 0.36 })
  assert.ok(walk.p.x > -9 && walk.p.z === 0)
  for (const yaw of [0, Math.PI]) {
    const { p, t, advance, tick } = outside(-9.6, -72, yaw)
    tick({ drop: true })
    assert.equal(t.mode, 'lower')
    advance(88, { drop: true })
    assert.equal(t.mode, 'hang')
    tick()
    tick({ drop: true })
    assert.equal(t.mode, 'air')
    advance(67)
    assert.equal(p.z, 0)
  }
})
