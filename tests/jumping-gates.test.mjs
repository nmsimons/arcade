import test from 'node:test'
import assert from 'node:assert/strict'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { blankTrial, parseLevel } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { addItem, duplicateItem, hitItem, itemOutline, moveItem, resizeItem } from '../src/games/jumping/editor.ts'
import { bodyIntersects, polygonIntersects, polygonPoints } from '../src/games/jumping/geometry.ts'
import { mechanismOpenPosition, mechanismShape } from '../src/games/jumping/mechanisms.ts'
import { robotPlatforms } from '../src/games/jumping/robotPhysics.ts'
import { AWAKENING_SECONDS } from '../src/games/jumping/goal.ts'
import { ballShape, boxShape } from '../src/games/jumping/propGeometry.ts'

const advance = (run, frames, dt = STEP) => { for (let i = 0; i < frames; i++) stepRun(run, NEUTRAL_INPUT, dt) }
const fixture = flipX => {
  const level = blankTrial(); level.entrance.x = 340
  level.mechanisms = [{ id: 'gate', kind: 'gate', orientation: 'horizontal', flipX, x: 700, y: 780, w: 180, h: 20, travel: 500 }]
  level.triggers = [{ x: 300, y: 920, w: 80, target: 'gate', mode: 'weight' }]
  return level
}

test('vertical and horizontal gates close at half their opening speed', () => {
  for (const orientation of ['vertical', 'horizontal']) for (const flipX of [false, true]) {
    const level = fixture(flipX)
    if (orientation === 'vertical') Object.assign(level.mechanisms[0], { orientation, w: 20, h: 180 })
    const run = createRun(level), gate = run.mechanisms[0]; run.started = true
    advance(run, 30); assert.equal(gate.active, true)
    const start = { x: gate.x, y: gate.y }
    advance(run, 60)
    const open = { x: gate.x, y: gate.y }
    assert.ok(Math.abs(Math.hypot(open.x - start.x, open.y - start.y) - 65) < .001)
    run.player.x = 450
    advance(run, 1); assert.equal(gate.active, false)
    const closing = { x: gate.x, y: gate.y }
    advance(run, 60)
    assert.ok(Math.abs(Math.hypot(gate.x - closing.x, gate.y - closing.y) - 32.5) < .001)
  }
})

test('gate travel follows barrier length through old imports and resizing, while lift travel stays independent', () => {
  let level = blankTrial()
  for (const tool of ['gate', 'horizontal-gate', 'lift']) level = addItem(level, tool, { x: 700, y: 700 }, { x: 700, y: 700 }).level
  for (const m of level.mechanisms) m.travel = 500
  level = parseLevel(level)
  assert.deepEqual(level.mechanisms.map(m => m.travel), [180, 180, 500])
  level = resizeItem(level, { kind: 'mechanism', index: 0 }, 100, 240)
  level = resizeItem(level, { kind: 'mechanism', index: 1 }, 260, 100)
  level = resizeItem(level, { kind: 'mechanism', index: 2 }, 200, 100)
  assert.deepEqual(level.mechanisms.map(m => [m.w, m.h, m.travel]), [[20, 240, 240], [260, 20, 260], [200, 20, 500]])
  assert.deepEqual(parseLevel(JSON.parse(JSON.stringify(level))), level)
})

