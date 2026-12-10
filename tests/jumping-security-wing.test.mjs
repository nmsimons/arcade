import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { parseLevel } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT } from '../src/games/jumping/model.ts'

// The Security wing is a containment block: one gantry floor divided into sections by blue checkpoint fields that a
// passed course switches off, and a response unit sleeps behind a blue and a red field at the far end. Since December
// 9, 2026 a plate at the entrance powers the wing: until the robot presses it, Lock Out I's door, the scanner and every
// checkpoint stay shut whatever has been passed.
const security = parseLevel(JSON.parse(readFileSync(new URL('../public/levels/jumping/Security.jump-level.json', import.meta.url), 'utf8')))
const field = (run, id) => run.forceFields.find(f => f.definition.id === id)
const step = (run, frames, input = NEUTRAL_INPUT) => { for (let i = 0; i < frames; i++) stepRun(run, input) }
const RIGHT = { ...NEUTRAL_INPUT, move: 1 }
const checkpoints = [2, 3, 4, 5, 6]
const LEFT = { ...NEUTRAL_INPUT, move: -1 }
const pressPlate = run => { run.triggers[0].active = true }

test('walking left from the entrance presses the plate that opens Lock Out I and the scanner', () => {
  const run = createRun(security)
  step(run, 2)
  assert.equal(run.switchStates.get('door-lock-out-i'), false, 'Lock Out I waits on the plate')
  assert.equal(field(run, 'scanner').active, true)
  step(run, 60 * 3, LEFT)
  step(run, 30)
  assert.equal(run.triggers[0].active, true, 'the plate latched on')
  assert.equal(run.switchStates.get('door-lock-out-i'), true, 'Lock Out I opens')
  assert.equal(field(run, 'scanner').active, false, 'the scanner switches off')
  assert.deepEqual(checkpoints.map(n => field(run, `checkpoint-${n}`).active), [true, true, true, true, true], 'the checkpoints still wait on courses')
})

test('passing a Security course clears the checkpoint to the next door, and only that one', () => {
  const run = createRun(security)
  pressPlate(run)
  step(run, 2)
  assert.deepEqual(checkpoints.map(n => field(run, `checkpoint-${n}`).active), [true, true, true, true, true])
  run.hub.grades.set(security.courseDoors[0].course, 'D')
  step(run, 2)
  assert.deepEqual(checkpoints.map(n => field(run, `checkpoint-${n}`).active), [false, true, true, true, true])
  assert.equal(run.switchStates.get('clear-1'), true, 'its clearance lamp lights')
  assert.equal(run.switchStates.get('clear-2'), false)
})

test('a live checkpoint stops the robot on the gantry and a cleared one lets it walk on to the next', () => {
  const run = createRun(security)
  const gate = n => field(run, `checkpoint-${n}`).definition
  pressPlate(run)
  run.player.x = security.courseDoors[0].x; run.player.y = security.courseDoors[0].y
  step(run, 60 * 6, RIGHT)
  assert.ok(run.player.grounded && run.player.x < gate(2).x, `held at checkpoint 2 (x ${run.player.x.toFixed(0)})`)
  run.hub.grades.set(security.courseDoors[0].course, 'D')
  step(run, 60 * 6, RIGHT)
  assert.ok(run.player.grounded && run.player.x > gate(2).x + gate(2).w && run.player.x < gate(3).x,
    `through 2, held at 3 (x ${run.player.x.toFixed(0)})`)
})

// The response unit sleeps in its bay behind a red containment field that keeps it and its shots in until Quarantine
// III, the last course, is passed; passing it switches the field off and lets the unit out to hunt the gantry.
const atLastDoor = passedLast => {
  const run = createRun(security)
  pressPlate(run)
  for (const door of security.courseDoors) if (passedLast || door !== security.courseDoors.at(-1)) run.hub.grades.set(door.course, 'A')
  const last = security.courseDoors.at(-1)
  run.player.x = last.x; run.player.y = last.y
  return { run, last, containment: field(run, 'bay-containment') }
}

test('until Quarantine III is passed, the response unit wakes but stays in its bay, its shots kept off the robot', () => {
  const { run, last, containment } = atLastDoor(false)
  let nearest = Infinity
  for (let i = 0; i < 120 * 20; i++) { stepRun(run, NEUTRAL_INPUT); nearest = Math.min(nearest, run.robots[0].x) }
  assert.equal(run.robots[0].awakening?.triggered, true, 'it saw the robot')
  assert.equal(containment.active, true, 'the containment field holds')
  assert.ok(nearest > containment.definition.x + containment.definition.w, `the unit stayed behind the field (nearest x ${nearest.toFixed(0)})`)
  assert.ok(Math.abs(run.player.x - last.x) < 60 && run.player.grounded, 'nothing reached the robot')
})

test('passing Quarantine III drops the containment field and lets the response unit out of its bay', () => {
  const { run, containment } = atLastDoor(true)
  step(run, 2)
  assert.equal(containment.active, false, 'the containment field is off')
  let nearest = Infinity
  for (let i = 0; i < 120 * 20; i++) { stepRun(run, NEUTRAL_INPUT); nearest = Math.min(nearest, run.robots[0].x) }
  assert.ok(nearest < containment.definition.x, `the unit left its bay (nearest x ${nearest.toFixed(0)})`)
})
