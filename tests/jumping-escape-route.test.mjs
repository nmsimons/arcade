import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { readBuiltinLevel } from './helpers/jumping-builtin-levels.mjs'
import { parseLevel } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { resolveSwitchStates } from '../src/games/jumping/switchPower.ts'
import { areaComplete } from '../src/games/jumping/hub.ts'

// The escape route after the dispatch door (docs/jumping-facility.md): untimed levels whose challenge is physical.
const ID = { ascentI: '5d45678a-5104-43be-9647-2a2bbd6ff932', ascentII: 'd52a327a-3f29-4c04-b501-3ee77d6e2e42',
  exitI: '13b9b9d7-7937-4989-bc03-21238e7e58f2', exitII: 'b42dcd81-427a-4c2b-9c9b-a231874bef5b' }
const level = id => parseLevel(readBuiltinLevel(id))
const area = file => parseLevel(JSON.parse(readFileSync(new URL(`../public/levels/jumping/${file}`, import.meta.url), 'utf8')))

test('the dispatch door stands at the top of the Assessment tower and opens once its four courses are passed', () => {
  const assessment = area('Assessment.jump-level.json'), concourse = area('Concourse.jump-level.json')
  assert.deepEqual(concourse.courseDoors.filter(door => door.dispatch), [], 'the concourse no longer holds it')
  const dispatch = assessment.courseDoors.find(door => door.dispatch), courses = assessment.courseDoors.filter(door => !door.dispatch)
  assert.equal(dispatch.course, ID.ascentI, 'it leads to Ascent I, the final course')
  const top = assessment.platforms.find(platform => platform.name === 'Dispatch gallery')
  assert.ok(top && dispatch.y === top.y && dispatch.x > top.x && dispatch.x < top.x + top.w, 'on the gallery at the top')
  assert.ok(assessment.platforms.every(platform => platform.y >= top.y), 'nothing in the tower stands higher')
  assert.ok(assessment.climbables.ladders.some(ladder => ladder.top <= top.y && ladder.bottom > top.y && ladder.x > top.x && ladder.x < top.x + top.w),
    'a ladder climbs to it')
  assert.equal(courses.length, 4)
  for (let mask = 0; mask < 16; mask++) {
    const passed = new Set(courses.filter((_, bit) => mask & (1 << bit)).map(door => door.course))
    const records = { grade: course => passed.has(course) ? 'C' : null, complete: () => false }
    const states = resolveSwitchStates(assessment, [], [], records)
    assert.equal(states.get(dispatch.id), mask === 15, `courses passed ${mask.toString(2).padStart(4, '0')}`)
    assert.equal(states.get('lamp-dispatch'), mask === 15, 'its spotlight comes on with it')
    // The way out is not one of the wing's courses: the wing is complete without it.
    assert.equal(areaComplete(assessment, records.grade), mask === 15)
  }
})

test('the escape levels after Ascent I carry no course equipment: untimed, with no coins, coin switches, clocks or time pickups', () => {
  for (const id of [ID.ascentII, ID.exitI, ID.exitII]) {
    const escape = level(id)
    assert.equal(escape.timing, 'untimed', escape.name)
    assert.deepEqual(escape.pickups ?? [], [], `${escape.name} has no pickups`)
    assert.deepEqual((escape.triggers ?? []).filter(plate => plate.mode === 'coins'), [], `${escape.name} has no coin switches`)
    assert.deepEqual(escape.timers ?? [], [], `${escape.name} has no wall clocks`)
  }
  assert.notEqual(level(ID.ascentI).timing, 'untimed', 'Ascent I stays the final timed course')
})

test('Ascent II: the flood seals the exit at its sill, and only then opens the hatch over the drain, which lowers the water to just below the sill', () => {
  const ascent = level(ID.ascentII), sill = ascent.floatSwitches.findIndex(float => float.id === 'exit-sill')
  const drain = ascent.triggers.findIndex(plate => plate.name === 'Drain'), pool = ascent.gravityPlates.find(plate => plate.effect === 'water').id
  assert.ok(sill >= 0 && drain >= 0)
  for (const flooded of [false, true]) for (const pressed of [false, true]) {
    const floats = ascent.floatSwitches.map((_, index) => ({ active: index === sill && flooded }))
    const plates = ascent.triggers.map((_, index) => ({ active: index === drain && pressed }))
    const states = resolveSwitchStates(ascent, plates, floats)
    const what = `flooded ${flooded}, drain ${pressed}`
    assert.equal(states.get('exit'), !flooded, `the exit is open while its sill is dry (${what})`)
    assert.equal(states.get('drain-hatch'), flooded || pressed, `the hatch opens with the flood and stays open once drained (${what})`)
    assert.equal(states.get(`${pool}:fill`), !pressed, `the shaft fills until the drain is pressed (${what})`)
    // The robot needs the water to climb, so the drain stops once the sill is dry rather than emptying the shaft.
    assert.equal(states.get(`${pool}:drain`), pressed && flooded, `the drain runs only while the sill is flooded (${what})`)
  }
})