for (const flipX of [false, true]) {
  const direction = flipX ? 1 : -1
  test(`horizontal gate ${flipX ? 'right' : 'left'}: editing, body bounds and JSON preserve its orientation`, () => {
    let level = parseLevel(fixture(flipX)), m = level.mechanisms[0]
    assert.deepEqual(mechanismOpenPosition(m), { x: 700 + direction * 180, y: 780 })
    assert.deepEqual(hitItem(level, 790, 790, 0), { kind: 'mechanism', index: 0 })
    assert.equal(hitItem(level, 790 + direction * 180, 790, 0), null, 'empty retraction space is not selectable')
    assert.deepEqual(itemOutline(level, { kind: 'mechanism', index: 0 }), { x: 700, y: 780, w: 180, h: 20 })
    level = moveItem(level, { kind: 'mechanism', index: 0 }, 40, -60)
    level = duplicateItem(level, { kind: 'mechanism', index: 0 }).level
    m = level.mechanisms[1]
    assert.equal(m.orientation, 'horizontal'); assert.equal(m.flipX, flipX)
    assert.deepEqual(mechanismOpenPosition(m), { x: 780 + direction * 180, y: 720 })
    assert.deepEqual(parseLevel(JSON.parse(JSON.stringify(level))), level)
  })

  test(`horizontal gate ${flipX ? 'right' : 'left'} reopens on a player and waits for clear space before closing`, () => {
    const level = fixture(flipX); level.mechanisms[0].y = 840
    level.platforms = [{ x: 760, y: 880, w: 60, h: 40 }]
    const run = createRun(level), gate = run.mechanisms[0], p = run.player; run.started = true
    advance(run, 240)
    assert.equal(gate.x, 700 + direction * 180); assert.equal(gate.y, 840)
    assert.deepEqual({ x: gate.x, y: gate.y }, mechanismOpenPosition(gate.definition))
    advance(run, 120); assert.equal(gate.x, 700 + direction * 180)
    Object.assign(p, { x: 790, y: 880, grounded: true, vx: 0, vy: 0, anim: { ...p.anim, footwork: null } })
    for (let i = 0; i < 240; i++) {
      advance(run, 1)
      assert.equal(bodyIntersects(p.x, p.y, mechanismShape(gate)), false, 'closing cannot penetrate the player')
    }
    assert.equal(gate.active, false); assert.equal(gate.x, 700 + direction * 180)
    assert.equal(gate.safetyHold, 0)
    advance(run, 600); assert.equal(gate.x, 700 + direction * 180, 'it must not retry while the player occupies its path')
    Object.assign(p, { x: 450, y: 920, anim: { ...p.anim, footwork: null } })
    advance(run, 60); assert.equal(gate.x, 700 + direction * 180, 'clearance includes time to step away')
    advance(run, 420); assert.equal(gate.x, 700); assert.equal(gate.safetyHold, null)
    const reset = createRun(level).mechanisms[0]
    assert.equal(reset.x, 700); assert.equal(reset.active, false)
  })

  for (const kind of ['box', 'ball']) test(`horizontal gate ${flipX ? 'right' : 'left'} reopens around a ${kind} then closes when clear`, () => {
    const level = fixture(flipX); level.mechanisms[0].y = 840
    level.props = [{ kind, x: 1200, y: 920, size: 100 }]
    const run = createRun(level), gate = run.mechanisms[0], prop = run.props[0]; run.started = true
    advance(run, 240)
    run.player.x = 450; prop.x = 790
    advance(run, 240)
    assert.equal(gate.x, 700 + direction * 180, 'the blocked gate reopens fully')
    assert.ok(Math.abs(prop.x - 790) < .1, 'the gate does not crush or teleport the prop')
    prop.x = 1200; advance(run, 420)
    assert.equal(gate.x, 700)
  })

  test(`horizontal gate ${flipX ? 'right' : 'left'} frees a player caught between its tip and a ledge`, () => {
    const level = fixture(flipX), wall = flipX ? 700 : 880
    level.platforms = [{ x: flipX ? wall - 200 : wall, y: 780, w: 200, h: 140 }]
    const run = createRun(level), gate = run.mechanisms[0], p = run.player; run.started = true
    // The gate is almost closed, with the player's lower legs in the narrowing gap.
    gate.x = 700 + direction * 30
    Object.assign(p, { x: wall + direction * 14, y: 798, grounded: false, facing: -direction, vx: 0, vy: 0, anim: { ...p.anim, footwork: null } })
    let reversed = false, reopened = false
    for (let i = 0; i < 480; i++) {
      advance(run, 1)
      reversed ||= gate.safetyHold !== null
      reopened ||= gate.x === 700 + direction * 180
      assert.equal(bodyIntersects(p.x, p.y, mechanismShape(gate)), false)
      assert.equal(bodyIntersects(p.x, p.y, level.platforms[0]), false)
    }
    assert.ok(reversed); assert.ok(reopened)
    // Facing the bank can catch its ledge once the gate releases the legs.
    // The ordinary drop control must now work, with enough room to reach ground.
    for (let i = 0; i < 20; i++) stepRun(run, { ...NEUTRAL_INPUT, drop: true })
    advance(run, 120)
    assert.equal(p.grounded, true); assert.equal(p.y, 920, 'the player gets out of the pinch and regains footing')
    const start = p.x
    for (let i = 0; i < 90; i++) stepRun(run, { ...NEUTRAL_INPUT, move: direction })
    assert.ok((p.x - start) * direction > 30, 'the player can move away after release')
  })

  test(`horizontal gate ${flipX ? 'right' : 'left'} carries a player and a box with its moving collider`, () => {
    const level = fixture(flipX)
    level.entrance = { x: 740, y: 780 }
    level.props = [{ kind: 'box', x: 340, y: 920, size: 60 }, { kind: 'box', x: 830, y: 780, size: 40 }]
    const run = createRun(level), gate = run.mechanisms[0]; run.started = true
    for (let i = 0; i < 240; i++) {
      advance(run, 1)
      assert.ok(run.player.grounded)
      assert.ok(Math.abs(run.player.x - gate.x - 40) < .05)
      assert.ok(Math.abs(run.props[1].x - gate.x - 130) < .05)
      assert.ok(Math.abs(run.props[1].y - gate.y) < .05)
    }
    assert.equal(gate.x, 700 + direction * 180)
  })

  for (const passenger of ['player', 'box', 'ball']) for (const dt of [STEP, 1 / 60]) test(`horizontal gate ${flipX ? 'right' : 'left'} closes beneath its obstructed ${passenger} rider (${1 / dt} Hz)`, () => {
    const level = fixture(flipX)
    level.platforms = [{ x: flipX ? 730 : 820, y: 600, w: 30, h: 180 }]
    if (passenger !== 'player') level.props = [{ kind: passenger, x: 1200, y: 920, size: 40 }]
    const run = createRun(level), gate = run.mechanisms[0], p = run.player; run.started = true
    advance(run, 240)
    const offset = passenger === 'player' ? flipX ? 10 : 170 : flipX ? 50 : 130
    p.x = 450
    if (passenger === 'player') Object.assign(p, { x: gate.x + offset, y: gate.y, anim: { ...p.anim, footwork: null } })
    else Object.assign(run.props[0], { x: gate.x + offset, y: gate.y })
    let reversed = false
    for (let i = 0; i < 600; i++) {
      advance(run, 1, dt)
      reversed ||= gate.safetyHold !== null
      if (passenger === 'player') assert.equal(bodyIntersects(p.x, p.y, level.platforms[0]), false)
      else {
        const shape = passenger === 'box' ? boxShape(run.props[0]) : ballShape(run.props[0])
        for (const solid of [...run.terrain, mechanismShape(gate)]) assert.equal(polygonIntersects(polygonPoints(shape), solid, .03), false)
      }
    }
    assert.equal(reversed, false, 'a blocked carry does not trigger gate safety reversal')
    assert.equal(gate.x, 700)
    assert.equal(gate.safetyHold, null)
  })
}

