import test from 'node:test'
import assert from 'node:assert/strict'
import { createJumpController, createPlayKeys } from '../src/games/jumping/input.ts'
import { TUNING } from '../src/games/jumping/model.ts'

const walk = TUNING.walkSpeed / TUNING.runSpeed

test('directions, walk and crouch held as play begins carry in; Up, Jump and actions need a fresh press', () => {
  const keys = createPlayKeys()
  for (const code of ['KeyD', 'ShiftLeft', 'ArrowDown', 'KeyW', 'ArrowUp', 'Space', 'KeyE', 'KeyF', 'KeyQ', 'KeyX']) keys.track(code, true)
  assert.equal(keys.movement, 0, 'nothing acts before play begins')
  keys.begin()
  assert.equal(keys.movement, walk)
  assert.equal(keys.crouch, true)
  for (const code of ['KeyW', 'ArrowUp', 'Space', 'KeyE', 'KeyF', 'KeyQ', 'KeyX', 'ArrowDown']) assert.equal(keys.has(code), false, `${code} waits for a press`)
  keys.track('ShiftLeft', false)
  assert.equal(keys.movement, 1, 'letting Shift go runs')
  keys.track('KeyD', false); keys.release('KeyD')
  assert.equal(keys.movement, 0, 'letting go stops')
})

test('held keys survive a pause and a restart, and a press in play takes over from one carried in', () => {
  const keys = createPlayKeys()
  keys.begin(); keys.track('KeyD', true); keys.press('KeyD')
  keys.clear()
  assert.equal(keys.movement, 0, 'paused')
  keys.begin(); assert.equal(keys.movement, 1, 'resumed')
  keys.clear(); keys.begin(); assert.equal(keys.movement, 1, 'restarted')
  keys.track('ArrowLeft', true); keys.press('ArrowLeft')
  assert.equal(keys.movement, 0, 'both directions cancel')
  keys.track('KeyD', false); keys.release('KeyD')
  assert.equal(keys.movement, -1)
  // Let go while paused: nothing carries on.
  keys.clear(); keys.track('ArrowLeft', false); keys.begin()
  assert.equal(keys.movement, 0)
})

test('keys held as the window loses the keyboard are not trusted when play resumes', () => {
  const keys = createPlayKeys()
  keys.begin(); keys.track('KeyA', true); keys.press('KeyA')
  keys.forget(); keys.begin()
  assert.equal(keys.movement, 0)
  // Still held, it repeats once the window is back.
  keys.clear(); keys.track('KeyA', true); keys.begin()
  assert.equal(keys.movement, -1)
  // A Command shortcut hides keyups, but does not stop a run under way.
  keys.press('KeyA'); keys.forgetHeld()
  assert.equal(keys.movement, -1)
  keys.clear(); keys.begin()
  assert.equal(keys.movement, 0)
})

const newPad = (index = 0) => ({ index, id: 'held test', mapping: 'standard', connected: true, axes: [0, 0],
  buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) })
const press = (pad, button, pressed = true) => { pad.buttons[button] = { pressed, value: Number(pressed) } }

test('a stick or D-pad direction held through a pause or restart moves the robot on the first step', () => {
  for (const hold of [pad => { pad.axes = [1, 0] }, pad => press(pad, 15)]) {
    const controller = createJumpController(), pad = newPad(); let now = 0
    const sample = (screen, dialog) => controller.sample([pad], screen, now += 16, true, dialog)
    sample('playing'); hold(pad)
    assert.equal(sample('playing').move, 1)
    controller.reset()
    sample('paused', 'jumping-pause')
    controller.reset()
    assert.equal(sample('playing').move, 1, 'resumed')
    assert.equal(sample('playing').move, 1, 'and it goes on')
    controller.reset()
    assert.equal(sample('playing').move, 1, 'restarted in place')
    pad.axes = [0, 0]; press(pad, 15, false)
    assert.equal(sample('playing').move, 0)
  }
})

test('a held stick carries no Up, Down, Jump or action into play until it is level or released', () => {
  const controller = createJumpController(), pad = newPad(); let now = 0
  const sample = (screen, dialog) => controller.sample([pad], screen, now += 16, true, dialog)
  sample('paused', 'jumping-pause'); pad.axes = [.7, -.8]
  for (const button of [0, 1, 2, 3, 7, 12]) press(pad, button)
  sample('paused', 'jumping-pause'); controller.reset()
  const first = sample('playing')
  assert.ok(first.move > .5)
  for (const action of ['jump', 'climb', 'drop', 'descend', 'detach', 'interact', 'use', 'shove']) assert.equal(first[action], false, action)
  assert.equal(first.swimVertical, 0); assert.equal(first.aimY, 0)
  // Level, still running right, then up again: a deliberate Up, with no need to center the stick.
  for (const button of [0, 1, 2, 3, 7, 12]) press(pad, button, false)
  pad.axes = [.9, 0]; assert.equal(sample('playing').climb, false)
  pad.axes = [.7, -.8]; assert.equal(sample('playing').climb, true)
  // Held Down crouches, but does not let go of anything.
  sample('paused', 'jumping-pause'); pad.axes = [0, 1]; sample('paused', 'jumping-pause')
  const crouched = sample('playing')
  assert.deepEqual([crouched.crouch, crouched.drop, crouched.descend], [true, false, false])
})

test('a stick held while a controller connects or the window regains focus still has to be centered', () => {
  const controller = createJumpController(), pad = newPad()
  controller.sample([], 'playing', 0)
  pad.axes = [1, 0]
  assert.equal(controller.sample([pad], 'playing', 16).move, 0, 'connected mid-play')
  assert.equal(controller.sample([pad], 'playing', 32).move, 0)
  pad.axes = [0, 0]; controller.sample([pad], 'playing', 48); pad.axes = [1, 0]
  assert.equal(controller.sample([pad], 'playing', 64).move, 1)
  assert.equal(controller.sample([pad], 'playing', 80, false).move, 0, 'out of focus')
  assert.equal(controller.sample([pad], 'playing', 96).move, 0, 'back in focus')
})
