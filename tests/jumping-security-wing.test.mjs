import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { wiredDoorsOpen } from '../src/games/jumping/facility.ts'
import { parseLevel } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT } from '../src/games/jumping/model.ts'

const security = parseLevel(JSON.parse(readFileSync(new URL('../public/levels/jumping/Security.jump-level.json', import.meta.url), 'utf8')))
const step = (run, frames, input = NEUTRAL_INPUT) => { for (let i = 0; i < frames; i++) stepRun(run, input) }
const RIGHT = { ...NEUTRAL_INPUT, move: 1 }
const LEFT = { ...NEUTRAL_INPUT, move: -1 }
const UP = { ...NEUTRAL_INPUT, climb: true }

function fresh() {
  const run = createRun(security)
  run.hub.open = wiredDoorsOpen(security, { grade: () => null, complete: () => false })
  return run
}

function ride(frames) {
  const run = fresh()
  step(run, 260, RIGHT)
  step(run, frames)
  assert.ok(run.triggers[0].active && run.player.grounded)
  return run
}

test('every cell can be visited first, riding up to either side of each gallery', () => {
  const routes = [
    [0, 132, RIGHT], [0, 353, RIGHT],
    [325, 132, LEFT], [325, 96, RIGHT],
    [660, 132, LEFT], [660, 97, RIGHT],
  ]
  for (const [i, [rideTime, frames, direction]] of routes.entries()) {
    const run = rideTime ? ride(rideTime) : fresh()
    step(run, frames, direction)
    step(run, 55)
    step(run, 1, UP)
    assert.equal(run.hub.departure?.door.id, security.courseDoors[i].id)
  }
})

test('either ladder lets the player step off midway or climb to the top', () => {
  for (const [i, climb, walk] of [[2, 515, 44], [3, 520, 75], [4, 1050, 40], [5, 1050, 71]]) {
    const run = fresh()
    const west = i % 2 === 0
    step(run, west ? 96 : 422, RIGHT)
    step(run, west ? 30 : 50)
    step(run, climb, UP)
    step(run, walk, west ? RIGHT : LEFT)
    step(run, 55)
    step(run, 1, UP)
    assert.equal(run.hub.departure?.door.id, security.courseDoors[i].id)
  }
})

test('the lift waits for the rider to return and serves either concourse exit', () => {
  for (const [i, direction] of [LEFT, RIGHT].entries()) {
    const run = ride(660)
    step(run, 97, RIGHT)
    step(run, 360)
    assert.equal(run.triggers[0].active, false)
    step(run, 96, LEFT)
    step(run, 980)
    assert.equal(run.player.y, 1060)
    step(run, 260, direction)
    step(run, 55)
    step(run, 1, UP)
    assert.equal(run.hub.departure?.door.id, security.bulkheads[i].id)
    assert.equal(run.hub.departure?.door.to, 'facility-concourse')
  }
})

test('leave the lift upstairs, climb down to the middle gallery and recover from a shaft fall', () => {
  const run = ride(660)
  step(run, 166, RIGHT)
  step(run, 50)
  step(run, 400, { ...NEUTRAL_INPUT, descend: true })
  step(run, 151, LEFT)
  step(run, 200)
  assert.equal(run.player.y, security.floor)
  step(run, 252, LEFT)
  step(run, 55)
  step(run, 1, UP)
  assert.equal(run.hub.departure?.door.id, 'security-to-concourse')
})

test('each Security pass turns on just its own overhead spotlight', () => {
  const doors = security.courseDoors
  const spots = doors.map(door => security.lighting.lights.find(light =>
    Math.abs(light.x - door.x) <= 10 && light.y < door.y && door.y - light.y <= 350))
  for (const passed of [null, ...doors]) {
    const run = fresh()
    if (passed) run.hub.grades.set(passed.course, 'D')
    step(run, 2)
    for (const [i, door] of doors.entries()) {
      assert.equal(spots[i]?.power, 'switched', door.id)
      assert.equal(run.switchStates.get(spots[i].id), door === passed, door.id)
    }
  }
})

test('the side fields stay on and the hub stays unguarded after Quarantine III', () => {
  const run = fresh()
  const door = security.courseDoors.find(d => d.id === 'door-quarantine-iii')
  for (const passed of [false, true]) {
    if (passed) run.hub.grades.set(door.course, 'D')
    step(run, 2)
    assert.equal(run.robots.length, 0)
    assert.equal(run.forceFields.length, 8)
    assert.ok(run.forceFields.every(field => field.active))
  }
})