// The gate retracts horizontally into a flush piece of floor. Opening exposes
// the gap and closing must never pull anyone standing on that floor into it.
function gatePassenger(flipX, kind, offset) {
  const level = fixture(flipX), edge = flipX ? 880 : 700, direction = flipX ? 1 : -1
  const x = edge + direction * offset, y = 780
  level.platforms = [{ x: flipX ? edge : edge - 300, y, w: 300, h: 80 }]
  if (kind === 'player') {
    level.entrance = { x, y }
    level.props = [{ kind: 'box', x: 340, y: 920, size: 60 }]
  } else if (kind === 'box' || kind === 'ball') {
    level.props = [{ kind, x, y, size: 60 }]
  } else {
    level.robots = [{ ...(kind === 'repulsor' ? { kind } : {}), x, y, left: 26, right: 1750 }]
  }
  const run = createRun(level), gate = run.mechanisms[0], bot = run.robots[0]
  run.started = true
  // Keep motors idle so the measurement includes only motion from the gate.
  if (kind === 'shovebot') bot.deactivated = true
  if (kind === 'repulsor') run.gadgets.disabled.set(bot, 12)
  return { run, gate, edge, direction, rider: kind === 'player' ? run.player : bot ?? run.props[0],
    release: () => { (kind === 'player' ? run.props[0] : run.player).x = 450 } }
}

