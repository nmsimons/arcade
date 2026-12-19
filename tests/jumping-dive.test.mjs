import assert from 'node:assert/strict'
import test from 'node:test'
import { rigViolations } from '../src/games/jumping/athleteLimits.ts'
import { presentedAthletePose } from '../src/games/jumping/athlete.ts'
import { advanceCharacterAnimation, setAnimationCadence } from '../src/games/jumping/characterAnimation.ts'
import { createGravityField, updateGravityField } from '../src/games/jumping/gravity.ts'
import { createJumpController } from '../src/games/jumping/input.ts'
import { createPlayer, NEUTRAL_INPUT, STEP, stepPlayer } from '../src/games/jumping/model.ts'

const down = { ...NEUTRAL_INPUT, descend: true, crouch: true, drop: true }
const ground = [{ x: -2000, y: 1500, w: 4000, h: 100 }]
const pool = createGravityField()
updateGravityField(pool, [{ id: 'water', x: -2000, y: 1500, w: 4000, h: 1000, effect: 'water', gravity: -1 }], new Map(), true)
const drop = (side = 1) => Object.assign(createPlayer(), { grounded: false, coyote: 0, facing: side })
const step = (p, input, wet = false) => stepPlayer(p, input, STEP, wet ? [] : ground, undefined, undefined, undefined, wet ? pool : undefined)
function handsFirst(p) {
  const pose = presentedAthletePose(p)
  assert.ok(pose.head[1] > pose.hip[1] + 19)
  for (const arm of [pose.frontArm, pose.backArm]) assert.ok(arm.end[1] > pose.head[1] + 5)
  for (const leg of [pose.frontLeg, pose.backLeg]) assert.ok(leg.end[1] < pose.hip[1] - 18)
}

test('only Down selects an airborne dive, including over water', () => {
  const controller = createJumpController()
  const pad = { index: 0, id: 'Dive', connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
  controller.sample([pad], 'playing', 0)
  pad.axes[1] = 1
  const stick = controller.sample([pad], 'playing', 16)
  for (const input of [NEUTRAL_INPUT, { ...NEUTRAL_INPUT, jump: true }, { ...NEUTRAL_INPUT, drop: true, detach: true }, stick]) {
    const p = drop()
    for (let i = 0; i < 175; i++) step(p, input, true)
    assert.equal(p.waterMotion, undefined)
    assert.equal(p.freeFall.amount, 1)
    if (input === stick) handsFirst(p)
    else {
      const pose = presentedAthletePose(p)
      assert.ok(Math.abs(pose.hip[1] - pose.shoulder[1]) < 2, 'ordinary belly-first fall')
    }
  }
})

for (const side of [-1, 1]) test('a dive carries into the swimming stroke without changing the trajectory, facing ' + side, () => {
  const p = drop(side), motor = drop(side), input = { ...down, move: side, swimVertical: 1 }
  setAnimationCadence(motor, 'off')
  let entered = false
  for (let i = 0; i < 290; i++) {
    step(p, input, true)
    step(motor, input, true)
    assert.deepEqual([p.x, p.y, p.vx, p.vy], [motor.x, motor.y, motor.vx, motor.vy])
    if (i === 175 || !entered && p.waterMotion) handsFirst(p)
    if (p.waterMotion) entered = true
    assert.ok(!p.dive?.roll)
  }
  assert.ok(entered && p.waterMotion.underwater)
  assert.equal(p.dive, undefined)
})

for (const move of [-1, 0, 1]) test('the dive tucks into a forward roll and gets up with unchanged controls, move ' + move, () => {
  const p = drop(move || 1), motor = drop(move || 1)
  setAnimationCadence(p, 'frame')
  setAnimationCadence(motor, 'off')
  let rolled = false, recovered = false, previousTilt
  for (let i = 0; i < 340; i++) {
    const input = { ...(p.grounded ? NEUTRAL_INPUT : down), move }
    step(p, input)
    step(motor, input)
    assert.deepEqual([p.x, p.y, p.vx, p.vy], [motor.x, motor.y, motor.vx, motor.vy])
    if (i % 2 === 0) continue
    advanceCharacterAnimation(p)
    assert.deepEqual(rigViolations(presentedAthletePose(p)), [], `frame ${i}`)
    if (i === 157) handsFirst(p)
    if (!p.grounded) continue
    const pose = presentedAthletePose(p)
    assert.ok(!p.anim.ragdoll)
    assert.ok(pose.head[1] < -6, 'helmet above the floor')
    if (p.dive?.roll) {
      const tilt = pose.headTilt ?? 0
      if (previousTilt !== undefined) {
        const delta = tilt - previousTilt
        assert.ok(Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) < .55, 'no extra head spin')
      }
      previousTilt = tilt
      if (pose.frontLeg.end[1] < pose.hip[1] - 6 && pose.head[0] < pose.hip[0] - 10) rolled = true
    } else if (rolled && pose.head[1] < -42) recovered = true
  }
  assert.ok(rolled && recovered)
})

