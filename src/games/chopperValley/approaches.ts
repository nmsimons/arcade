import { searchArea } from './backcountry.ts'
import { chimney, eastShelf, mineClimb } from './mine.ts'
import { dt, hoverLever } from './flight.ts'
import { pilotStation } from './rappel.ts'
import { startDay, summerMorning, wakeForCall, type WorkingFlight } from './workingDay.ts'
import { summerPlan } from './summerSchedule.ts'
import { checkBoard, updateRadio, workShare, type Booking } from './daybook.ts'
import { checkJobs, jobSites, order, selectJob, waitHere } from './jobs.ts'
import { leaveErrand } from './passenger.ts'
import { engine } from './engine.ts'
import { exercise } from './exercises.ts'
import { stand } from './footwork.ts'
import { cottageRooms } from './lakeBuildings.ts'
import { searching, sections, station } from './lineSurvey.ts'
import { deck, footbridge } from './footbridge.ts'
import { cameraDrop, cameraTilt, subjects } from './aerial.ts'
import { stationMeadow } from './lostTimber.ts'
import { mechanic, stepService } from './maintenance.ts'
import { updateStaff } from './staff.ts'
import { updateWildlife } from './wildlife.ts'
import { ground } from './valley.ts'
import { sill } from './errands.ts'

function fly(f: WorkingFlight, x: number, y: number, z: number, yaw: number, hold: boolean) {
  Object.assign(f, { x, y, z, yaw, grounded: false, rpm: 1, lever: hoverLever(f.riders.length), cushion: 0, steadyTime: 1,
    autoHover: hold, hoverAnchor: hold ? { x, y } : null })
  f.engine = { ...engine(false), fuel: f.day.morning.aircraft.fuel }
  Object.assign(f.pilot, { mode: 'seated', x, y, z, yaw, focus: 0 })
  stand(f.pilot)
  f.rooms = cottageRooms()
}

function board(f: WorkingFlight, job: Booking) {
  const party = order(job).party
  for (const [i, id] of party.entries()) {
    const index = f.staff.findIndex(p => p.profile.id === id)
    if (index < 0) throw Error('Missing passenger for ' + job.id)
    const [person] = f.staff.splice(index, 1)
    leaveErrand(f, person)
    f.riders.push({ person, mode: 'riding', side: 1, path: [], clock: 0, wait: 0, ground: 0,
      ...(party.length > 1 && { seat: i ? -1 : 1, group: party }) })
  }
  job.aboard = true
  job.transport = 'helicopter'
}

// Begin on foot after a real handoff. Run the same errands up to the
// meeting so that a walker can still be interrupted, greeted or followed.
function onFoot(f: WorkingFlight, job: Booking, name: string) {
  const task = order(job)
  if (task.kind !== 'passenger') throw Error('Expected a passenger')
  const bank = name === 'warm-rolls'
  const pad = jobSites().find(p => p.name === (bank ? 'Box Canyon' : task.to))!
  Object.assign(f, { x: pad.x, y: pad.y, z: pad.z, yaw: -Math.PI / 2 })
  job.aboard = true
  job.transport = 'helicopter'
  job.visits = task.sights?.length ?? 0
  for (const [i, id] of task.party.entries()) {
    const person = f.staff.find(p => p.profile.id === id)!
    waitHere(person, { x: pad.x + (name === 'kestrels' ? 4 : -4), y: pad.y - i * 1.6, z: pad.z }, 0, task.arrival)
  }
  checkJobs(f)
  if (!job.paid) throw Error('Missing arrival for ' + name)
  const seconds = bank ? 76 : name === 'kestrels' ? 141 : 82
  for (let n = 0; n < seconds / dt; n++) {
    f.time += dt
    updateStaff(f, dt)
    if (name === 'kestrels') updateWildlife(f, dt)
  }
  const [x, y, yaw] = bank ? [footbridge.x - .52, footbridge.y - 2, Math.PI / 2] :
    name === 'kestrels' ? [598.25, -594.43, 2.36] : [296.54, 107.32, -.77]
  Object.assign(f.pilot, { x, y, z: name === 'sisters' ? sill : ground(x, y), yaw })
  stand(f.pilot)
  f.rooms?.resume?.(f, 0)
}

