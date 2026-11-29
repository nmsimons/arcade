import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { parseLevel } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT } from '../src/games/jumping/model.ts'

// The Assessment wing is a tower. Its doors are all open, but the way up is earned: passing the basement and
// ground-floor courses together lets a tied rope drop to the ground floor, the climb to floor 2, and passing
// floor 2's lets the next rope drop.
const assessment = parseLevel(JSON.parse(readFileSync(new URL('../public/levels/jumping/Assessment.jump-level.json', import.meta.url), 'utf8')))
const course = name => assessment.courseDoors.find(door => door.id === name).course
const [spelunk, world, escapade] = ['6d8b4937-8eb9-489f-9990-569cd1f9e59f', 'door-world-i', '6972ec19-815b-4a4c-af22-d7ff641ab4fb'].map(course)
/** Which tied ropes have let go of their end. */
const dropped = run => run.player.ropes.map(rope => !rope.definition.end)
const settle = run => { for (let i = 0; i < 2; i++) stepRun(run, NEUTRAL_INPUT) }

test('every Assessment course door is open from the start; the dispatch door at the top waits on all four', () => {
  const courses = assessment.courseDoors.filter(door => !door.dispatch), dispatch = assessment.courseDoors.filter(door => door.dispatch)
  assert.equal(courses.length, 4)
  assert.ok(courses.every(door => door.power === undefined), 'no course door waits on another')
  assert.equal(dispatch.length, 1)
  assert.deepEqual([dispatch[0].power, dispatch[0].switchLogic], ['switched', 'and'])
  assert.ok(courses.every(door => door.targets?.includes(dispatch[0].id)), 'each course feeds it')
})

test('the tower’s ropes drop as its courses are passed', () => {
  const run = createRun(assessment)
  settle(run)
  assert.deepEqual(dropped(run), [false, false])
  run.hub.grades.set(spelunk, 'D'); settle(run)
  assert.deepEqual(dropped(run), [false, false], 'the basement alone is not enough')
  run.hub.grades.set(world, 'D'); settle(run)
  assert.deepEqual(dropped(run), [true, false], 'the basement and ground floor together drop the rope to floor 2')
  run.hub.grades.set(escapade, 'D'); settle(run)
  assert.deepEqual(dropped(run), [true, true])
})
