// The endpoints of a Hydro booking are both Dam works. Measure the work
// in between, including a separate search flight for a missing marker.
// This is a test pilot, never imported by the game.
import assert from 'node:assert/strict'
import { checkBoard } from '../src/games/chopperValley/daybook.ts'
import { engine } from '../src/games/chopperValley/engine.ts'
import { jobSites, jobVia, selectJob } from '../src/games/chopperValley/jobs.ts'
import { connection, highLine, markerIndex, missingBall, outstanding, searching, sections, station } from '../src/games/chopperValley/lineSurvey.ts'
import { leaveErrand } from '../src/games/chopperValley/passenger.ts'
import { startDay } from '../src/games/chopperValley/workingDay.ts'
import { precisionPilot } from './blackwood-reference-flight.mjs'

const works = jobSites().find(p => p.name === 'Dam works')
const cache = new Map()

export function lineRoute(day, job, measured) {
  const work = job.terms.line
  const index = work === 'marker' ? markerIndex(day.morning.season.seed, day.morning.number) :
    work === 'connection' ? connection(day).name : ''
  const key = [work, index, job.visits, measured].join(' ')
  if (!cache.has(key)) {
    // Without --fly use a rough middle span duration. The full run
    // reuses only identical inspection, clamp or ball assignments.
    const seconds = work === 'marker' ? job.visits ? 195 : 390 : work === 'patrol' ? 312 : 181
    cache.set(key, measured ? flyLine(day.morning, job.id) : { ticks: seconds * 60, litres: seconds * .172 })
  }
  return cache.get(key)
}

function flyLine(morning, id) {
  const f = startDay(morning)
  f.time = 3
  checkBoard(f.day, f.time)
  assert.ok(selectJob(f, f.day.jobs.findIndex(j => j.id === id)))
  const job = f.day.jobs[f.day.selected]
  const startFuel = f.engine.fuel
  const { tick, go } = precisionPilot(f, id)

  function depart() {
    Object.assign(f, { x: works.x, y: works.y, z: 0, yaw: 0, grounded: true, rpm: 1, lever: 0, autoHover: false })
    Object.assign(f.pilot, { mode: 'seated', x: works.x, y: works.y, z: 0, yaw: 0, focus: 0 })
    f.engine = { ...engine(false), fuel: f.engine.fuel }
    f.rooms.resume(f, 0)
    go({ ...works, z: 44 })
  }

  function home() {
    go({ x: f.x, y: f.y, yaw: f.yaw, z: 44 })
    const via = jobVia(f)
    if (via) go({ ...via, z: 44 })
    go({ ...works, z: 44 })
    go({ ...works, z: -.7 }, 'land')
    assert.ok(Math.hypot(f.x - works.x, f.y - works.y) < 4)
  }

  if (searching(job)) {
    depart()
    go({ ...sections[0], z: 43 })
    for (const { x, y, yaw } of sections) {
      go({ x: x + 18 * Math.sin(yaw), y: y - 18 * Math.cos(yaw), z: 43, yaw }, 'hold')
      tick({ camera: true })
      assert.ok(f.lineLens)
      const slot = highLine[f.lineLens.span].balls.indexOf(missingBall(f.day))
      if (slot < 0) tick({ closeLens: true })
      else {
        tick({ right: slot - 1 })
        tick({ camera: true })
        break
      }
    }
    assert.equal(job.visits, 1)
    home()
  }
  const ken = f.staff.find(a => a.profile.id === 'ken')
  assert.ok(ken)
  f.staff.splice(f.staff.indexOf(ken), 1)
  leaveErrand(f, ken)
  f.riders.push({ person: ken, mode: 'riding', side: 1, path: [], clock: 0, wait: 0, ground: 0 })
  depart()
  const via = jobVia(f)
  if (via) go({ ...via, z: 44 })
  const p = station(f.day, job)
  go({ x: p.x + 11 * Math.sin(p.yaw), y: p.y - 11 * Math.cos(p.yaw), z: 37, yaw: p.yaw + .71 })
  while (outstanding(job)) {
    const done = job.visits
    go(station(f.day, job), 'hold')
    for (let i = 0; i < 460 && done === job.visits; i++) tick()
    assert.equal(job.visits, done + 1)
  }
  home()
  return { ticks: f.day.engineTicks, litres: startFuel - f.engine.fuel }
}
