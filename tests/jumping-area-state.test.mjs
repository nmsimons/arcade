import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRun, settleRun, stepRun } from '../src/games/jumping/challenge.ts'
import { AREA_STATE_KEY, captureAreaState, keepsState, levelFingerprint, podsLeft, readAreaState, readAreaStates, restoreAreaState, trackAreaProps, writeAreaState } from '../src/games/jumping/areaState.ts'
import { blankTrial, parseLevel, prepareLevelRopes } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT } from '../src/games/jumping/model.ts'
import { createForceField } from '../src/games/jumping/forceField.ts'
import { setPropCarried } from '../src/games/jumping/propPhysics.ts'
import { arrivalLevel } from '../src/games/jumping/facility.ts'
import { readBuiltinLevel } from './helpers/jumping-builtin-levels.mjs'

const builtIn = file => parseLevel(JSON.parse(readFileSync(new URL(`../public/levels/jumping/${file}`, import.meta.url), 'utf8')))
const concourse = builtIn('Concourse.jump-level.json'), orientation = builtIn('Orientation.jump-level.json'), exit = parseLevel(readBuiltinLevel('b42dcd81-427a-4c2b-9c9b-a231874bef5b')) // Exit II
/** A fresh run that keeps its state, as the game prepares one. */
const fresh = level => { const run = createRun(level); trackAreaProps(run); return run }
const storage = () => { const values = new Map(); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) } }

test('untimed levels keep their state; timed courses do not', () => {
  assert.deepEqual([concourse, orientation, exit].map(keepsState), [true, true, true])
  assert.equal(keepsState({ ...blankTrial() }), false)
})

test('a place’s props, float switch and water come back as they were left', () => {
  const run = fresh(concourse), fingerprint = levelFingerprint(concourse)
  // The concourse's lift carries its ball up the column on its own.
  for (let i = 0; i < 480; i++) stepRun(run, NEUTRAL_INPUT)
  const pool = run.water.pools[0]
  pool.level = 40
  const left = captureAreaState(run, fingerprint)
  const ball = concourse.props[1]
  assert.ok(Math.hypot(left.props[1].x - ball.x, left.props[1].y - ball.y) > 20, 'the lift moved the ball')

  const again = fresh(concourse)
  assert.equal(restoreAreaState(again, left), true)
  assert.deepEqual(captureAreaState(again, fingerprint), left)
  const restored = again.water.pools[0]
  assert.equal(restored.region.h, restored.definition.h * .4)
  assert.equal(restored.region.y, restored.definition.y + restored.definition.h * .6)
  // The restored world steps on from there.
  for (let i = 0; i < 120; i++) stepRun(again, NEUTRAL_INPUT)
  assert.ok(again.props.every(prop => Number.isFinite(prop.x) && Number.isFinite(prop.y)))
})

test('a restored pool is drawn at its saved waterline, not rising from the authored one', () => {
  // The Puzzles pump hall's basins start nearly empty and fill once their courses are passed; a full basin
  // held there by its pump never changes level again, so nothing else would move its drawn surface.
  const puzzles = builtIn('Puzzles.jump-level.json'), fingerprint = levelFingerprint(puzzles)
  const left = { ...captureAreaState(fresh(puzzles), fingerprint), water: puzzles.gravityPlates.filter(p => p.effect === 'water').map(() => 100) }
  const again = fresh(puzzles)
  assert.equal(restoreAreaState(again, left), true)
  const surfaces = again.waterSurface.surfaces.map(surface => surface.y).sort((a, b) => a - b)
  assert.deepEqual(surfaces, again.water.pools.map(pool => pool.region.y).sort((a, b) => a - b))
})