for (const flipX of [false, true]) for (const kind of ['box', 'ball', 'player', 'shovebot', 'repulsor']) {
  test(`horizontal gate ${flipX ? 'right' : 'left'} slides under a ${kind} on fixed terrain`, () => {
    // Include an overhanging crate whose base extends onto the exposed gate.
    const { run, gate, rider, release } = gatePassenger(flipX, kind, kind === 'box' ? 6 : 90)
    const x = rider.x
    for (let i = 0; i < 280; i++) {
      if (i === 100) { assert.equal(gate.x, mechanismOpenPosition(gate.definition).x); release() }
      advance(run, 1, 1 / 60)
      assert.ok(Math.abs(rider.x - x) < .01, `step ${i}: ${rider.x} vs ${x}`)
      assert.ok(Math.abs(rider.y - gate.y) < .05)
    }
    assert.equal(gate.x, 700)
    assert.equal(gate.safetyHold, null)
  })

  test(`horizontal gate ${flipX ? 'right' : 'left'} carries a ${kind} until the floor takes over`, () => {
    const { run, gate, edge, direction, rider, release } = gatePassenger(flipX, kind, -90)
    const offset = rider.x - gate.x
    advance(run, 60)
    assert.ok(Math.abs(rider.x - gate.x - offset) < .05, 'riding the exposed part')
    advance(run, 140)
    const parked = rider.x
    assert.ok((parked - edge) * direction >= -.001 && Math.abs(parked - edge) <= 130 * STEP + .001,
      `handoff at ${parked}, expected ${edge}`)
    release()
    advance(run, 360)
    assert.equal(gate.x, 700)
    assert.ok(Math.abs(rider.x - parked) < .01, 'the gate must slide back out without the rider')
    assert.ok(Math.abs(rider.y - gate.y) < .05)
    if (rider.actor) assert.equal(rider.actor.x, rider.x)
  })
}

for (const flipX of [false, true]) test(`a crate balanced at the ${flipX ? 'right' : 'left'} bank stays there through a gate cycle`, () => {
  // Tiny contact corrections can put the middle of the resting edge just across the seam.
  for (const offset of [0, .0001, -130 * STEP]) {
    const { run, gate, edge, rider, release } = gatePassenger(flipX, 'box', offset)
    advance(run, 200)
    assert.equal(gate.x, mechanismOpenPosition(gate.definition).x)
    assert.ok(Math.abs(rider.x - edge) < .01, `opening at offset ${offset}: ${rider.x}`)
    release()
    advance(run, 370)
    assert.equal(gate.x, 700)
    assert.ok(Math.abs(rider.x - edge) < .01, `closing at offset ${offset}: ${rider.x}`)
  }
})

for (const kind of ['shovebot', 'repulsor']) test(`a powered ${kind} rides only the exposed gate during recovery`, () => {
  // Recovery keeps the drive at rest without disabling the bot's normal update.
  for (const offset of [-90, 90]) {
    const { run, gate, rider } = gatePassenger(true, kind, offset)
    if (offset > 0) gate.x = 840 // already beneath the parked bot
    run.gadgets.disabled.delete(rider)
    Object.assign(rider, { deactivated: false, phase: 'recover', time: 0 })
    const start = rider.x, x = gate.x
    advance(run, 32)
    assert.ok(gate.x > x)
    const expected = start + (offset < 0 ? gate.x - x : 0)
    assert.ok(Math.abs(rider.x - expected) < .05, `bot at ${rider.x}, expected ${expected}`)
  }
})

test('a horizontal gate carries cargo across the open part of a recessed floor', () => {
  const level = fixture(true)
  // The gate lies inside this platform's bounds, spanning a notch in its top.
  level.platforms = [{ x: 500, y: 780, w: 680, h: 120,
    polygon: [[0, 0], [200, 0], [200, 80], [380, 80], [380, 0], [680, 0], [680, 120], [0, 120]] }]
  level.props = [{ kind: 'box', x: 790, y: 780, size: 60 }, { kind: 'ball', x: 1020, y: 780, size: 60 }]
  const run = createRun(level), [box, ball] = run.props
  run.started = true
  advance(run, 200)
  assert.equal(run.mechanisms[0].x, 880)
  assert.ok(Math.abs(box.x - 880) < 1.1, `box stopped at ${box.x}`)
  assert.ok(Math.abs(ball.x - 1020) < .01)
})

