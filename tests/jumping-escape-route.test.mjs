import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { createRun as createRawRun } from '../src/games/jumping/challenge.ts'
import { readBuiltinLevel } from './helpers/jumping-builtin-levels.mjs'
import { parseLevel } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { resolveSwitchStates } from '../src/games/jumping/switchPower.ts'
import { areaComplete } from '../src/games/jumping/hub.ts'

// The escape route after the dispatch door (docs/jumping-facility.md): untimed levels whose challenge is physical.
const ID = { ascent: '5d45678a-5104-43be-9647-2a2bbd6ff932', ascentII: 'd52a327a-3f29-4c04-b501-3ee77d6e2e42',
  exitI: '13b9b9d7-7937-4989-bc03-21238e7e58f2', exitII: 'b42dcd81-427a-4c2b-9c9b-a231874bef5b' }
const level = id => parseLevel(readBuiltinLevel(id))
const area = file => parseLevel(JSON.parse(readFileSync(new URL(`../public/levels/jumping/${file}`, import.meta.url), 'utf8')))

test('the door to Ascent stands at the top of the Assessment tower and opens once Full Tilt, the course below it, is passed', () => {
  const assessment = area('Assessment.jump-level.json'), concourse = area('Concourse.jump-level.json')
  // The facility has no dispatch door: Ascent is Assessment’s last course, and its hatch the way out.
  assert.deepEqual([...assessment.courseDoors, ...concourse.courseDoors].filter(door => door.dispatch), [])
  const door = assessment.courseDoors.find(door => door.course === ID.ascent), courses = assessment.courseDoors.filter(other => other !== door)
  const top = assessment.platforms.find(platform => platform.name === 'Ascent gallery')
  assert.ok(top && door.y === top.y && door.x > top.x && door.x < top.x + top.w, 'on the gallery at the top')
  assert.ok(assessment.platforms.every(platform => platform.y >= top.y), 'nothing in the tower stands higher')
  assert.ok(assessment.climbables.ladders.some(ladder => ladder.top <= top.y && ladder.bottom > top.y && ladder.x > top.x && ladder.x < top.x + top.w),
    'a ladder climbs to it')
  assert.equal(courses.length, 4)
  const fullTilt = assessment.courseDoors.find(other => other.targets?.includes(door.id))
  assert.deepEqual(assessment.courseDoors.filter(other => other.targets?.includes(door.id)), [fullTilt], 'one door opens it')
  assert.equal(level(fullTilt.course).name, 'Full Tilt')
  for (let mask = 0; mask < 32; mask++) {
    const passed = new Set([...courses, door].filter((_, bit) => mask & (1 << bit)).map(door => door.course))
    const records = { grade: course => passed.has(course) ? 'C' : null, complete: () => false }
    // The tower's doors open in a chain (tests/jumping-assessment-wing.test.mjs); Full Tilt, on floor 3, opens this one.
    const states = resolveSwitchStates(assessment, [], [], records), below = passed.has(fullTilt.course)
    assert.equal(states.get(door.id), below, `courses passed ${mask.toString(2).padStart(5, '0')}`)
    assert.equal(states.get('lamp-dispatch'), below, 'its spotlight comes on with it')
    // Ascent is one of the wing's courses: the wing is complete with it.
    assert.equal(areaComplete(assessment, records.grade), mask === 31)
  }
})

test('Ascent: its exit door goes back to Assessment, and the maintenance hatch at the top of its ladder leads into Ascent II', () => {
  const ascent = level(ID.ascent)
  assert.equal(ascent.name, 'Ascent')
  assert.equal(ascent.goal.leadsTo, undefined, 'the exit door goes back where the robot came from')
  const hatches = ascent.climbables.ladders.filter(ladder => ladder.hatch)
  assert.deepEqual(hatches.map(ladder => ladder.hatch), [{ leadsTo: { level: ID.ascentII } }])
  // Both ways out wait behind the force field the 40-coin switch drops.
  const field = ascent.forceFields.find(field => field.power === 'switched'), counter = ascent.triggers.find(plate => plate.targets?.includes(field.id))
  assert.deepEqual([counter.mode, counter.threshold, field.switchReversed], ['coins', 40, true])
  assert.ok(ascent.goal.x < field.x && hatches[0].x < field.x, 'the exit door and the ladder are on the far side of the field')
  for (const coins of [39, 40]) {
    const run = createRun(ascent)
    run.coinsCollected = coins; stepRun(run, NEUTRAL_INPUT)
    assert.equal(run.forceFields.find(state => state.definition === field).active, coins < 40, `${coins} coins`)
  }
})

test('Ascent II: the robot climbs up out of a floor hatch, as it left Ascent', () => {
  const ascent = level(ID.ascentII)
  assert.equal(ascent.entrance.kind, 'hatch')
  const run = createRun(ascent)
  assert.deepEqual([run.player.x, run.player.y], [ascent.entrance.x, ascent.entrance.y])
})