test('mechanisms and switches come back, with what they drive derived again', () => {
  const run = fresh(exit), fingerprint = levelFingerprint(exit)
  // A plate held down drives its targets, and its mechanisms move partway.
  run.triggers[0].active = true; run.triggers[0].held = 1; run.triggers[0].pressed = true
  settleRun(run)
  run.mechanisms.forEach((mechanism, i) => { mechanism.x += i; mechanism.direction = 1 })
  const left = captureAreaState(run, fingerprint)
  const again = fresh(exit)
  assert.equal(restoreAreaState(again, left), true)
  assert.deepEqual(captureAreaState(again, fingerprint), left)
  assert.deepEqual([...again.switchStates], [...run.switchStates])
  assert.deepEqual(again.mechanisms.map(m => m.active), run.mechanisms.map(m => m.active))
  assert.equal(again.goalLit, run.goalLit)
})

test('a carried tool keeps its place in the saved order and stays behind at the robot’s feet', () => {
  const run = fresh(orientation), fingerprint = levelFingerprint(orientation)
  const tool = run.props[6]
  assert.equal(tool.gadget, 'emp')
  setPropCarried(run, tool, true); run.gadgets.held = tool
  assert.equal(run.props.length, orientation.props.length - 1, 'a carried tool leaves the props')
  const carried = captureAreaState(run, fingerprint)
  assert.equal(carried.props.length, orientation.props.length)
  assert.deepEqual(carried.props[6], { x: run.player.x, y: run.player.y, angle: 0 })
  assert.deepEqual(carried.props[7], { x: run.props[6].x, y: run.props[6].y, angle: run.props[6].angle }, 'the props after it keep their places')
  // Dropping it puts it back at the end of the props; the saved order is still the authored one.
  setPropCarried(run, tool, false); run.gadgets.held = null
  Object.assign(tool, { x: 1234, y: 567 })
  assert.equal(run.props.at(-1), tool)
  const dropped = captureAreaState(run, fingerprint)
  assert.deepEqual(dropped.props[6], { x: 1234, y: 567, angle: tool.angle })
  const again = fresh(orientation)
  assert.equal(restoreAreaState(again, dropped), true)
  assert.deepEqual([again.props[6].x, again.props[6].y], [1234, 567])
})

for (const blocked of [false, true]) test(`a completed bulkhead departure leaves exactly one tool at the door (blocked: ${blocked})`, () => {
  const door = orientation.bulkheads.find(b => b.to === concourse.id)
  const run = fresh(arrivalLevel(orientation, { kind: 'door', id: door.id }))
  run.hub.open.add(door.id)
  for (let i = 0; i < 180; i++) stepRun(run, NEUTRAL_INPUT)
  const index = run.props.findIndex(prop => prop.gadget === 'emp'), tool = run.props[index]
  setPropCarried(run, tool, true); run.gadgets.held = tool
  // An object-only beam allows the robot to enter but blocks the tool.
  const floor = run.player.y
  if (blocked) {
    const beam = createForceField({ id: 'floor', x: run.player.x - 40, y: floor - 8, w: 80, h: 8, orientation: 'horizontal', mode: 'objects' })
    beam.active = true
    run.forceFields.push(beam)
  }
  const fingerprint = levelFingerprint(orientation), carried = captureAreaState(run, fingerprint)
  if (blocked) {
    assert.ok(carried.props[index].y <= floor - 8)
    assert.equal(carried.props[index].x, run.player.x)
  }
  stepRun(run, { ...NEUTRAL_INPUT, climb: true })
  for (let i = 0; i < 140 && !run.finished; i++) stepRun(run, NEUTRAL_INPUT)
  assert.equal(run.hub.departure.door.id, door.id)
  assert.ok(run.finished)
  const again = fresh(orientation)
  assert.ok(restoreAreaState(again, captureAreaState(run, fingerprint)))
  assert.equal(again.props.length, orientation.props.length)
  assert.deepEqual(captureAreaState(again, fingerprint).props[index], carried.props[index])
})

test('extra saved fields cannot change authored props, mechanism definitions or trigger properties', () => {
  const save = storage(), state = captureAreaState(fresh(exit), levelFingerprint(exit))
  state.props[0].size = 123
  state.mechanisms[0].definition = { ...exit.mechanisms[0], id: 'unexpected' }
  state.triggers[0].unexpected = true
  writeAreaState(save, exit.id, state)
  const again = fresh(exit), size = again.props[0].size, definition = again.mechanisms[0].definition
  assert.ok(restoreAreaState(again, readAreaState(save, exit)))
  assert.equal(again.props[0].size, size)
  assert.equal(again.mechanisms[0].definition, definition)
  assert.ok(!('unexpected' in again.triggers[0]))
})

