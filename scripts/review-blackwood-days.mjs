// Exercise the checked-in timeline using the live residents and navigation.
// Simulate the pilot's handoffs, so a route can be reviewed without flying
// the same 12 days for each edit. This never opens the player's save.
import { entrance } from '../src/games/chopperValley/admission.ts'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { checkBoard, settle, updateRadio } from '../src/games/chopperValley/daybook.ts'
import { dt as frame } from '../src/games/chopperValley/flight.ts'
import { checkJobs, jobSites, order, selectJob } from '../src/games/chopperValley/jobs.ts'
import { updateParking } from '../src/games/chopperValley/parking.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { story } from '../src/games/chopperValley/story/book.ts'
import { firstMorning } from '../src/games/chopperValley/workingDay.ts'

const args = process.argv.slice(2)
const reverse = args.includes('--reverse')
const reload = args.includes('--reload')
const dt = args.includes('--full-rate') ? frame : 1 / 20
const filters = args.filter((s) => !['--reverse', '--full-rate', '--reload'].includes(s)).map(Number)
const days = filters.length ? filters : story.days.map((_, i) => i + 1)
if (days.some((n) => !Number.isInteger(n) || n < 1 || n > story.days.length))
  throw Error('Usage: node scripts/review-blackwood-days.mjs [day numbers] [--reverse] [--full-rate] [--reload]')