// From Ascent's exit chamber, past the force field: up onto the steel slab, up the ladder and through the hatch. The
// exit door along the floor stays shut.
const chamber = () => parseLevel({ ...readBuiltinLevel(ID.ascent), entrance: { x: 250, y: 825 } })
const play = (run, steps) => { for (const [frames, input, until] of steps) for (let i = 0; i < frames && !run.finished && !until?.(run.player); i++) stepRun(run, { ...NEUTRAL_INPUT, ...input }, STEP) }
test('Ascent: from its exit chamber, the robot climbs through the hatch to Ascent II; the exit door beside it stays shut', () => {
  const up = createRun(chamber())
  play(up, [[300, { move: -1 }, p => p.x <= 95], [30, {}], [24, { move: 1, jump: true }], [300, { move: 1, climb: true }, p => p.grounded],
    [200, { move: 1 }, p => p.x >= 280], [100, { move: .3 }, p => p.x >= 293], [1200, { climb: true }]])
  assert.equal(up.finished, true)
  assert.equal(up.exit.hatch?.ladder, 0)
  // The exit door is switched, and nothing switches it (with a boarded door beside it, December 3, 2026): the
  // hatch is the only way out.
  assert.equal(readBuiltinLevel(ID.ascent).goal.power, 'switched')
  const out = createRun(chamber())
  play(out, [[400, { move: -.3 }, p => p.x <= 178], [60, {}], [300, { climb: true }]])
  assert.equal(out.finished, false)
})

test('the escape levels after Ascent carry no course equipment: untimed, with no coins, coin switches, clocks or time pickups', () => {
  for (const id of [ID.ascentII, ID.exitI, ID.exitII]) {
    const escape = level(id)
    assert.equal(escape.timing, 'untimed', escape.name)
    assert.deepEqual(escape.pickups ?? [], [], `${escape.name} has no pickups`)
    assert.deepEqual((escape.triggers ?? []).filter(plate => plate.mode === 'coins'), [], `${escape.name} has no coin switches`)
    assert.deepEqual(escape.timers ?? [], [], `${escape.name} has no wall clocks`)
  }
  assert.notEqual(level(ID.ascent).timing, 'untimed', 'Ascent stays the final timed course')
})

test('Ascent II: the flood seals the exit at its sill, and the Drain plate runs the drain only while it is held', () => {
  const ascent = level(ID.ascentII), sill = ascent.floatSwitches.findIndex(float => float.id === 'exit-sill')
  const drain = ascent.triggers.findIndex(plate => plate.name === 'Drain'), pool = ascent.gravityPlates.find(plate => plate.effect === 'water').id
  assert.ok(sill >= 0 && drain >= 0)
  assert.equal(ascent.triggers[drain].behavior, 'pressure', 'a pressure plate: letting go stops the drain')
  for (const flooded of [false, true]) for (const pressed of [false, true]) {
    const floats = ascent.floatSwitches.map((_, index) => ({ active: index === sill && flooded }))
    const plates = ascent.triggers.map((_, index) => ({ active: index === drain && pressed }))
    const states = resolveSwitchStates(ascent, plates, floats)
    const what = `flooded ${flooded}, drain ${pressed}`
    assert.equal(states.get('exit'), !flooded, `the exit is open while its sill is dry (${what})`)
    assert.equal(states.get(`${pool}:fill`), !pressed, `the shaft fills unless the drain is held (${what})`)
    assert.equal(states.get(`${pool}:drain`), pressed, `the drain runs while it is held (${what})`)
  }
})

test('Ascent II: left alone, the water rises to the sill and seals the exit', () => {
  const run = createRun(level(ID.ascentII))
  let sealed = null
  for (let frame = 1; frame <= 120 * 70 && sealed === null; frame++) {
    stepRun(run, NEUTRAL_INPUT)
    if (!run.goalLit) sealed = frame / 120
  }
  // The flood is the level's deadline: about as long as the old D grade's 50 seconds.
  assert.ok(sealed !== null && sealed > 40 && sealed < 55, `the exit seals at ${sealed?.toFixed(1)} s`)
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
for (const recording of completions.runs) test(`the recorded ${recording.route} route ${recording.route === 'drain' ? 'drains and refills' : 'completes'} ${level(recording.level).name}`, () => {
  // A recording downloaded from a playtest (inputRecording.ts) starts at the entrance; the scripted ones just after it.
  const run = recording.start === 'entrance' ? createRawRun(level(recording.level)) : createRun(level(recording.level))
  const seen = { sealed: false, emptied: false, refilling: false }
  const drain = run.level.triggers.findIndex(plate => plate.name === 'Drain'), pool = run.water.pools[0]
  for (const { frames, input } of recording.trace) for (let i = 0; i < frames && !run.finished; i++) {
    stepRun(run, { ...NEUTRAL_INPUT, ...input }, STEP)
    seen.sealed ||= run.started && !run.goalLit
    if (pool && drain >= 0 && run.triggers[drain].active && pool.level <= pool.definition.waterMinLevel + .01) seen.emptied = true
    if (seen.emptied && !run.triggers[drain].active && pool.level > pool.definition.waterMinLevel + 5) seen.refilling = true
  }
  if (recording.route === 'drain') {
    // Holding Drain empties the shaft; letting go starts the flood again from the floor.
    assert.deepEqual(seen, { sealed: true, emptied: true, refilling: true }, recording.note)
    return
  }
  assert.equal(run.finished, true, recording.note)
  // A downloaded recording also says where play ended; its replay must end exactly there.
  if (recording.player) assert.deepEqual({ x: run.player.x, y: run.player.y }, recording.player, 'the replay ends where play did')
  if (recording.route === 'climb') assert.equal(seen.sealed, false, 'out before the flood reaches the sill')
  // Draining early buys time: the water rises again from the floor, and the robot climbs out ahead of it.
  // The recovery: sealed, drained, and out ahead of the refill.
  if (recording.route === 'recovery') assert.deepEqual(seen, { sealed: true, emptied: true, refilling: true }, 'sealed, drained, then out ahead of the refill')
  if (recording.route === 'drain-and-climb') assert.deepEqual(seen, { sealed: false, emptied: true, refilling: true }, 'drained, then out before the refill reaches the sill')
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
