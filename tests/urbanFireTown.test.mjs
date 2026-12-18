import { test } from 'node:test'
import assert from 'node:assert/strict'
import { directory, inspect } from '../src/games/urbanFire/crossing/directory.ts'
import { createRegion, level } from '../src/games/urbanFire/crossing/region.ts'
import { startOperation } from '../src/games/urbanFire/crossing/operation.ts'

const region = createRegion()
const guide = directory(startOperation(region))
const group = (name) => guide.filter((e) => e.group === name)
const named = (title) => guide.find((e) => e.title === title)
const related = (e, label) => e.links.find((l) => l.label === label)?.entry

test('each door has an address and a household, and staff can be traced in both directions', () => {
  const buildings = ['Landmarks', 'High street', 'Workplaces', 'Homes'].flatMap(group).filter((e) => e.type !== 'crane')
  assert.equal(buildings.length, region.doors.length - 1) // Two wings of Civic Hospital.
  assert.equal(new Set(buildings.map((e) => e.title)).size, buildings.length)
  assert.equal(new Set(buildings.map((e) => e.address)).size, buildings.length)
  for (const entry of guide) {
    assert.ok(entry.title && entry.story && entry.since <= 2026 && entry.hours && entry.people.length, entry.title)
    for (const link of entry.links) assert.ok(guide.includes(link.entry))
  }
  for (const e of buildings) {
    assert.ok(e.address)
    assert.equal(inspect(guide, e.point).title, e.title)
    if (e.group === 'Homes') continue
    const home = related(e, 'Home')
    const employee = e.people[0].split(' · ')[1]
    assert.ok(home.people.some((p) => p.includes(employee)))
    assert.ok(home.links.some((l) => l.label === employee && l.entry === e))
  }
  assert.match(named('Civic Hospital').address, /Main Street/)
  assert.match(named('Fork Road Fuel').address, /Fork Road/)
  assert.equal(related(named('Larch Street School'), 'Next door').title, 'Larch Assembly Hall')
  assert.equal(related(named('The Riveter’s Arms'), 'Trade route').type, 'bakery')
  assert.equal(new Set(group('High street').map((e) => e.type)).size, 5)
  assert.equal(new Set(group('Homes').map((e) => e.type)).size, 15)
  assert.ok(group('Streets').length >= level.roads.length)
  assert.ok(group('Streets').every((e) => !e.title.startsWith('County road')))
})

test('each bay holds exactly its intended vehicles and a moved car keeps its driver and original address', () => {
  const parking = group('Parking')
  const vehicles = group('Vehicles')
  assert.equal(vehicles.length, region.vehicles.length + 2)
  assert.ok(region.parking.filter((b) => b.row.includes('.')).length >= 7)
  region.parking.forEach((b, i) => {
    const cars = parking[i].links.filter((l) => l.label === 'Parked here').map((l) => l.entry)
    assert.equal(cars.length, b.row.replaceAll('.', '').length, parking[i].title)
    for (const car of cars) {
      assert.equal(inspect(guide, car.point).title, car.title)
      assert.equal(related(car, 'Original bay').title, parking[i].title)
      if (car.type === 'ambulance') continue
      const driver = car.people[0].split(' · ')[0]
      const home = related(car, 'Home')
      assert.ok(home.people.some((p) => p.includes(driver)))
      assert.ok(home.links.some((l) => l.entry === car))
    }
  })
  const op = startOperation(region)
  const m = op.traffic.models.find((m) => m.model.kind === 'car')
  m.body.pos.x += 65
  const original = vehicles[m.index]
  const moved = directory(op).find((e) => e.title === original.title)
  assert.deepEqual(moved.people, original.people)
  assert.deepEqual(moved.point, m.body.pos)
  assert.equal(related(moved, 'Original bay').title, related(original, 'Original bay').title)
})