test('a tied rope that let go of an anchor stays released, even with its switch off again', () => {
  const pillars = [{ x: 300, y: 500, w: 200, h: 420 }, { x: 1100, y: 500, w: 200, h: 420 }]
  // The tied-rope tests' course; saving and restoring do not depend on timing.
  const level = prepareLevelRopes(parseLevel({ ...blankTrial(), platforms: pillars,
    climbables: { ladders: [], ropes: [{ x: 500, y: 500, length: 680, segments: 85, anchor: { platform: 0, x: 200, y: 0 },
      end: { x: 1100, y: 500, anchor: { platform: 1, x: 0, y: 0 } }, release: { id: 'drop', anchor: 'start' } }] },
    triggers: [{ x: 1500, y: 920, w: 80, mode: 'weight', behavior: 'toggle', targets: ['drop'] }] }))
  const run = fresh(level), fingerprint = levelFingerprint(level)
  run.triggers[0].active = true; settleRun(run)
  assert.equal(run.player.ropes[0].definition.end, undefined)
  const left = { ...captureAreaState(run, fingerprint), triggers: [{ held: 0, pressed: false, active: false, depression: 0 }] }
  assert.deepEqual(left.ropes, [0])
  const again = fresh(level)
  assert.equal(restoreAreaState(again, left), true)
  assert.equal(again.player.ropes[0].definition.end, undefined, 'released')
  assert.deepEqual([again.player.ropes[0].definition.x, again.player.ropes[0].definition.y], [1100, 500], 'hanging from the other anchor')
})

test('a rope that let go on an earlier visit is hanging when the robot comes back, not falling again', () => {
  // The Assessment tower's first rope is tied up under floor 3 until the basement and ground-floor courses pass.
  const tower = builtIn('Assessment.jump-level.json'), fingerprint = levelFingerprint(tower), index = 0
  const passed = tower.courseDoors.filter(door => door.targets?.includes(tower.climbables.ropes[index].release.id)).map(door => door.course)
  const visit = () => { const run = fresh(tower); for (const course of passed) run.hub.grades.set(course, 'B'); return run }
  const first = visit()
  for (let i = 0; i < 240; i++) stepRun(first, NEUTRAL_INPUT)
  const left = captureAreaState(first, fingerprint)
  assert.deepEqual(left.ropes, [index])
  const again = visit()
  assert.equal(restoreAreaState(again, left), true)
  const rope = again.player.ropes[index], anchor = rope.nodes[0], tip = () => rope.nodes.at(-1)
  assert.equal(rope.definition.end, undefined, 'released')
  assert.ok(tip().y - anchor.y > rope.definition.length * .95, `hanging its full length from the first frame (tip at ${tip().y.toFixed(0)})`)
  const before = { ...tip() }
  for (let i = 0; i < 30; i++) stepRun(again, NEUTRAL_INPUT)
  assert.ok(Math.hypot(tip().x - before.x, tip().y - before.y) < 1, 'and it stays there')
})

test('out-of-range saves cannot partially restore an area', () => {
  for (const corrupt of [
    state => { state.mechanisms[0].direction = 0 },
    state => { state.triggers[0].held = -1 },
    state => { state.triggers[0].depression = 2 },
    state => { state.props[0].y = Infinity },
  ]) {
    const run = fresh(exit), original = captureAreaState(run, 'x'), state = structuredClone(original)
    state.props[0].x += 10
    corrupt(state)
    assert.equal(restoreAreaState(run, state), false)
    assert.deepEqual(captureAreaState(run, 'x'), original)
  }
  const run = fresh(concourse), state = captureAreaState(run, 'x')
  state.water[0] = 101
  assert.equal(restoreAreaState(run, state), false)
})

