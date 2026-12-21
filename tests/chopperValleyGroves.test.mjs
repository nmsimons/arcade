import assert from 'node:assert/strict'
import test from 'node:test'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { groveStream } from '../src/games/chopperValley/groveStream.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { inFrame } from '../src/games/chopperValley/visibility.ts'
import { grove, nearbyTrees, survey } from '../src/games/chopperValley/wattle/survey.ts'

function horizon(rotation = 0, elevation = Math.PI / 36) {
  const f = Object.assign(initialFlight(survey), { z: 320, grounded: false })
  return framing(f, 0, 1440, 900, false, false, 0, 0, 0, undefined, { rotation, tilt: 0, elevation })
}

test('the high horizon survives repeat scans, a turn and a return to the same view', () => {
  let loads = 0
  const stream = groveStream(() => { loads++; return [] })
  function scan(v) {
    const patch = stream(v)
    const reach = Math.ceil((v.radius + 32) / 48)
    const before = loads
    for (let i = -reach; i <= reach; i++)
      for (let j = -reach; j <= reach; j++) patch(i, j)
    return loads - before
  }
  // At 5° the sky caps streaming. Keep this stress case at the former
  // minimum where the top ray still intersects the distant valley floor.
  const pitch = 0.295
  const v = horizon(0, pitch)
  const first = scan(v)
  assert.ok(first > 2200 && first < 25921, 'exercise a view larger than the old cache and reject offscreen patches')
  assert.equal(scan(v), 0)
  assert.ok(scan(horizon(0.1, pitch)) < first / 4)
  assert.equal(scan(v), 0)
  for (let i = 0; i < 80; i++) stream(v)
  assert.equal(scan(v), first, 'unseen patches eventually expire')
})

test('a single view larger than the eviction budget still stays resident', () => {
  const v = { ...horizon(), overhead: 1, sin: 1, cos: 0, zoom: 0.1 }
  let loads = 0
  const stream = groveStream(() => { loads++; return [] })
  for (let frame = 0; frame < 3; frame++) {
    const patch = stream(v)
    for (let i = -48; i < 48; i++)
      for (let j = -48; j < 48; j++) patch(i, j)
    assert.equal(loads, 96 * 96)
  }
})

test('patch rejection keeps every visible crown at the edges of a free look', () => {
  const stream = groveStream(() => [])
  for (const v of [horizon(), horizon(0.78), horizon(-2.47)]) {
    const patch = stream(v)
    for (let i = -80; i <= 80; i++)
      for (let j = -80; j <= 80; j++) {
        if (patch(i, j)) continue
        for (const dx of [0, 48])
          for (const dy of [0, 48])
            for (const z of [0, 200, 404])
              assert.equal(inFrame(v, i * 48 + dx, j * 48 + dy, z, 15), false)
      }
  }
})

test('contact and rendered patches agree after travelling away and returning', () => {
  for (const [i, j] of [[3, 41], [8, -38], [-44, 42]]) {
    const x = i * 48 + 24, y = j * 48 + 24
    const trees = grove(i, j)
    assert.ok(trees.length > 0)
    assert.deepEqual(nearbyTrees(x, y), trees)
    for (let k = 0; k < 24; k++) nearbyTrees(k * 48 + 24, 24)
    assert.deepEqual(nearbyTrees(x, y), trees)
  }
})
