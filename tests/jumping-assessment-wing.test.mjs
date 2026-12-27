import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { parseLevel } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT } from '../src/games/jumping/model.ts'

const assessment = parseLevel(JSON.parse(readFileSync(new URL('../public/levels/jumping/Assessment.jump-level.json', import.meta.url), 'utf8')))

test('climb the tower from a fresh start and enter Ascent with Full Tilt unfinished', () => {
  const run = createRun(assessment)
  const ascent = assessment.courseDoors.find(door => door.id === 'dispatch-door')
  const [basement, first, second] = assessment.courseDoors.filter(door => door !== ascent).sort((a, b) => b.y - a.y)
  run.hub.switched.add(ascent.id)
  for (const door of [basement, first]) run.hub.grades.set(door.course, 'A')
  const step = (frames, move, input = {}) => {
    for (let i = 0; i < frames; i++) stepRun(run, { ...NEUTRAL_INPUT, move, ...input })
  }
  // Jump the basement gap and catch the rope to the second floor.
  step(78, 1)
  assert.ok(run.player.ropes.every(rope => !rope.definition.end))
  step(95, 1, { jump: true })
  step(130, 1)
  step(80, 1, { jump: true })
  step(430, 0, { climb: true })
  assert.equal(run.player.y, 1480)
  // The two ladders lead to the gallery. Walk left to the door and press Up.
  step(195, -1)
  step(30, 0)
  step(670, 0, { climb: true })
  step(36, 1)
  step(25, 0)
  step(560, 0, { climb: true })
  step(88, -1)
  step(25, 0)
  step(1, 0, { climb: true })
  assert.equal(run.hub.departure, null, 'two passes leave the gallery door shut')
  run.hub.grades.set(second.course, 'D')
  step(2, 0)
  step(1, 0, { climb: true })
  assert.equal(run.hub.departure?.door.id, 'dispatch-door')
})