test('a state that does not fit the level changes nothing', () => {
  const run = fresh(concourse), left = captureAreaState(run, levelFingerprint(concourse))
  const again = fresh(concourse), before = captureAreaState(again, 'x')
  assert.equal(restoreAreaState(again, { ...left, props: left.props.slice(1), water: [0, 0] }), false)
  assert.deepEqual(captureAreaState(again, 'x'), before)
})

test('saved states are kept by level and only for the same level file', () => {
  const save = storage(), state = captureAreaState(fresh(concourse), levelFingerprint(concourse))
  writeAreaState(save, concourse.id, state)
  assert.deepEqual(readAreaState(save, concourse), state)
  // Editing the level makes its saved state stale.
  const edited = { ...concourse, props: concourse.props.map((prop, i) => i ? prop : { ...prop, x: prop.x + 10 }) }
  assert.notEqual(levelFingerprint(edited), levelFingerprint(concourse))
  assert.equal(readAreaState(save, edited), null)
  // Unreadable entries are dropped; others survive.
  save.setItem(AREA_STATE_KEY, JSON.stringify({ [concourse.id]: state, broken: { level: 'x', props: [{ x: 'no' }] } }))
  assert.deepEqual(Object.keys(readAreaStates(save)), [concourse.id])
  save.setItem(AREA_STATE_KEY, 'not json')
  assert.deepEqual(readAreaStates(save), {})
  writeAreaState(save, concourse.id, state)
  writeAreaState(save, concourse.id, null)
  assert.deepEqual(readAreaStates(save), {})
})

test('the hunter asleep in Orientation has left only once the robot has gone out by a door', () => {
  const save = storage(), fingerprint = levelFingerprint(orientation), run = fresh(orientation)
  assert.equal(podsLeft(save, orientation, false), false, 'a new game')
  const keep = of => { writeAreaState(save, orientation.id, captureAreaState(of, fingerprint)); return podsLeft(save, orientation, false) }
  assert.equal(keep(run), false, 'saved before the first step, as at the start screen')
  for (let i = 0; i < 240; i++) stepRun(run, { ...NEUTRAL_INPUT, move: 1 })
  assert.equal(run.robots.find(robot => robot.definition.chargingBay).awakening.triggered, false)
  assert.equal(keep(run), false, 'an autosave in the middle of the visit')
  const again = fresh(orientation)
  assert.equal(restoreAreaState(again, readAreaState(save, orientation)), true)
  assert.ok(again.robots.some(robot => robot.definition.chargingBay), 'a reload finds it asleep')
  // Out through Service access.
  const leaving = fresh(arrivalLevel(orientation, { kind: 'door', id: orientation.bulkheads[0].id }))
  leaving.hub.open.add(orientation.bulkheads[0].id)
  for (let i = 0; i < 240; i++) stepRun(leaving, NEUTRAL_INPUT)
  stepRun(leaving, { ...NEUTRAL_INPUT, climb: true })
  assert.ok(leaving.hub.departure)
  assert.equal(keep(leaving), true, 'leaving by the door empties the pod')
  // Later visits are played without it, and their saves keep it gone.
  const later = fresh(arrivalLevel(orientation, { kind: 'entrance' }, true))
  assert.equal(keep(later), true)
  // An area without such robots has nothing to record.
  assert.equal('podsEmpty' in captureAreaState(fresh(concourse), 'x'), false)
})

test('a save from before the pods were recorded goes by how the robot arrives', () => {
  const save = storage(), state = captureAreaState(fresh(orientation), levelFingerprint(orientation))
  delete state.podsEmpty
  writeAreaState(save, orientation.id, state)
  assert.equal(podsLeft(save, orientation, false), false, 'still in the opening: a reload deleted the hunter, and it is back')
  assert.equal(podsLeft(save, orientation, true), true, 'back from the concourse: it left on the first visit')
  save.setItem(AREA_STATE_KEY, JSON.stringify({ [orientation.id]: { ...state, podsEmpty: 'yes' } }))
  assert.deepEqual(readAreaStates(save), {}, 'an unreadable flag drops the entry')
})
