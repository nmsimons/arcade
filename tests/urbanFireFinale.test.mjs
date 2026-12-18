import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createVehicleVisuals } from '../src/games/urbanFire/appearance.ts'
import { createImpactDebris } from '../src/games/urbanFire/combatEffects.ts'
import { actorGeometry } from '../src/games/urbanFire/crossing/actors.ts'
import { createRegion } from '../src/games/urbanFire/crossing/region.ts'
import { startOperation, convoyLimit } from '../src/games/urbanFire/crossing/operation.ts'
import { createFinale, advanceFinale, finaleView } from '../src/games/urbanFire/finale.ts'

function recording() {
  const cues = []
  return { cues, stopEngine: () => cues.push('stop'), play: (name) => cues.push(name) }
}
function lastHit() {
  return {
    jeep: { pos: { x: 100, y: 200 } },
    tanks: [{ pos: { x: 250, y: 250 }, state: 'exploding', explodeTime: 200 }],
    helicopters: [{ pos: { x: 100, y: 90 }, state: 'exploding', explodeTime: 1000 }],
    debris: createImpactDebris(100, 90, 12, 41),
  }
}
test('the camera follows the newest blast and the salute waits for the full explosion', () => {
  const scene = lastHit()
  const original = structuredClone(scene)
  const f = createFinale(scene, 0, false)
  const sound = recording()
  assert.deepEqual(finaleView(f, 800, 500).view.center, scene.jeep.pos)
  assert.equal(advanceFinale(f, 0.6, sound), false)
  assert.deepEqual(finaleView(f, 800, 500).view.center, scene.helicopters[0].pos)
  assert.notDeepEqual(f.debris[0].pos, scene.debris[0].pos)
  assert.equal(advanceFinale(f, 0.64, sound), false)
  assert.deepEqual(sound.cues, [])
  assert.equal(advanceFinale(f, 0.1, sound), false)
  assert.deepEqual(sound.cues, ['stop', 'victory'])
  assert.equal(advanceFinale(f, 3, sound), true)
  assert.deepEqual(sound.cues, ['stop', 'victory'])
  assert.deepEqual(scene, original)
})

test('the ferry carries both buses off the ramp without moving the saved convoy', () => {
  const region = createRegion()
  const scene = startOperation(region, {
    ...startOperation(region).progress,
    stage: 'defend',
    checkpoint: 'terminal',
    route: 'central',
    convoy: convoyLimit('central'),
    defeated: [12, 13, 14],
  })
  const buses = structuredClone(scene.traffic.buses)
  assert.equal(buses.length, 2)
  const f = createFinale(scene, buses.length, false)
  const sound = recording()
  advanceFinale(f, 1.5, sound)
  assert.deepEqual(sound.cues, ['stop', 'departure'])
  assert.equal(Math.abs(finaleView(f, 960, 600).offset.y), 0)
  advanceFinale(f, 2.5, sound)
  const { view, offset } = finaleView(f, 960, 600)
  assert.ok(offset.x > 0 && offset.y < 0)
  const visuals = createVehicleVisuals()
  for (const bus of scene.traffic.buses) {
    const single = { ...scene, tanks: [], traffic: { ...scene.traffic, buses: [bus] } }
    const dock = actorGeometry(single, visuals, view)
    const sailing = actorGeometry({ ...single, ferryOffset: offset }, visuals, view)
    assert.ok(dock.jeepStart > 0)
    assert.equal(sailing.jeepStart, dock.jeepStart)
    for (let i = 0; i < dock.jeepStart * 7; i += 7) {
      assert.ok(Math.abs(sailing.vertices[i] - dock.vertices[i] - offset.x) < 0.002)
      assert.ok(Math.abs(sailing.vertices[i + 1] - dock.vertices[i + 1] - offset.y) < 0.002)
    }
  }
  assert.deepEqual(scene.traffic.buses, buses)
  assert.deepEqual(sound.cues, ['stop', 'departure', 'victory'])
})

test('reduced motion holds the framing and preserves victory audio for either map', () => {
  for (const survivors of [0, 1, 2]) {
    const f = createFinale(lastHit(), survivors, true)
    const sound = recording()
    const start = finaleView(f, 640, 360)
    assert.equal(advanceFinale(f, 2, sound), false)
    const end = finaleView(f, 640, 360)
    assert.deepEqual(end.view.bounds, start.view.bounds)
    if (survivors) assert.deepEqual(end.offset, { x: 0, y: 0 })
    assert.equal(advanceFinale(f, 0.5, sound), true)
    assert.equal(sound.cues.at(-1), 'victory')
  }
})