test('Ascent II: left alone, the water rises to the sill, seals the exit and opens the drain hatch', () => {
  const run = createRun(level(ID.ascentII)), hatch = run.mechanisms.find(m => m.definition.id === 'drain-hatch')
  const shut = hatch.y
  let sealed = null
  for (let frame = 1; frame <= 120 * 70 && sealed === null; frame++) {
    stepRun(run, NEUTRAL_INPUT)
    if (!run.goalLit) sealed = frame / 120
    else assert.equal(hatch.y, shut, 'the hatch stays shut until the flood reaches the sill')
  }
  // The flood is the level's deadline: about as long as the old D grade's 50 seconds.
  assert.ok(sealed !== null && sealed > 40 && sealed < 55, `the exit seals at ${sealed?.toFixed(1)} s`)
  for (let frame = 0; frame < 240; frame++) stepRun(run, NEUTRAL_INPUT)
  assert.equal(hatch.y, shut - hatch.definition.h, 'the hatch has risen clear of the alcove')
})

test('Exit I: the exit needs the pocket toggle, the floor toggle and the ball on its plate, each shown by its lamp', () => {
  const exit = level(ID.exitI), names = ['Pocket', 'Floor', 'Ball plate'], lamps = ['lamp-pocket', 'lamp-floor', 'lamp-ball']
  const index = names.map(name => exit.triggers.findIndex(plate => plate.name === name))
  assert.ok(index.every(i => i >= 0))
  assert.deepEqual(index.map(i => [exit.triggers[i].behavior, exit.triggers[i].facing]), [['toggle', 'left'], ['toggle', 'left'], [undefined, undefined]],
    'the two switches are toggles on walls; the ball holds its plate down')
  for (let mask = 0; mask < 8; mask++) {
    const plates = exit.triggers.map((_, i) => ({ active: index.some((at, bit) => at === i && mask & (1 << bit)) }))
    const states = resolveSwitchStates(exit, plates)
    assert.equal(states.get(exit.goal.id), mask === 7, `mask ${mask}`)
    assert.deepEqual(lamps.map(id => states.get(id)), [0, 1, 2].map(bit => !!(mask & (1 << bit))), `lamps for mask ${mask}`)
  }
})

// Completion routes recorded from a fresh start with normal controls (tests/fixtures/jumping-escape-completions.json).
const completions = JSON.parse(readFileSync(new URL('./fixtures/jumping-escape-completions.json', import.meta.url), 'utf8'))
for (const recording of completions.runs) test(`the recorded ${recording.route} route completes ${level(recording.level).name}`, () => {
  const run = createRun(level(recording.level)), seen = { sealed: false, drained: false, hatch: false }
  const hatch = run.mechanisms.find(m => m.definition.id === 'drain-hatch'), shut = hatch?.y
  const drain = run.level.triggers.findIndex(plate => plate.name === 'Drain')
  for (const { frames, input } of recording.trace) for (let i = 0; i < frames && !run.finished; i++) {
    stepRun(run, { ...NEUTRAL_INPUT, ...input }, STEP)
    seen.sealed ||= !run.goalLit; seen.hatch ||= !!hatch && hatch.y < shut; seen.drained ||= drain >= 0 && run.triggers[drain].active
  }
  assert.equal(run.finished, true, recording.note)
  if (recording.route === 'climb') assert.deepEqual(seen, { sealed: false, drained: false, hatch: false }, 'out before the flood reaches the sill')
  if (recording.route === 'flood') assert.deepEqual(seen, { sealed: true, drained: true, hatch: true }, 'sealed, drained through the opened hatch, then out')
})

test('Exit I: left alone, the Repulsorbot never works the Floor toggle on its wall', () => {
  // On the floor, the old latching plate was pressed by the bot about 48 seconds in, so a patient player could skip it.
  const exit = level(ID.exitI), floor = exit.triggers.findIndex(plate => plate.name === 'Floor')
  const run = createRun(exit)
  for (let frame = 0; frame < 120 * 90; frame++) {
    stepRun(run, NEUTRAL_INPUT)
    if (frame === 120) Object.assign(run.player, { x: 2800, y: 960 }) // waiting on the button rock, out of its reach
    assert.equal(run.triggers[floor].active, false, `at ${(frame / 120).toFixed(1)} s`)
  }
})
