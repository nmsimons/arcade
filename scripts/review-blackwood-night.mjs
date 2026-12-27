// node scripts/review-blackwood-night.mjs
// Settle the daytime work, then go from the cabin to the patient, hospital
// and back to bed using real ground and flight controls with a fresh save.
import assert from 'node:assert/strict'
import { precisionPilot, referenceLeg } from './blackwood-reference-flight.mjs'
import { tick, wait, use, hike } from './blackwood-reference-walk.mjs'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { firstMorning, atDesk, bedtimeBlocker } from '../src/games/chopperValley/workingDay.ts'
import { activeCall, acceptOffer, checkBoard, settle, updateRadio } from '../src/games/chopperValley/daybook.ts'
import { jobSites, order } from '../src/games/chopperValley/jobs.ts'
import { newSummer } from '../src/games/chopperValley/season.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { handleMark, passengerAction } from '../src/games/chopperValley/passenger.ts'
import { rescueAction } from '../src/games/chopperValley/rescue.ts'
import { doorway } from '../src/games/chopperValley/pilot.ts'
import { worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { riverside } from '../src/games/chopperValley/district.ts'
import { campPaths } from '../src/games/chopperValley/camp.ts'
import { walks } from '../src/games/chopperValley/lake.ts'

const site = name => jobSites().find(s => s.name === name)
const xy = p => [p.x, p.y]
const clinic = (u, v) => xy(worldPoint(riverside.surgery.lot, u, v))

function alarm(number) {
  const season = newSummer(7)
  season.plan = summerPlan(season, number)
  let data = JSON.stringify({ morning: { ...firstMorning(), number, season } })
  const store = { getItem: () => data, setItem: (_, next) => { data = next } }
  const evening = summerSession(store)
  const { day } = evening.flight
  wait(evening.flight, 155)
  checkBoard(day, 3)
  updateRadio(day, 1000)
  for (const job of day.jobs) {
    if (job.overnight) continue
    if (job.offer) acceptOffer(day, job, 1000)
    settle(day, job, job.agreed, 3, job.id)
  }
  evening.sleep()
  const session = summerSession(store)
  const night = session.flight.day
  const call = activeCall(night)
  assert.ok(night.shift.alarm && call.overnight)
  wait(session.flight, 240)
  assert.ok(session.board(night.jobs.indexOf(call)))
  return session
}

function fly(f, target, via, search) {
  use(f, 375)
  assert.equal(f.pilot.mode, 'seated')
  const hold = n => { for (let i = 0; i < n; i++) tick(f, {}, false, { power: true }) }
  hold(88)
  wait(f, 99)
  hold(6)
  wait(f, 110)
  assert.equal(f.engine.stage, 'running')
  if (via) referenceLeg(f, via, true, false)
  if (search) {
    const { job, patient } = search
    const yaw = job.rescue.call === 'pier' ? -Math.PI / 2 : 0
    const approach = Math.atan2(target.y - f.y, target.x - f.x)
    const p = { x: patient.x - 23 * Math.cos(yaw), y: patient.y - 23 * Math.sin(yaw), z: patient.z + 45, yaw }
    const pilot = precisionPilot(f, job.id)
    referenceLeg(f, p, true, false, p.z)
    pilot.go(p, 'hold')
    pilot.tick({ toggleLight: true })
    wait(f, 100)
    assert.ok(job.rescue.torch && f.time - job.rescue.torch > 1.33)
    pilot.tick({ toggleLight: true })
    // Return to the original approach to keep the rear door clear.
    pilot.go({ x: target.x - 54 * Math.cos(approach), y: target.y - 54 * Math.sin(approach), z: p.z, yaw: approach })
  }
  if (target.name === 'Glade') {
    // Keep the disc above the treetops until centred over the clearing.
    const pilot = precisionPilot(f, target.name)
    const yaw = Math.atan2(target.y, target.x)
    if (!search) referenceLeg(f, target, true, false)
    pilot.go({ ...target, z: target.z + 25, yaw })
    pilot.go({ ...target, z: target.z - .3, yaw }, 'land')
  } else referenceLeg(f, target, false, false)
  for (let i = 0; i < 80; i++) tick(f, {}, false, { collectiveTarget: 0 })
  hold(420)
  wait(f, 3)
  assert.ok(f.grounded && f.softLanding && !f.crash && f.engine.stage === 'off')
  use(f, 370)
  assert.equal(f.pilot.mode, 'walking')
}

function rescue(number, carry) {
  const session = alarm(number)
  const f = session.flight
  const { day, pilot } = f
  const before = day.earnings
  const job = activeCall(day)
  const patient = () => f.staff.find(p => p.profile.id === job.rescue.id) ?? f.rider?.person ?? f.carry?.person
  const woods = job.rescue.call === 'sar'
  const pad = woods ? { x: patient().x - 5, y: patient().y, z: f.ground(patient().x - 5, patient().y), name: 'Glade' } :
    site(order(job).from)
  const muster = job.rescue.call === 'medevac', cove = job.rescue.call === 'cove'
  const via = cove && site('Dam works')
  const waitFor = (check, limit) => {
    for (let i = 0; i < limit && !check(); i++) tick(f)
    assert.ok(check(), 'Day ' + number + ' · ' + job.rescue.stage)
  }
  hike(f, [[-27, 23], [-27, 17], [-17, 14], [-9, 9], [-3, 6], [-2, 1]], .9)
  // Fly the assisted route without a torch reply as well. Darkness
  // should never force someone to depend on a visual signal.
  fly(f, pad, via, !muster && !carry && { job, patient: patient() })
  const path = woods ? [[pad.x + 4, pad.y]] : muster ? [[pad.x + 6.32, pad.y]] : cove ? walks.at(-1).slice(1) : [...campPaths[2], [628, -5.21]]
  hike(f, path, .9)
  assert.match(rescueAction(f), /Lead/)
  const back = path.slice(0, -1).reverse()
  if (carry) {
    tick(f, {}, false, { carry: true })
    wait(f, 180)
    assert.ok(f.carry && !f.carry.move)
    const clear = muster ? [4, .2] : cove ? [1.5, 4] : [2, -4]
    hike(f, [...back, [pad.x + clear[0], pad.y + clear[1]], xy(handleMark(f, -1))], .65)
    use(f, 285)
    assert.ok(!f.carry && f.rider.assisted)
  } else {
    use(f, 22)
    assert.equal(job.rescue.stage, 'guide')
    const clear = muster ? [3.9, .2] : cove ? [3, 4] : [3.8, -3.4]
    hike(f, [...back, [pad.x + clear[0], pad.y + clear[1]]], .5)
    waitFor(() => Math.hypot(patient().x - pilot.x, patient().y - pilot.y) < 1.5, 2600)
    assert.equal(passengerAction(f)?.person, patient())
    use(f, 40)
    const latch = handleMark(f, f.rider.side)
    // Clear the passenger's approach and operate the latch as they walk.
    hike(f, [xy(latch)], .5)
    use(f, 485)
  }
  assert.equal(f.rider.mode, 'riding')
  tick(f, {}, false, { action: true })
  wait(f, 130)
  const cab = doorway(f, f.rider.side)
  hike(f, [[cab.x + 1.58 * Math.cos(f.yaw), cab.y + 1.58 * Math.sin(f.yaw)]], .9)
  fly(f, site('Riverside'), via)
  hike(f, [xy(handleMark(f, f.rider.side))], .9)
  use(f, 520)
  assert.equal(f.rider, null)
  assert.equal(!!f.carry, carry)
  // The return from the lake lands pointing east. Walk around the nose.
  if (cove) hike(f, [[3.8, -2.9], [5.2, 1.6]], .33)
  const x = Math.sign(pilot.x) * 3
  if (!cove && (!carry || muster)) hike(f, [[x, 1]], .32)
  hike(f, [[x, 6], [3.5, 10], clinic(0, 6.57)], carry ? .4 : .32)
  if (!carry) waitFor(() => job.rescue.stage === 'ward', 2400)
  hike(f, [clinic(0, 4), clinic(0, -2.77), clinic(-3.21, -3.06)], carry ? .4 : .29)
  if (!carry) waitFor(() => rescueAction(f) === 'Hand over to Sal', 900)
  assert.equal(f.rooms.name, 'Treatment')
  assert.equal(day.earnings, before)
  use(f, 580)
  assert.equal(job.rescue.stage, 'treated')
  assert.equal(day.earnings, before + order(job).fare)
  assert.equal(patient().trip.motion, 'cot')
  assert.equal(day.record.total, 0)
  assert.ok(day.finished !== null)
  hike(f, [clinic(0, -2.77), clinic(0, 4), clinic(0, 7.4), [3.5, 10],
    [-9, 9], [-17, 14], [-27, 17], [-27, 22], [-26, 25.55]], .9)
  wait(f, 40)
  assert.equal(atDesk(f), 'bed')
  assert.equal(bedtimeBlocker(f), '')
  const next = session.sleep()
  assert.equal(next.day.morning.number, number + 1)
  assert.equal(next.day.morning.season.rescued, 1)
  return { night: number, patient: job.rescue.id, carry, seconds: Math.round(f.time), litres: Math.round(180 - f.engine.fuel) }
}

console.table([17, 42, 54, 57].flatMap(n => [rescue(n, false), rescue(n, true)]))
