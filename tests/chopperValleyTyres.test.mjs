import assert from 'node:assert/strict'
import test from 'node:test'
import { chassis } from '../src/games/chopperValley/driving.ts'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { Mesh } from '../src/games/chopperValley/geometry.ts'
import { fleetModels } from '../src/games/chopperValley/life.ts'
import { trackTyres, drawTracks } from '../src/games/chopperValley/tyreTracks.ts'
import { utilityPaint } from '../src/games/chopperValley/vehicles.ts'
import { framing } from '../src/games/chopperValley/view.ts'
import { parked } from '../src/games/chopperValley/wattle/plan.ts'

test('only the player has an orange pickup, from the open cab to the distant model', () => {
  const models = fleetModels(Mesh)
  const orange = utilityPaint('player')
  assert.equal(orange, 0xd44b21)
  for (const body of [models.pickup.body, models.pickup.closed, models.pickup.distant])
    assert.ok(body.data.some((v, i) => i % 5 === 3 && v === orange))
  for (const car of [...models.parked, ...parked]) assert.notEqual(car.paint, orange)
  for (const car of models.parked)
    assert.ok(!car.model.body.data.some((v, i) => i % 5 === 3 && v === orange))
})

test('both pickup tail lights meet at a seam without overlapping red and amber faces', () => {
  const { pickup } = fleetModels(Mesh)
  for (const { data } of [pickup.body, pickup.closed, pickup.distant]) {
    for (const side of [-1, 1]) {
      const red = [], amber = []
      for (let i = 0; i < data.length; i += 5) {
        if (side * data[i + 1] <= 0) continue
        if (data[i + 3] === 0x9a2214) red.push(data[i + 2])
        if (data[i + 3] === 0xfc922e) amber.push(data[i + 2])
      }
      assert.ok(red.length && amber.length)
      assert.equal(Math.max(...red), Math.min(...amber))
    }
  }
})

test('rolling, steering in place and sliding have distinct rear contact effects', () => {
  const d = initialFlight().truck
  const { marks, puffs } = d.tracks
  d.steer = chassis.pickup.lock
  trackTyres(d, 0, 0)
  d.speed = 21
  d.paved = true
  trackTyres(d, 0.1, 0)
  assert.equal(d.tracks.skid, 0)
  assert.equal(puffs.length, 0)
  d.paved = false
  trackTyres(d, 0.2, 0)
  assert.equal(puffs.length, 2)
  assert.ok(puffs.every((p) => !p.smoke))
  assert.equal(marks.length, 0)
  d.slide = -10
  trackTyres(d, 0.3, 1.2)
  assert.equal(puffs.filter((p) => p.smoke).length, 2)
  const { left, right } = marks[0]
  assert.equal(left.x, d.x - chassis.pickup.rear)
  assert.equal(left.y, d.y - chassis.pickup.halfTrack)
  assert.equal(right.y, d.y + chassis.pickup.halfTrack)
  d.paved = true
  d.x += 0.5
  trackTyres(d, 0.34, 1.2)
  assert.equal(d.tracks.skid, 1)
  assert.equal(marks[1].linked, true)
  assert.notEqual(marks[1].color, marks[0].color)
  assert.ok(marks[1].strength > marks[0].strength)
  assert.ok(puffs.slice(-2).every((p) => p.smoke))
  d.slide = 0
  trackTyres(d, 0.36, 0)
  assert.equal(d.tracks.skid, 0)
  d.slide = 10
  d.x += 0.5
  trackTyres(d, 0.4, -1.2)
  assert.equal(marks[2].linked, false)
})

test('skids stay on the ground, fade, and keep bounded history over sustained slides', () => {
  const f = initialFlight(), d = f.truck
  Object.assign(d, { x: 3, y: 6, speed: 18, slide: -8, paved: true })
  const view = framing(f, 0, 1280, 720, false)
  const draw = () => {
    const m = new Mesh()
    drawTracks(m, f, view)
    return m.data
  }
  for (let i = 0; i < 15; i++) {
    d.x += 0.3
    f.time += 1 / 60
    trackTyres(d, f.time, 1)
  }
  const visible = draw()
  assert.ok(visible.length > 0 && visible.every(Number.isFinite))
  d.x += 20
  assert.deepEqual(draw(), visible)
  f.time += 30
  const alpha = (data) => Math.max(...data.filter((_, i) => i % 5 === 4)) - 7
  assert.ok(alpha(draw()) > 0 && alpha(draw()) < alpha(visible))
  f.time += 3
  assert.equal(draw().length, 0)
  for (let i = 0; i < 2000; i++) {
    d.x = i % 40
    f.time += 1 / 60
    trackTyres(d, f.time, 1)
  }
  assert.ok(d.tracks.marks.length <= 800 && d.tracks.puffs.length <= 144)
})
