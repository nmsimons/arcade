import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { parseLevel } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT } from '../src/games/jumping/model.ts'

// The Security wing is a containment block: one gantry floor divided into sections by blue checkpoint fields that a
// passed course switches off, and a response unit sleeps behind a blue and a red field at the far end.
const security = parseLevel(JSON.parse(readFileSync(new URL('../public/levels/jumping/Security.jump-level.json', import.meta.url), 'utf8')))
const field = (run, id) => run.forceFields.find(f => f.definition.id === id)
const step = (run, frames, input = NEUTRAL_INPUT) => { for (let i = 0; i < frames; i++) stepRun(run, input) }
const RIGHT = { ...NEUTRAL_INPUT, move: 1 }
const checkpoints = [2, 3, 4, 5, 6]

test('passing a Security course clears the checkpoint to the next door, and only that one', () => {
  const run = createRun(security)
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
  run.player.x = security.courseDoors[0].x; run.player.y = security.courseDoors[0].y
  step(run, 60 * 6, RIGHT)
  assert.ok(run.player.grounded && run.player.x < gate(2).x, `held at checkpoint 2 (x ${run.player.x.toFixed(0)})`)
  run.hub.grades.set(security.courseDoors[0].course, 'D')
  step(run, 60 * 6, RIGHT)
  assert.ok(run.player.grounded && run.player.x > gate(2).x + gate(2).w && run.player.x < gate(3).x,
    `through 2, held at 3 (x ${run.player.x.toFixed(0)})`)
})

test('the response unit wakes and stays in its bay, its shots kept off the robot', () => {
  const run = createRun(security)
  for (const door of security.courseDoors) run.hub.grades.set(door.course, 'A')
  const last = security.courseDoors.at(-1), seal = field(run, 'bay-seal').definition
  run.player.x = last.x; run.player.y = last.y
  step(run, 120 * 20)
  const unit = run.robots[0]
  assert.equal(unit.awakening?.triggered, true, 'it saw the robot')
  assert.ok(unit.x > seal.x + seal.w, `the unit is still behind the seal (x ${unit.x.toFixed(0)})`)
  assert.ok(Math.abs(run.player.x - last.x) < 60 && run.player.grounded, 'nothing reached the robot')
})
