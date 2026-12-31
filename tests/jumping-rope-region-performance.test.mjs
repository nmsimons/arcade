import test from 'node:test'
import assert from 'node:assert/strict'
import { createRope, ropeImpulse, stepRope } from '../src/games/jumping/climbables.ts'
import { prepareRope } from '../src/games/jumping/ropeLayout.ts'
import { lineBlocked, nearestBoundary } from '../src/games/jumping/geometry.ts'
import { STEP } from '../src/games/jumping/model.ts'

const terrain = () => ({ x: 0, y: 880, w: 8000, h: 520, polygon: [
  [0,0], [540,0], [540,500], [780,500], [780,0], [1640,0], [1640,500], [2100,500], [2100,0],
  [2900,0], [2900,500], [4060,500], [4060,0], [4840,0], [4840,500], [6600,500], [6600,0], [8000,0], [8000,520], [0,520],
] })

test('three active ropes in empty pits keep free-swing motion without distant terrain contact work', t => {
  const shape = terrain(), definitions = [
    { x: 3390, y: 130, length: 920, segments: 115 }, { x: 5375, y: 70, length: 920, segments: 115 },
    { x: 6045, y: 80, length: 905, segments: 114 },
  ]
  const ropes = definitions.map(createRope), controls = definitions.map(createRope)
  for (const rope of [...ropes, ...controls]) ropeImpulse(rope, 760, 250, 0, STEP)
  const initial = structuredClone(ropes.map(r => r.nodes))
  let roots = 0
  const hypot = Math.hypot
  t.mock.method(Math, 'hypot', (...values) => { roots++; return hypot(...values) })
  for (let tick = 0; tick < 30; tick++) for (let i = 0; i < ropes.length; i++) {
    const load = i === 2 ? { distance: 760, move: 1 } : null
    stepRope(ropes[i], STEP, [shape], load); stepRope(controls[i], STEP, [], load)
    assert.deepEqual(ropes[i], controls[i], 'an empty pit must preserve every particle and its stored velocity')
  }
  assert.notDeepEqual(ropes.map(r => r.nodes), initial, 'earlier ropes still simulate after release')
  assert.ok(roots < 1000, `remote terrain must not cause per-particle contact searches: ${roots} square roots`)
})

test('an active rope inside a cave outline skips repeated searches for distant corners', t => {
  // The padded sweep includes the pit wall and floor. Neither is close enough to touch.
  const shape = terrain(), definition = { x: 2960, y: 890, length: 440, segments: 55 }
  const rope = createRope(definition), free = createRope(definition)
  for (const r of [rope, free]) ropeImpulse(r, 400, -600, 0, 1 / 30)
  stepRope(free, 1 / 30, [], null)
  let roots = 0
  const hypot = Math.hypot
  t.mock.method(Math, 'hypot', (...values) => { roots++; return hypot(...values) })
  stepRope(rope, 1 / 30, [shape], null)
  assert.deepEqual(rope, free)
  assert.ok(roots < 1000, `rechecking every span against the cave took over 5000 square roots, got ${roots}`)
})

test('a particle leaving open space hits the wall in the same constraint solve', () => {
  const shape = terrain(), definition = { x: 2909, y: 890, length: 440, segments: 55 }
  const rope = createRope(definition), free = createRope(definition)
  for (const r of [rope, free]) ropeImpulse(r, 400, -600, 0, 1 / 30)
  stepRope(free, 1 / 30, [], null)
  stepRope(rope, 1 / 30, [shape], null)
  assert.ok(free.nodes.some(n => n.x < 2900), 'the impulse would cross the wall')
  assert.ok(rope.nodes.every(n => n.x >= 2901.5), 'retain the rope skin at the wall')
  assert.ok(rope.nodes.some(n => n.x < 2902), 'the wall must not stop the swing early')
})