// Start each rehearsal from its real summer shift. The seed is independent
// of the pilot's save. A retry reuses the same scene, including the gap.
const rehearsals = {
  mine: [37, 'old-workings'], 'mine-trail': [37, 'old-workings'], 'mine-chimney': [37, 'old-workings'], 'mine-rim': [37, 'old-workings'],
  'line-patrol': [13, 'line-patrol'], 'missing-marker': [34, 'missing-marker'], 'hot-connection': [55, 'hot-connection'],
  'window-seat': [3, 'tour'], 'empty-hook': [29, 'generator'],
  ridge: [19, 'negatives'], washout: [52, 'washout'], 'first-to-notice': [33, ''],
  'first-map': [49, 'first-map', 3], 'new-map': [49, 'new-map', 7],
  'smoke-drill': [7, 'relief'], 'wrong-smoke': [54, 'smoke-test'],
  forest: [50, 'lost'], 'two-whistles': [5, 'lost', 7],
  'orange-cross': [26, 'orange-cross', 7], 'two-flashes': [57, 'two-flashes', 7],
  'dark-pier': [42, 'pier'], 'dark-bank': [54, 'cove'],
  'two-banks': [23, 'two-rolls'], 'one-last-photo': [46, 'ledge'], hoist: [46, 'ledge'],
  'warm-rolls': [23, 'two-rolls'], kestrels: [31, 'kestrels'], sisters: [49, 'park-sisters'],
  bridge: [53, ''], 'broken-bridge': [47, ''], 'last-watch': [60, 'last-watch'], 'breakfast-bag': [59, ''],
  'mail-train': [29, 'old-route', 7], postcards: [40, '', 7], 'pressed-fern': [47, 'fern-book', 7],
  'plant-press': [48, 'plant-press', 7], 'mill-whistle': [57, 'old-mill', 7],
} as const