test('a short drop, a released dive and a jump out of the roll', () => {
  const short = drop(), released = drop(), jumper = drop()
  short.y = 1200
  for (let i = 0; i < 210; i++) {
    step(short, down)
    assert.ok(!short.dive)
    step(released, i < 155 ? down : NEUTRAL_INPUT)
    if (i === 153) handsFirst(released)
    if (i >= 180) assert.ok(!released.dive)
    if (!jumper.grounded) step(jumper, down)
  }
  assert.ok(jumper.dive.roll)
  step(jumper, { ...NEUTRAL_INPUT, jump: true })
  assert.ok(jumper.vy < 0 && !jumper.grounded)
  assert.ok(!jumper.dive)
})

// Carry real incoming speed, even after the stick returns to neutral. Use the
// same approach for both landings so the only difference is the Down input.
function runningLanding(direction, dive, releaseY = Infinity) {
  const p = drop(direction)
  for (let i = 0; !p.grounded && i < 240; i++) step(p, { ...(dive ? down : NEUTRAL_INPUT), move: p.y < releaseY ? direction : 0 })
  assert.ok(p.grounded && p.vx * direction > 0)
  assert.equal(!!p.dive?.roll, dive)
  return p
}

for (const side of [-1, 1]) test('a rolling landing coasts farther and recovers sooner than a sprawl, direction ' + side, () => {
  const rolling = runningLanding(side, true, 1350), prone = runningLanding(side, false, 1350)
  const start = rolling.x, speed = Math.abs(rolling.vx)
  assert.equal(rolling.x, prone.x)
  assert.equal(rolling.vx, prone.vx)
  for (let i = 0; i < 12; i++) {
    step(rolling, NEUTRAL_INPUT)
    step(prone, NEUTRAL_INPUT)
    assert.ok(Math.abs(rolling.vx) <= speed)
  }
  assert.equal(rolling.freeFall, null)
  assert.ok(prone.freeFall && prone.freeFall.recovery > 0)
  assert.ok(rolling.vx * side > speed * .85)
  for (let i = 0; i < 50; i++) {
    step(rolling, NEUTRAL_INPUT)
    step(prone, NEUTRAL_INPUT)
  }
  assert.ok((rolling.x - start) * side > 2 * (prone.x - start) * side)
  assert.equal(rolling.vx, 0)
  assert.equal(rolling.dive, undefined)
})

test('holding Down carries the approach into a crouch without adding speed to a vertical dive', () => {
  const running = runningLanding(1, true), vertical = drop()
  const speed = running.vx, start = vertical.x
  for (let i = 0; i < 240; i++) {
    step(vertical, down)
    assert.equal(vertical.x, start)
    if (i < 10) step(running, { ...down, move: 1 })
  }
  assert.ok(vertical.grounded && vertical.crouching)
  assert.ok(running.crouching && running.vx > speed * .9 && running.vx <= speed)
  assert.equal(running.freeFall, null)
})

test('the boots come under a running diver before the ordinary steered get-up', () => {
  function uprightTick(dive) {
    const p = runningLanding(1, dive)
    for (let tick = 1; tick < 60; tick++) {
      step(p, { ...NEUTRAL_INPUT, move: 1 })
      const pose = presentedAthletePose(p)
      if (pose.hip[1] < -24 && pose.head[1] < -43 && Math.max(pose.frontLeg.end[1], pose.backLeg.end[1]) > -7) return tick
    }
    assert.fail('did not regain running stance')
  }
  assert.ok(uprightTick(true) < uprightTick(false))
})

test('a roll accepts braking and never restores speed lost to a wall or carries over a ledge', () => {
  const reverse = runningLanding(1, true), ordinary = runningLanding(1, false)
  for (let i = 0; i < 30; i++) {
    for (const p of [reverse, ordinary]) step(p, { ...NEUTRAL_INPUT, move: -1 })
    assert.equal(reverse.vx, ordinary.vx)
  }
  assert.ok(reverse.vx < 0)
  const blocked = runningLanding(1, true), wall = { x: blocked.x + 40, y: 1300, w: 30, h: 200 }
  for (let i = 0; i < 16; i++) stepPlayer(blocked, NEUTRAL_INPUT, STEP, [...ground, wall])
  assert.ok(blocked.x + 12 <= wall.x + .01)
  assert.equal(blocked.vx, 0)
  step(blocked, NEUTRAL_INPUT)
  assert.equal(blocked.vx, 0)
  const edge = runningLanding(1, true), ledge = [{ x: edge.x - 200, y: 1500, w: 230, h: 100 }]
  for (let i = 0; i < 16; i++) stepPlayer(edge, NEUTRAL_INPUT, STEP, ledge)
  assert.ok(!edge.grounded && edge.vx > 0)
  assert.equal(edge.dive, undefined)
})
