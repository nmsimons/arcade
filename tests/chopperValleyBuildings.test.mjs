import assert from 'node:assert/strict'
import test from 'node:test'
import { references } from '../dev/chopper-valley/references.mjs'
import { rotorRadius } from '../src/games/chopperValley/flight.ts'
import { bays, buildings, buildingIds, door, groups } from '../src/games/chopperValley/buildings/inventory.ts'
import { bayCentres, buildingMesh, measure } from '../src/games/chopperValley/buildings/models.ts'

const models = references()

test('the inventory bakes complete metre-scale meshes and counts projections in the survey', () => {
  assert.deepEqual(new Set(buildingIds.map((id) => buildings[id].group)), new Set(groups))
  for (const id of buildingIds) {
    const m = buildingMesh(id),
      b = buildings[id],
      bounds = measure(m)
    assert.ok(m.data.length > 0 && m.data.length % 15 === 0 && m.data.every(Number.isFinite), id)
    assert.ok(bounds.width >= b.width && bounds.depth >= b.depth && bounds.top >= b.eaves + b.rise, id)
    assert.ok(b.eaves / b.floors >= 2.75, id)
    assert.ok(
      m.data.some((v, i) => i % 5 === 2 && v === 0),
      id,
    )
    assert.ok(!m.data.some((v, i) => i % 5 === 2 && v < -0.001), id)
  }
  assert.ok(measure(buildingMesh('hangar')).right > buildings.hangar.width / 2 + 5)
  assert.ok(measure(buildingMesh('station')).top > 12)
})

test('doors allow for boots and helmets and bays clear the actual model including tyres and rooftop equipment', () => {
  for (const key of ['Pilot', 'Worker']) {
    assert.ok(models[key].top > 1.7 && models[key].top + 0.2 <= door.height, key)
    assert.ok(models[key].width + 0.16 <= door.width, key)
  }
  assert.ok(models.Cow.top > 1.3 && models.Cow.width > 2)
  assert.ok(Math.abs(models.Helicopter.width - 2 * rotorRadius) < 0.001)
  for (const [name, bay] of Object.entries(bays)) {
    const ref = models[bay.load]
    const [width, length] = name === 'aircraft' ? [ref.width, ref.depth] : [ref.depth, ref.width]
    assert.ok(width > 0 && length > 0 && ref.top > 0, name)
    assert.ok(width + 0.6 <= bay.width && ref.top + 0.35 <= bay.height && length + 1 <= bay.depth, name)
  }
})

test('every bay fits between the walls with room for the entrance and a separate lane per vehicle', () => {
  for (const [id, b] of Object.entries(buildings)) {
    if (!b.bay) continue
    const { width, height, depth } = bays[b.bay]
    assert.ok(height + 0.4 <= b.eaves && depth + 0.5 <= b.depth, id)
    const centres = bayCentres(b)
    assert.ok(centres.length > 0, id)
    for (const [i, x] of centres.entries()) {
      assert.ok(
        x - width / 2 >= -b.width / 2 + 0.3 && x + width / 2 <= b.width / 2 - 1.12 - door.width / 2 - 0.3,
        id,
      )
      if (i) assert.ok(x - centres[i - 1] > width + 0.45, id)
    }
  }
})

test('the new mill and hospital keep the centre of their original landing decks clear', () => {
  for (const id of ['sawmill', 'hospital']) {
    const { eaves } = buildings[id]
    assert.equal(eaves, id === 'sawmill' ? 6 : 16)
    const m = buildingMesh(id)
    for (let i = 0; i < m.data.length; i += 15) {
      const p = [i, i + 5, i + 10]
      if (p.every((k) => m.data[k + 2] <= eaves + 0.03)) continue
      // Conservative test of each raised triangle against the central clear square.
      assert.ok(
        [0, 1].some((axis) => [-1, 1].some((s) => p.every((k) => s * m.data[k + axis] > rotorRadius + 1))),
        id,
      )
    }
  }
})

test('the building schedule matches the full extents of each model', async () => {
  const { readFile } = await import('node:fs/promises')
  const schedule = await readFile(new URL('../docs/chopper-valley-buildings.md', import.meta.url), 'utf8')
  for (const [id, b] of Object.entries(buildings)) {
    const { width, depth, top } = measure(buildingMesh(id))
    const overall = [width, depth, top].map((value) => value.toFixed(2)).join(' × ')
    assert.ok(schedule.includes([b.name, '`' + id + '`', b.floors, b.width + ' × ' + b.depth, overall].join(' | ')), id)
  }
})