test('terrain culling retains the wall beside a swinging rope and resolves every span', () => {
  const shape = terrain(), rope = createRope(prepareRope({ x: 560, y: 760, length: 240, segments: 30 }, [shape]))
  ropeImpulse(rope, 220, -250, 0, STEP)
  let metWall = false
  for (let tick = 0; tick < 90; tick++) {
    stepRope(rope, STEP, [shape], { distance: 220, move: -1 })
    metWall ||= rope.nodes.some(n => n.y > 881 && n.x < 543)
    for (let i = 1; i < rope.nodes.length; i++) {
      const a = [rope.nodes[i - 1].x, rope.nodes[i - 1].y], b = [rope.nodes[i].x, rope.nodes[i].y], bend = rope.bends[i - 1]
      assert.equal(bend ? lineBlocked(a, bend, [shape]) || lineBlocked(bend, b, [shape]) : lineBlocked(a, b, [shape]), false)
    }
  }
  assert.ok(metWall, 'exercise a real wall contact rather than only a free swing')
})

test('an in-place outline edit entering an empty pit wakes its saved resting rope', () => {
  const shape = terrain(), rope = createRope(prepareRope({ x: 3390, y: 130, length: 920, segments: 115 }, [shape]))
  const before = structuredClone(rope)
  stepRope(rope, STEP, [shape], null)
  assert.deepEqual(rope, before)
  shape.polygon[9][0] = shape.polygon[10][0] = 3500
  stepRope(rope, STEP, [shape], null)
  assert.notDeepEqual(rope.nodes, before.nodes, 'the newly intersecting solid must participate immediately')
})

test('leaving all terrain releases old corner bends during the normal solve', () => {
  const rope = createRope({ x: 0, y: 0, length: 240, segments: 30 })
  rope.bends[4] = [1.5, 36]
  stepRope(rope, STEP, [], null)
  assert.ok(rope.bends.every(b => b === null), 'a removed corner must not retain its old constraint')
  assert.ok(rope.nodes.every(n => Number.isFinite(n.x) && Number.isFinite(n.y)))
})

test('rope sweeps validate a cave outline once and observe in-place edits on the next step', () => {
  const shape = terrain(), rope = createRope(prepareRope({ x: 560, y: 760, length: 503, segments: 63 }, [shape]))
  ropeImpulse(rope, 220, -250, 0, STEP)
  nearestBoundary(shape, 560, 1000)
  let validations = 0
  const every = shape.polygon.every
  Object.defineProperty(shape.polygon, 'every', { configurable: true, value(...args) { validations++; return every.apply(this, args) } })
  stepRope(rope, STEP, [shape], { distance: 220, move: -1 })
  assert.equal(validations, 1, 'all constraint and contact passes share one geometry validation')
  delete shape.polygon.every
  shape.polygon[1][0] = shape.polygon[2][0] = 570
  const control = structuredClone(rope)
  stepRope(rope, STEP, [shape], { distance: 220, move: -1 })
  stepRope(control, STEP, [structuredClone(shape)], { distance: 220, move: -1 })
  assert.deepEqual(rope, control, 'the next solve must use the edited outline, including its contact normals')
})

test('a loaded rope samples the rider pose once per solve while the rope moves on every pass', () => {
  const rope = createRope({ x: 500, y: 100, length: 600, segments: 75 })
  const free = createRope(rope.definition)
  // Close enough to require body checks, clear of the swing.
  const terrain = [{ x: 570, y: 200, w: 20, h: 400 }]
  let reads = 0, lean = .2
  const climb = { kind: 'rope', rope, distance: 310, time: 1, hangBlend: 1, direction: 0,
    get lean() { reads++; return lean }, swingVelocity: 0, caught: { x: 500, y: 475 } }
  const load = { distance: climb.distance, move: 1, body: { climb, from: [500, 475], facing: 1 } }
  for (const next of [.2, -.4]) {
    lean = next; reads = 0
    stepRope(rope, STEP, terrain, load)
    assert.ok(reads > 0 && reads < 20, `expected one pose calculation, saw ${reads} lean reads`)
    stepRope(free, STEP, [], { ...load, body: { ...load.body, climb: { ...climb, rope: free } } })
    assert.deepEqual(rope.nodes, free.nodes)
  }
})