test('the plate contact tolerance cannot pick up cargo on a slightly higher floor', () => {
  const level = fixture(true)
  level.platforms = [{ x: 880, y: 779, w: 300, h: 80 }]
  level.props = [{ kind: 'box', x: 930, y: 779, size: 60 }]
  const run = createRun(level)
  run.started = true
  advance(run, 200)
  assert.equal(run.mechanisms[0].x, 880)
  assert.ok(Math.abs(run.props[0].x - 930) < .01, `box moved to ${run.props[0].x}`)
})

test('an inverted crate on a fixed ceiling stays there when a gate slides overhead', () => {
  const level = fixture(true)
  level.platforms = [{ x: 880, y: 720, w: 300, h: 80 }]
  level.gravityPlates = [{ id: 'up', x: 500, y: 400, w: 800, h: 520, gravity: -1, power: 'always' }]
  level.props = [{ kind: 'box', x: 790, y: 860, size: 60 }, { kind: 'box', x: 1020, y: 860, size: 60 }]
  const run = createRun(level), [rider, parked] = run.props
  run.started = true
  advance(run, 200)
  assert.equal(run.mechanisms[0].x, 880)
  assert.ok(Math.abs(rider.x - 880) < 1.1, `crate stopped at ${rider.x}`)
  assert.ok(Math.abs(parked.x - 1020) < .01)
  assert.ok(Math.abs(parked.y - 860) < .05)
})

for (const kind of ['shovebot', 'repulsor']) test(`a gate can slide out from under a blocked ${kind}`, () => {
  const level = fixture(true), wall = { x: 860, y: 600, w: 30, h: 180 }
  level.platforms = [wall]
  level.robots = [{ ...(kind === 'repulsor' ? { kind } : {}), x: 790, y: 780, left: 26, right: 1750 }]
  const run = createRun(level), [bot] = run.robots
  run.started = true
  if (bot.actor) run.gadgets.disabled.set(bot, 12)
  else bot.deactivated = true
  for (let i = 0; i < 200; i++) {
    advance(run, 1)
    for (const shape of robotPlatforms(bot)) assert.ok(!polygonIntersects(polygonPoints(shape), wall, .001), `wall penetration at ${i}`)
  }
  assert.equal(run.mechanisms[0].x, 880)
  assert.ok(bot.x > 800 && bot.x < wall.x)
  advance(run, 120)
  assert.ok(Math.abs(bot.y - level.floor) < .05, `unsupported bot stopped at ${bot.y}`)
})

for (const kind of ['shovebot', 'box']) test(`a gate under a narrow gap cannot pick up a ${kind} supported on both sides`, () => {
  const level = fixture(true)
  level.platforms = [{ x: 880, y: 780, w: 80, h: 80 }, { x: 980, y: 780, w: 200, h: 80 }]
  if (kind === 'box') level.props = [{ kind, x: 970, y: 780, size: 60 }]
  else level.robots = [{ x: 970, y: 780, left: 26, right: 1750 }]
  const run = createRun(level), rider = run.robots[0] ?? run.props[0]
  run.started = true
  if (kind === 'shovebot') rider.deactivated = true
  advance(run, 200)
  assert.equal(run.mechanisms[0].x, 880)
  assert.ok(Math.abs(rider.x - 970) < .01, `the ${kind} moved to ${rider.x}`)
})

test('a repulsor can ride a gate after leaving a charging bay', () => {
  const { run, gate, rider } = gatePassenger(true, 'repulsor', -90)
  rider.awakening = { elapsed: AWAKENING_SECONDS, triggered: true }
  advance(run, 60)
  assert.ok(gate.x > 700 && Math.abs(rider.x - gate.x - 90) < .05)
})

test('mechanism import rejects invalid orientations and flips', () => {
  for (const change of [m => { m.orientation = 'diagonal' }, m => { m.flipX = 'yes' }, m => { delete m.orientation }]) {
    const level = fixture(false); change(level.mechanisms[0])
    assert.throws(() => parseLevel(level))
  }
})
