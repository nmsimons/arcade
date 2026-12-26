import assert from 'node:assert/strict'
import test from 'node:test'
import { settle } from '../src/games/chopperValley/daybook.ts'
import { utilityShip } from '../src/games/chopperValley/aircraft.ts'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { airframe, Mesh } from '../src/games/chopperValley/geometry.ts'
import { fleetModels } from '../src/games/chopperValley/life.ts'
import { liveryBonus, restored } from '../src/games/chopperValley/livery.ts'
import { drawDoors } from '../src/games/chopperValley/doors.ts'
import { extras, settleSummer } from '../src/games/chopperValley/season.ts'
import { validSummerPlan } from '../src/games/chopperValley/summerSave.ts'
import { startDay, summerMorning } from '../src/games/chopperValley/workingDay.ts'

const summer = extras => {
  const morning = summerMorning(7)
  return startDay({ ...morning, balance: 500000, season: { ...morning.season, ...(extras && { extras }) } })
}
const has = (mesh, color) => mesh.data.some((v, i) => i % 5 === 3 && v === color)

test('both machines start the summer worn out, and Bo restores them one at a time', () => {
  const { day } = summer()
  assert.ok(!restored(day, 'helicopter') && !restored(day, 'truck'))
  const next = settleSummer(day, { extra: 'helicopter' })
  assert.deepEqual(next.extras, { helicopter: true })
  assert.equal(day.morning.balance - next.receipt.cash >= extras.helicopter.price, true)
  const later = summer(next.extras)
  assert.ok(restored(later.day, 'helicopter') && !restored(later.day, 'truck'))
  // Practice flights have no workshop to visit.
  assert.ok(restored(undefined, 'helicopter') && restored(undefined, 'truck'))
})

test('the restored machine earns more, and a matching pair earns more on everything', () => {
  const flown = { transport: 'helicopter' }, driven = { transport: 'truck' }
  const pay = owned => [flown, driven].map(job => liveryBonus(summer(owned).day, job, 20000))
  assert.deepEqual(pay(), [0, 0])
  assert.deepEqual(pay({ helicopter: true }), [2000, 0])
  assert.deepEqual(pay({ truck: true }), [0, 2000])
  assert.deepEqual(pay({ helicopter: true, truck: true }), [3000, 3000])
})

test('a livery bonus and a local knowledge bonus both come from the fare', () => {
  const { day } = summer({ helicopter: true })
  const job = day.jobs[0]
  Object.assign(job, { transport: 'helicopter', guide: 'landmarks' })
  delete job.offer
  settle(day, job, 20000, 100, 'Delivery')
  const base = job.received - job.tip - job.polish
  assert.equal(job.tip, Math.round(base * .15 / 100) * 100)
  assert.equal(job.polish, Math.round(base * .1 / 100) * 100)
  assert.equal(day.earnings, job.received)
  assert.match(day.updates?.at(-1).message ?? day.notice, /Local knowledge \+\$.*Fresh paint \+\$/)
})

test('worn paint covers every painted panel and restoring brings back one shared orange', () => {
  const orange = utilityShip.paint
  const f = initialFlight()
  const worn = airframe({ ...f, day: summer().day })
  const fresh = airframe({ ...f, day: summer({ helicopter: true }).day })
  assert.ok(has(fresh.body, orange) && has(fresh.distant, orange) && has(fresh.shut, orange))
  assert.ok(!has(worn.body, orange) && !has(worn.distant, orange) && !has(worn.shut, orange))
  assert.ok(worn.leaves.every(leaf => !has(leaf.panel, orange)))
  // The shape under the paint stays the same, vertex for vertex.
  for (let i = 0; i < fresh.body.data.length; i++)
    if (i % 5 !== 3) assert.equal(worn.body.data[i], fresh.body.data[i])
  const { pickup, tired } = fleetModels(Mesh)
  for (const part of ['body', 'closed', 'distant']) {
    assert.ok(has(pickup[part], orange), part)
    assert.ok(!has(tired[part], orange), part)
  }
})

test('a save keeps its restorations and drops anything the workshop no longer sells', () => {
  const { season } = summerMorning(7)
  const saved = { ...season, extras: { scarf: true, helicopter: true, truck: 'yes', roof: true, tail: true } }
  validSummerPlan(saved)
  assert.deepEqual(saved.extras, { scarf: true, helicopter: true })
})

test('the tired paint stays put as a door opens, and the helicopter never shows rust', () => {
  const ship = airframe({ ...initialFlight(), day: summer().day })
  const doors = new Mesh()
  drawDoors(doors, ship, 0)
  drawDoors(doors, ship.glazing, 0)
  assert.deepEqual(ship.shut.data, doors.data)
  for (const part of [ship.body, ship.distant, ship.shut]) assert.ok(!has(part, 0x8f4e30))
  // The SUV swaps between a closed shell and separate doors in the same way.
  const { tired } = fleetModels(Mesh)
  const closed = new Mesh()
  closed.stamp(tired.body)
  drawDoors(closed, tired, 0)
  closed.stamp(tired.glazing.body)
  drawDoors(closed, tired.glazing, 0)
  assert.deepEqual(tired.closed.data, closed.data)
})
