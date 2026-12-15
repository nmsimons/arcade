import { readFile } from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRun, stepRun } from '../src/games/jumping/challenge.ts'
import { arrivalLevel } from '../src/games/jumping/facility.ts'
import { parseLevel } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { propLoadsPlate } from '../src/games/jumping/propGeometry.ts'
import { readBuiltinLevel } from './helpers/jumping-builtin-levels.mjs'

const level = parseLevel(readBuiltinLevel('e00abd51-1ada-4a83-b78f-3daf9d2dfb33'))
const right = { move: 1 }, left = { move: -1 }, up = { climb: true }
const leap = { ...right, jump: true }, hop = { ...left, jump: true }
const recordings = JSON.parse(await readFile(new URL('fixtures/jumping-builtin-medal-runs.json', import.meta.url), 'utf8'))
const dispatchFirst = recordings.runs.find(run => run.level === level.id).trace

function play(run, ...steps) {
  for (const [frames, input] of steps) {
    const controls = { ...NEUTRAL_INPUT, ...input }
    for (let i = 0; i < frames && !run.finished; i++) stepRun(run, controls, STEP)
  }
}

function fresh() {
  const run = createRun(level)
  for (let i = 0; i < 240 && run.entrance; i++) stepRun(run, NEUTRAL_INPUT, STEP)
  assert.ok(!run.entrance)
  return run
}

function holds(prop, name) {
  const plate = level.triggers.find(t => t.name === name)
  return propLoadsPlate(prop, plate.x, plate.y, plate.w)
}

function delivered(run, grade) {
  assert.ok(holds(run.props[0], 'Capsule received'))
  assert.ok(holds(run.props[1], 'Receive'))
  assert.equal(run.finished, true)
  assert.equal(run.grade, grade)
}

test('walking drops into receiving, but the ladder leads back to both swings and the archive', () => {
  const run = fresh()
  play(run, [280, right])
  assert.equal(run.player.y, 1390)
  assert.ok(run.player.x < 1360 && !run.goalLit)
  play(run, [156, left], [524, up], [112, left], [50, {}])
  assert.equal(run.player.y, level.entrance.y)

  const transfer = level.triggers.findIndex(t => t.name === 'Traverse')
  assert.equal(level.triggers[transfer].behavior, 'pressure')
  const swings = new Set()
  let stopped = false, carried = false, coasted = 0
  for (const { frames, input } of dispatchFirst) {
    for (let i = 0; i < frames && !run.finished; i++) {
      const cradle = run.mechanisms[1].x, held = run.triggers[transfer].active
      play(run, [1, input])
      if (!held && !run.triggers[transfer].active && run.mechanisms[1].x !== cradle) coasted++
      if (run.player.climbing?.kind === 'rope') swings.add(run.player.climbing.index)
      const [mail, crate] = run.props
      if (mail.x > 1310 && mail.x < 1314 && Math.abs(mail.vx) < 1 && !run.goalLit) stopped = true
      if (crate.x > 2080 && crate.x < 2210 && Math.abs(crate.y - 1160) < 1) carried = true
    }
  }
  assert.equal(swings.size, 2)
  assert.ok(stopped, 'the capsule waits at the west field')
  assert.ok(carried, 'the cradle carries the crate over the sill')
  assert.equal(coasted, 0, 'the cradle moves only while Transfer is held')
  delivered(run, 'B')
})

test('moving the supply first leaves Send unpowered until the player stands in for the crate', () => {
  const run = fresh()
  // Swing to the pump bank and float the crate. Hold Transfer until the cradle is under it, drain,
  // hold Transfer again to carry it across, float it off, move the cradle clear and drain.
  play(run, [94, right], [100, leap], [10, right], [8, leap], [95, right], [66, left], [251, {}],
    [53, right], [85, leap], [53, right], [49, left], [594, {}], [12, right], [70, leap], [192, right], [82, {}],
    [64, left], [100, hop], [20, left], [1006, {}], [12, left], [70, hop], [165, left], [125, {}],
    [54, right], [85, leap], [52, right], [49, left], [375, {}], [12, right], [70, leap], [192, right], [285, {}])
  assert.ok(holds(run.props[1], 'Receive'))
  assert.equal(run.goalLit, false)

  // Swing to Dispatch, reverse onto the steel step, vault the capsule and push it down the chute.
  // Swing back, cross both catwalks and drop from the west one's end into the dry well.
  play(run, [26, right], [110, leap], [15, right], [100, leap], [50, left], [85, hop], [25, {}],
    [42, right], [105, leap], [8, right], [90, leap], [15, right], [303, left], [20, hop], [127, left],
    [12, hop], [38, left], [121, {}], [57, left], [100, hop], [20, left], [95, hop], [43, left],
    [38, { move: -125 / 410 }], [33, right], [4, { drop: true, descend: true, crouch: true }], [91, {}])
  assert.ok(run.props[0].x > 3000 && run.props[0].x < 3060, 'the east field catches the capsule')
  assert.equal(run.goalLit, false)

  // Step onto Send. The capsule clears the field before we climb out.
  play(run, [27, right], [184, {}])
  assert.ok(run.props[0].x < 3000)
  play(run, [51, left], [658, up], [87, left], [120, hop])
  assert.equal(run.goalLit, true)
  play(run, [30, left], [100, hop], [131, left], [135, {}], [448, right], [138, { ...right, ...up }])
  delivered(run, 'A')
})

test('passing Loopholes fills the final basin and gives access to Return Address', () => {
  const hall = parseLevel(readBuiltinLevel('facility-water'))
  const door = hall.courseDoors.find(d => d.course === level.id)
  const previous = hall.courseDoors.find(d => d.targets?.includes(door.id))
  const run = createRun(arrivalLevel(hall, { kind: 'door', id: previous.id }, true))
  run.hub.switched.add(door.id)
  for (const d of hall.courseDoors.slice(0, 5)) run.hub.grades.set(d.course, 'D')
  for (let i = 0; i < 1200 && !run.hub.departure; i++) {
    const x = run.player.x
    // Jump into the filling basin, pull out at the far bank, then press Up again at the door.
    stepRun(run, { ...NEUTRAL_INPUT, move: i >= 510 ? 1 : 0, jump: i >= 583 && i < 700,
      climb: (x > 5310 && x < 5440) || x > door.x - 10 }, STEP)
  }
  assert.equal(run.water.pools.at(-1).level, 100)
  assert.equal(run.hub.departure?.door.id, door.id)
})