export function approach(name: string) {
  if (!Object.hasOwn(rehearsals, name)) return
  const [date, id, seed] = rehearsals[name as keyof typeof rehearsals]
  const morning = summerMorning(seed)
  morning.number = date
  const season = morning.season!
  if (name === 'last-watch' || name === 'breakfast-bag' || name === 'bridge')
    season.keepsakes = { power: true, bridge: true, lookout: true, ...(date >= 59 && { roll: true, bread: true, breakfasts: 5 }) }
  if (name === 'empty-hook') season.keepsakes = { power: true }
  if (name === 'two-banks' || name === 'warm-rolls') season.keepsakes = { breakfasts: 2 }
  if (name === 'one-last-photo') season.keepsakes = { timber: true }
  if (name === 'plant-press') season.keepsakes = { fernView: true }
  if (name === 'wrong-smoke') season.cabin = { stage: 'home', roof: 'fixed', stove: 'fixed' }
  if (name === 'last-watch') season.owing = workShare
  season.plan = summerPlan(season, date)
  const f = startDay(morning)
  // A logbook exercise starts mid-flight. Keep the passenger's directions
  // and leave the morning call and optional banter in the regular summer.
  if (exercise(name)) f.day.shift!.exercise = true
  f.time = 3
  checkBoard(f.day, f.time)
  if (name === 'one-last-photo') updateRadio(f.day, f.time + 60)
  if (f.day.jobs.some(j => j.id === id && j.overnight)) {
    wakeForCall(f, {})
    f.time += 5
  }
  if (name === 'breakfast-bag') return f
  if (name === 'postcards') {
    // Start over the engine with the order clock untouched.
    const { x, y, z, height } = subjects.train
    fly(f, x, y + height / Math.tan(cameraTilt), z + height + cameraDrop, -Math.PI / 2, true)
    return f
  }
  if (name === 'bridge' || name === 'broken-bridge') {
    const y = footbridge.y - 9
    Object.assign(f.pilot, { x: footbridge.x, y, z: deck(y), yaw: Math.PI / 2 })
    stand(f.pilot)
    f.rooms = cottageRooms()
    return f
  }
  if (id && !selectJob(f, f.day.jobs.findIndex(j => j.id === id))) throw Error('Missing rehearsal for ' + name)
  const job = f.day.jobs[f.day.selected]
  if (name === 'mail-train') {
    board(f, job)
    fly(f, 550, 313, 100, .43, true)
  } else if (name === 'pressed-fern' || name === 'plant-press') {
    if (name === 'pressed-fern') board(f, job)
    else {
      // Bo has finished the repair. Both clearings are still in reach.
      const { x, y, z } = mechanic(f)!
      Object.assign(f.kit, { x, y, z, delivered: true, shelf: undefined })
      Object.assign(f.day.shift!.service!, { stage: 'fitting', since: f.time })
      f.time += 5
      stepService(f, false)
    }
    // Look down the switchbacks, just outside the sightseeing circle.
    fly(f, subjects.springs.x + 22, subjects.springs.y - 38, 85, 2.1, true)
  } else if (name === 'mill-whistle') {
    board(f, job)
    fly(f, stationMeadow.x, stationMeadow.y, stationMeadow.z + 28, .36, true)
  } else if (name === 'warm-rolls' || name === 'kestrels' || name === 'sisters') {
    onFoot(f, job, name)
  } else if (name === 'one-last-photo') {
    fly(f, 922, 14, 72, -.35, true)
  } else if (name === 'two-banks') {
    board(f, job)
    const site = jobSites().find(p => p.name === 'Box Canyon')!
    fly(f, site.x, site.y, site.z + 45, -Math.PI / 2, true)
  } else if (name === 'last-watch') {
    const site = jobSites().find(p => p.name === 'Fire lookout')!
    fly(f, site.x + 28, site.y, site.z + 32, Math.PI, true)
  } else if (name === 'mine') {
    fly(f, eastShelf.x, eastShelf.y, eastShelf.z + 12, 0, true)
  } else if (name === 'mine-chimney') {
    // Centre the line above the opening, with a continuous descent
    // from the cockpit to the place Sam will clip in on the way out.
    fly(f, chimney.x + .63, chimney.y + 2.5 - f.pilot.side * 1.86, chimney.z + 14, 0, true)
  } else if (name === 'mine-rim') {
    // Put the pilot line on solid rock within a step of the rim.
    fly(f, chimney.x + .63, chimney.y - .76 - f.pilot.side * 1.86, chimney.z + 14, 0, true)
  } else if (name === 'mine-trail') {
    Object.assign(f, { x: eastShelf.x, y: eastShelf.y, z: eastShelf.z, yaw: 0 })
    const x = mineClimb.x, y = mineClimb.y - 3, yaw = Math.PI / 2
    Object.assign(f.pilot, { x, y, z: ground(x, y), yaw })
    stand(f.pilot)
    f.rooms = cottageRooms()
  } else if (name === 'forest') {
    const { x, y, z } = jobSites().find(s => s.name === order(job).from)!
    Object.assign(f, { x, y, z })
    Object.assign(f.pilot, { x: x + 2.37, y: y + .49, z, yaw: -Math.PI / 2 })
    stand(f.pilot)
    f.rooms = cottageRooms()
  } else if (job?.rescue?.call === 'sar') {
    const area = searchArea(order(job).from)!
    const direction = area.y < 0 ? -1 : 1
    fly(f, area.x, area.y - direction * 92, 58, direction * Math.PI / 2, true)
  } else if (job?.rescue) {
    const p = f.staff.find(p => p.profile.id === job.rescue!.id)!
    if (name === 'hoist') {
      // Keep the ledge and the helicopter in view down the valley.
      const yaw = -.55, c = Math.cos(yaw), s = Math.sin(yaw)
      const { along, across } = pilotStation
      fly(f, p.x - 1.32 - along * c + f.pilot.side * across * s,
        p.y - .29 - along * s - f.pilot.side * across * c, p.z + 26, yaw, true)
    } else {
      const yaw = id === 'pier' ? -Math.PI / 2 : 0
      fly(f, p.x - 23 * Math.cos(yaw), p.y - 23 * Math.sin(yaw), p.z + 45, yaw, true)
    }
  } else if (name === 'first-to-notice' || job.terms?.line) {
    const solo = name === 'first-to-notice' || searching(job)
    const site = solo ? sections[0] : station(f.day, job)!
    if (!solo) board(f, job)
    const yaw = site.yaw, offset = solo ? 19 : 8, approach = name === 'line-patrol' ? 18 : 0
    const x = site.x + offset * Math.sin(yaw) - approach * Math.cos(yaw)
    const y = site.y - offset * Math.cos(yaw) - approach * Math.sin(yaw)
    fly(f, x, y, solo ? 43 : name === 'hot-connection' ? site.z + 12 : 34, yaw, solo)
  } else if (f.cargo) {
    const { x, y, z } = f.cargo
    fly(f, x, y, z + 9, f.yaw, true)
  } else if (job.terms?.pass) {
    board(f, job)
    const pass = job.terms.pass
    job.visits = pass === 'ridge' || pass === 'smoke' ? 0 : 1
    const { x, y, z } = jobSites().find(p => p.name === job.terms!.sights![job.visits])!
    if (pass === 'ridge') fly(f, x - 95, y, z + 11, 0, false)
    else if (pass === 'birthday') fly(f, x, y, z + 63, Math.atan2(subjects.dam.y - y, subjects.dam.x - x), false)
    else fly(f, x, y, z + 63, 0, true)
  }
  return f
}