let reloads = 0
function review(number) {
  let save = JSON.stringify({ morning: { ...firstMorning(), number } })
  const storage = {
    getItem: () => save,
    setItem: (_, text) => {
      save = text
    },
  }
  let session = workingSession(storage)
  let f = session.flight,
    day = f.day
  let nextReload = 37
  const actors = f.staff.map((a) => ({ a, still: 0, x: a.x, y: a.y, z: a.z }))
  const missed = new Map()
  let count = 0
  for (const [id, life] of Object.entries(story.days[number - 1].lives ?? {})) {
    for (const [period, slot] of Object.entries(life)) {
      // A scheduled ride is live at wake-up. Its first location is an
      // origin, with no activities between the request and pickup.
      const scheduled = period === 'morning' && day.jobs.some(job => {
        const task = order(job)
        return job.offer === 'board' && task.kind === 'passenger' && task.party.includes(id)
      })
      if (scheduled) {
        const passenger = actors.find(({ a }) => a.profile.id === id).a
        if (passenger.trip?.period !== 'pickup' ||
            passenger.trip.path.slice(0, -1).some(p => p.wait || p.action))
          throw Error(passenger.profile.name + ' has another errand before pickup')
        continue
      }
      for (const step of slot.steps ?? []) {
        const key = [id, period, step.action].join(' · ')
        missed.set(key, (missed.get(key) ?? 0) + 1)
        count++
      }
    }
  }
  function resume() {
    session.save()
    session = workingSession(storage)
    const next = session.flight
    if (!session.resumed || session.warning || next.time !== f.time)
      throw Error(session.warning || 'Lost progress at ' + f.time.toFixed(1) + ' s')
    for (const watch of actors) {
      const a = watch.a,
        b = next.staff.find((p) => p.profile.id === a.profile.id)
      if (
        !b ||
        Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > 0.01 ||
        a.trip?.period !== b.trip?.period ||
        a.trip?.action !== b.trip?.action ||
        a.trip?.next !== b.trip?.next
      )
        throw Error(a.profile.name + ' changed position or activity on reload at ' + f.time.toFixed(1) + ' s')
      if (a.trip && watch.stop === a.trip.path[a.trip.next - 1]) watch.stop = b.trip.path[b.trip.next - 1]
      watch.a = b
    }
    f = next
    day = f.day
    reloads++
    nextReload += 37
  }
  function tick() {
    if (reload && f.time >= nextReload) resume()
    f.time += dt
    updateRadio(day, f.time)
    if (f.parking.mask) updateParking(f, dt)
    updateStaff(f, dt)
    for (const watch of actors) {
      const { a } = watch,
        j = a.trip
      if (!j) continue
      const distance = Math.hypot(watch.x - a.x, watch.y - a.y)
      if (distance > 10 * dt + 0.03 || Math.abs(watch.z - a.z) > 14 * dt + 0.14)
        throw Error(a.profile.name + ' jumped at ' + f.time.toFixed(1) + ' s')
      watch.x = a.x
      watch.y = a.y
      watch.z = a.z
      if (!j.wait && !j.driving && j.climbing === undefined && j.next < j.path.length && distance < 0.000001) {
        watch.still += dt
        if (watch.still > 8)
          throw Error(
            a.profile.name +
              ' stuck near ' +
              a.x.toFixed(1) +
              ', ' +
              a.y.toFixed(1) +
              ' at ' +
              f.time.toFixed(1) +
              ' s',
          )
      } else watch.still = 0
      if (!j.wait || j.deferred || j.company === 'waiting' || j.elapsed < 0.3) continue
      const part = j.period === 'pickup' ? 'morning' : (j.recovery?.when ?? j.period)
      const stop = j.path[j.next - 1]
      if (watch.stop === stop && watch.action === j.action && watch.part === part) continue
      watch.stop = stop
      watch.action = j.action
      watch.part = part
      const key = [a.profile.id, part, j.action].join(' · ')
      const left = missed.get(key)
      if (left === 1) missed.delete(key)
      else if (left) missed.set(key, left - 1)
    }
  }
  function advance(seconds) {
    for (let i = 0; i < Math.ceil(seconds / dt); i++) tick()
  }
  advance(15)
  checkBoard(day, f.time)
  advance(185)
  const queue = [...day.jobs.keys()]
  if (reverse) queue.reverse()
  while (queue.length) {
    const at = queue.findIndex((i) => day.jobs[i].offer !== 'standby')
    if (at < 0) {
      if (!Number.isFinite(day.radioAt)) throw Error('No reachable booking')
      advance(Math.max(dt, day.radioAt - f.time))
      continue
    }
    const [i] = queue.splice(at, 1),
      task = order(day.jobs[i])
    if (!selectJob(f, i)) throw Error('Could not accept ' + day.jobs[i].id)
    if (task.kind === 'passenger') {
      const guests = task.party.map(id => actors.find(w => w.a.profile.id === id))
      const deadline = f.time + 1800
      for (const guest of guests) {
        while (guest.a.trip.next < guest.a.trip.path.length) {
          if (f.time >= deadline) throw Error(guest.a.profile.name + ' missed pickup')
          tick()
        }
      }
      advance(54)
      // Only the ride and the rescue itself are staged. Every traveller
      // must arrive before the group can be paid and walk on.
      const job = day.jobs[i]
      const site = jobSites().find((s) => s.name === task.to)
      for (const [slot, guest] of guests.entries()) {
        const person = guest.a
        const { x, y, z } = person.injury ? entrance : { ...site, x: site.x + 4.15, y: site.y + [0,-1.6,1.6][slot] }
        Object.assign(guest, { x, y, z })
        Object.assign(person, { x, y, z, trip: undefined })
      }
      job.transport = 'helicopter'
      job.aboard = true
      if (task.sights) job.visits = task.sights.length
      if (job.rescue) job.rescue.stage = 'treated'
      checkJobs(f)
    } else {
      advance(54)
      settle(day, day.jobs[i], task.fare, f.time, task.title)
    }
    if (!day.jobs[i].paid) throw Error('Could not finish ' + day.jobs[i].id)
    advance(90)
  }
  advance(500)
  day.dusk = f.time
  const deadline = f.time + 1800
  const home = ({ a: { trip: j } }) =>
    j &&
    (j.period === 'evening' || j.motion === 'cot') &&
    j.next === j.path.length &&
    !j.deferred &&
    j.company !== 'waiting'
  while (f.time < deadline && !actors.every(home)) advance(1)
  advance(2)
  const late = actors.filter((w) => !home(w)).map((w) => w.a.profile.name)
  if (late.length) throw Error('Unfinished routes for ' + late.join(', '))
  if (missed.size) throw Error('Missed ' + [...missed.keys()].join('\n       '))
  return count
}

let total = 0
for (const n of days) {
  try {
    const count = review(n)
    console.log('Day ' + n + ' · ' + count + ' personal stops · ' + story.days[n - 1].title)
    total += count
  } catch (e) {
    console.error('Day ' + n + ' · ' + e.message)
    process.exitCode = 1
  }
}
if (!process.exitCode)
  console.log(total + ' personal stops, all routes finished (' + (reverse ? 'reverse' : 'posted') + ' order).')
if (reloads) console.log(reloads + ' in-memory saves reloaded during the review.')
