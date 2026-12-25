import assert from 'node:assert/strict'
import test from 'node:test'
import { sunlight } from '../src/games/chopperValley/daylight.ts'
import { eveningLight, moonlight, sunsetEnds } from '../src/games/chopperValley/eveningLight.ts'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { forestPatches } from '../src/games/chopperValley/groveStream.ts'
import { trees } from '../src/games/chopperValley/valley.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { inFrame } from '../src/games/chopperValley/visibility.ts'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)
const length = l => Math.hypot(l.x, l.y)

test('noon and full moon shadows keep their own fixed directions at full strength', () => {
  const noon = eveningLight(0), night = eveningLight(1)
  near(noon.x, sunlight.x); near(noon.y, sunlight.y); near(noon.strength, 1)
  near(night.x, moonlight.x); near(night.y, moonlight.y); near(night.strength, 1)
  for (const l of [noon, night]) { near(l.x, l.shade.x); near(l.y, l.shade.y) }
})

test('sun shadows only lengthen, away from the sunset, until none are left', () => {
  let last = eveningLight(.02)
  for (let dusk = .03; dusk < sunsetEnds; dusk += .002) {
    const now = eveningLight(dusk)
    assert.ok(length(now) >= length(last) - 1e-9, 'shorter at ' + dusk)
    assert.ok(now.strength <= last.strength, 'stronger at ' + dusk)
    assert.ok(now.x < 0, 'turned at ' + dusk)
    last = now
  }
  assert.ok(length(last) > 2.9, 'long at sunset')
})

test('the shadows change from sun to moon only while neither shows', () => {
  let last = eveningLight(0), hidden = 0
  for (let i = 1; i <= 4000; i++) {
    const now = eveningLight(i / 4000)
    if (Math.hypot(now.x - last.x, now.y - last.y) > .05) {
      hidden++
      near(now.strength, 0); near(last.strength, 0)
    }
    assert.ok(Math.abs(now.strength - last.strength) < .005)
    assert.ok(Math.hypot(now.shade.x - last.shade.x, now.shade.y - last.shade.y) < .005, 'shading jumps at ' + i / 4000)
    if (i / 4000 > sunsetEnds) { near(now.x, moonlight.x); near(now.y, moonlight.y) }
    last = now
  }
  assert.equal(hidden, 1)
})

test('trees out of frame are kept while their long shadows reach into it', () => {
  const f = initialFlight(), visible = forestPatches(trees), sun = eveningLight(.5)
  let lost = 0
  for (const [x, y, z] of [[1118, 26, 20], [-627, -440, 20], [-1319, 84, 45]]) {
    Object.assign(f, { x, y, z, grounded: false })
    for (let i = 0; i < 8; i++) {
      const v = framing(f, .45, 1440, 900, false, false, 0, 0, 0, undefined, { rotation: i * .79, tilt: 0, elevation: .6 })
      const ordinary = new Set(visible(v).flat())
      const kept = new Set(visible(v, undefined, sun).flat())
      for (const t of trees) for (const up of [0, .5, 1]) {
        // A point on the shadow of the trunk, from the root to the tip.
        if (!inFrame(v, t.x - sun.x * t.h * up, t.y - sun.y * t.h * up, t.z, 0)) continue
        assert.ok(kept.has(t), 'missing shadow from ' + [t.x, t.y])
        if (!ordinary.has(t)) lost++
      }
    }
  }
  assert.ok(lost, 'the evening needs more than the daytime trees')
})
