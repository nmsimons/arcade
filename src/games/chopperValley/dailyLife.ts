import { breadDone } from './summerStories.ts'
import { movedIn } from './home.ts'
import { commute, roundTurns, stationPoint } from './commute.ts'
import { local } from './buildings/axes.ts'
import { walkAt } from './buildings/walking.ts'
import { chairFor, sittingTime, takeSeat } from './chairs.ts'
import { begin, locate, journeyFloor, journeyTread, pause, trail, type Journey, type Point } from './errands.ts'
import { bathhouseDoor, stationMeadow } from './lostTimber.ts'
import { deck, footbridge } from './footbridge.ts'
import type { Flight } from './flight.ts'
import { stand } from './footwork.ts'
import { story } from './story/book.ts'
import { beforePickup, onWard } from './story/itinerary.ts'
import { activitiesFor, beforeHandOff, kitHome, runningPace, visitingJo } from './summerLife.ts'
import { draw } from './summerCalendar.ts'
import type { Booking } from './daybook.ts'
import { cabStops } from './serviceRoad.ts'
import { collectRelay } from './hydroRelay.ts'
import { fuelPath } from './fuelStop.ts'
import { stanley } from './stanley.ts'
import { stations } from './destinations.ts'
import type { Activity } from './story/stations.ts'
import { passenger, type Period } from './story/schema.ts'

type Person = Flight['staff'][number]
type PeriodOfWork = NonNullable<Journey['period']>
type Shift = NonNullable<Flight['day']>
const datedStops = (day: Shift, id: string, part: Period) => day.shift && !day.morning.arriving &&
  story.summer?.edition?.stops[day.morning.number]?.[id]?.includes(part) ? story.summer : undefined
const schedule = (day: Shift) => day.shift?.page ?? day.morning.number

function mark(previous: Point, step: Activity, call?: string) {
  const seated = chairFor(step, previous)
  const p = seated ?? (step.at === 'here' ? previous : stationPoint(step.at))
  const yaw = seated?.face ?? (step.at === 'here' ? (previous.face ?? 0) : stations[step.at].yaw)
  const stop = pause(p, step.action, step.seconds ?? 16, yaw, step.motion)
  stop.chair = seated?.chair
  if (step.motion === 'camp' && step.at === 'otter') stop.face = Math.PI
  stop.destination = step.at === 'here' ? previous.destination : stations[step.at].name
  // A fare may be reassigned to a different resident in the editor.
  // Never make the passenger wait for completion of their own trip.
  if (!call) {
    stop.meet = step.meet
    stop.after = step.after
    stop.via = step.via
  }
  return stop
}

// Replacing an itinerary changes where the feet are headed. Only waking
// up places the person at the first mark. A later trip starts on the
// precise patch they were standing on, including after a disembarkation.
export function takeWalk(a: Person, path: Point[], period: Journey['period'], spawn = false) {
  const j = begin(path)
  j.period = period
  if (period === 'pickup') j.beforeRide = path.some((p, i) => i < path.length - 1 && !!p.action && !p.interrupt)
  if (!spawn) j.elapsed = 0
  a.trip = j
  a.floor = (x, y) => journeyFloor(j, x, y)
  a.tread = (x, y) => journeyTread(j, x, y)
  if (spawn) {
    const { x, y, z, face } = path[0]
    Object.assign(a, { x, y, z, yaw: face ?? a.yaw, waiting: 0, crossing: false })
    if (path[0].chair) {
      j.elapsed = sittingTime
      takeSeat(a, j, path[0])
    }
  }
  locate(j, a.x, a.y)
  if (spawn) stand(a)
}

function walk(a: Person, part: PeriodOfWork, stops: Point[], spawn = false) {
  const j = a.trip!
  if (!spawn) {
    const current = j.path[j.next - 1]
    const hold = stops[0]?.relay ? .35 : part === 'care' ? 0.65 : 0.74 + ((a.index * 19) % 37) * 0.19
    const chair = j.wait ? current.chair : undefined
    const { x, y } = chair ? current : a
    const delay = chair ? Math.max(hold, sittingTime) : hold
    stops.unshift(
      pause(
        { lot: j.inside, level: j.inside ? j.level : undefined, terrain: current.terrain, x, y, z: a.z, chair },
        j.action,
        delay,
        a.yaw,
        j.motion ?? 'rest',
      ),
    )
  }
  takeWalk(a, walkBetween(stops), part, spawn)
  // After a declined pickup or a change of plans, today's walk starts
  // where the person actually is. The wake-up itinerary can't recreate it.
  if (!spawn && part === 'morning') a.trip!.rerouted = true
  if (!spawn && j.wait) a.trip!.elapsed = j.elapsed
}

export function walkBetween(stops: Point[]) {
  const path: Point[] = []
  for (const stop of stops) {
    if (path.length) {
      if (stop.via) {
        const [from, to] = cabStops(stop.via)
        path.push(...commute(path.at(-1)!, from).slice(1, -1), from, to)
      }
      if (stop.relay) {
        for (const p of stop.relay.bends) path.push({ ...trail(p.x, p.y), pace: 2.25 })
      } else {
        const leg = commute(path[path.length - 1], stop)
        path.push(...leg.slice(1, -1))
      }
    }
    path.push(stop)
  }
  path[path.length - 1] = { ...path[path.length - 1], wait: Infinity }
  // Use opposite sides of a wide flight in each direction. Never
  // mutate the shared route or move the feet off a narrow staircase.
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1],
      q = path[i]
    if (p.stairs === undefined || p.stairs !== q.stairs || !p.lot) continue
    const width = walkAt(p.lot)(p.stairs).floor.stair!.w
    if (width < 1.34) continue
    const offset = Math.sign(q.y - p.y) * 0.34
    path[i - 1] = { ...p, x: p.x - offset }
    path[i] = { ...q, x: q.x - offset }
  }
  // Preserve the short bends around the pilot and the veranda posts.
  const load = path.findIndex(p => p.relay?.action === 'load')
  const route = load < 0 ? roundTurns(path) : [...path.slice(0, load), ...roundTurns(path.slice(load))]
  // Keep the pace on the saved destination. Reapply it to the curved
  // outdoor route after loading, slowing down at kerbs and doorways.
  const finish = route.at(-1)!
  if (finish.pace) for (let i = 1; i < route.length - 1; i++) {
    const p = route[i]
    if (!p.lot && !p.crossing && !p.climb && Math.hypot(finish.x - p.x, finish.y - p.y) > 5)
      route[i] = { ...p, pace: finish.pace }
  }
  return route
}

// A moved truck or blocked road can change the rest of an errand.
// Rejoin on foot from the actual driver's door, keeping the later stops.
export function finishOnFoot(a: Person, j: Journey) {
  const stops = j.fuel ? [j.path.at(-1)!] : j.path.slice(j.next + 1).filter((p) => p.action)
  if (!stops.length) return
  stops[0] = { ...stops[0], via: undefined }
  walk(a, j.period!, stops)
  a.trip!.passing = j.passing
  a.trip!.wait = 0.6
  stand(a)
}

// Use the quiet end of a shop shift. Leave authored meetings alone,
// even if a customer hasn't made it across town yet. Stagger the two
// visits and let the first driver get back before sending the next.
export function fuelErrand(f: Flight, a: Person, j: Journey) {
  const id = a.profile.car
  if ((id !== 'market' && id !== 'tools') || j.fuel || !j.inside || j.inside !== a.profile.work.lot ||
      j.next !== j.path.length || j.elapsed < 9 || a.injury || a.attention || a.speed ||
      (j.period && j.period !== 'morning' && j.period !== 'afternoon') || f.day?.dusk != null) return
  const morning = f.day?.morning, season = morning?.season
  const number = morning?.number ?? 1
  const gasFirst = number === 1 || !season || draw(season.seed, number, 61, 2) === 0
  const first = gasFirst === (id === 'market')
  let due = first ? 77 : 204
  if (season) {
    // Some days there's only one customer. A reload keeps the same
    // customer and time, regardless of which errands the pilot took.
    if (!first && draw(season.seed, number, 64, 2)) return
    due = first ? 70 + draw(season.seed, number, 62, 118) : 275 + draw(season.seed, number, 63, 292)
  }
  if (f.time < due) return
  const car = f.parking.cars.find(c => c.id === id)
  if (!car || (f.parking.mask & (1 << car.index)) ||
      f.staff.some(p => p.trip?.fuel && p.trip.next < p.trip.path.length)) return
  if (f.day && j.period && activitiesFor(f.day, a.profile.id, j.period, true)) return
  const work = j.path.at(-1)!
  if (work.chair || work.meet || work.after || expectedAtCounter(f, a, j)) return
  takeWalk(a, fuelPath(work, id), j.period)
  a.trip!.fuel = id
}

function stopsFor(steps: Activity[], start: Point, call?: string) {
  let p = start
  return steps.map((step) => (p = mark(p, step, call)))
}

// Nell fishes both banks. Pat walks the same stretch after the fishing
// party leaves. Use a point per metre so the soles follow the sag even
// on the way up, where a low starting height means under the boards.
function riversideWalk(a: Person, day: Shift) {
  const { number, season } = day.morning
  const id = a.profile.id
  if (!season?.keepsakes?.bridge || number < 53 || number > 60 || (id !== 'nell' && id !== 'pat') ||
      day.jobs.some(j => j.terms?.client === id || j.terms?.companions?.includes(id))) return
  const { x, y, half, h } = footbridge
  const path: Point[] = []
  const sign = number % 2 ? 1 : -1
  for (const direction of [sign, -sign]) {
    const bank = trail(x + .28, y - direction * (half + 3), h)
    path.push(pause(bank, id === 'nell' ? 'Watching the trout rise' : 'Following the river trail',
      direction === sign ? 12 : 33, direction * .92, 'look'))
    for (let n = -half; n <= half; n++) {
      const b = y + n * direction
      path.push(trail(x + .28, b, deck(b)))
    }
  }
  path.push(path[0])
  takeWalk(a, path, 'morning', true)
  a.trip!.circuit = true
  return true
}

// Rehearsals can open at a later period. Placement at a mark is
// reserved for staging, just as it is at wake-up in a normal game.
export function stageWork(f: Flight & { day: Shift }, a: Person, part: Period) {
  if (part === 'morning' && riversideWalk(a, f.day)) return
  const j = a.trip!
  const steps = activitiesFor(f.day, a.profile.id, part)
  if (steps) {
    const stops = stopsFor(steps, j.path[j.next - 1])
    const load = f.stagedCargo ?? f.cargo
    if (load && load.lift !== 'return' && part === 'morning')
      for (const [i, step] of steps.entries()) {
        if (step.at === 'generator') Object.assign(stops[i], { x: load.x - 1.8, y: load.y, z: load.z })
      }
    walk(a, part, stops, true)
  } else j.period = part
}

// Free flight has no dated bookings. Use the residents' regular evening
// stops, including their chairs, without starting a working day.
export function startFreeNight(f: Flight) {
  f.fullMoon = true
  f.wildlife.flocks.length = 0
  for (const a of f.staff) {
    const steps = story.cast[a.profile.id]?.routine?.evening
    if (steps?.length) walk(a, 'evening', stopsFor(steps, a.trip!.path[0]), true)
  }
}

export function startPeople(f: Flight & { day: Shift }) {
  f.dog = stanley()
  for (const a of f.staff) stageWork(f, a, 'morning')
}

// Reserve the real passenger, including for a call that has not come
// in yet. Their morning may take them to the meeting place, but an
// unrelated payment can never send them home while the pilot is en route.
export function meetPilot(day: Shift, a: Person, job: Booking, meeting: Point, rescue: boolean) {
  const radio = !!job.call || job.offer === 'standby' || job.offer === 'radio'
  const book = datedStops(day, a.profile.id, 'morning')
  const steps = book ? beforePickup(book, day.morning.number, a.profile.id, rescue, radio) :
    beforeHandOff(day, a.profile.id) ?? beforePickup(story, schedule(day), a.profile.id, rescue, radio)
  if (rescue && !radio) a.injury = (job.terms ?? story.missions[job.id]).injury
  const stops = stopsFor(steps, meeting, job.id)
  if (!rescue && !radio) {
    // A job posted at wake-up has no intervening errands. Start where
    // the person lives or works and head directly to the meeting.
    const start = stops[0]
    if (start && Math.hypot(start.x - meeting.x, start.y - meeting.y) > .05) {
      const { x, y, z, lot, level, terrain, face } = start
      takeWalk(a, walkBetween([{ x, y, z, lot, level, terrain, face }, meeting]), 'pickup', true)
    } else takeWalk(a, [meeting], 'pickup', true)
    return
  }
  // An accident interrupts any earlier activity at the scene. Only
  // the final one should keep the person busy until the radio call.
  if (rescue && radio) for (const stop of stops.slice(0, -1)) stop.interrupt = job.id
  if (stops.length) stops[stops.length - 1].untilCall = job.id
  walk(a, 'pickup', [...stops, meeting], true)
}

// A call interrupts the current activity, even before the pilot accepts.
// Redirect from the resident's actual position. Finish a crossing, stair
// or climb before taking a new bearing from solid ground.
export function leaveForPickup(day: Shift, a: Person, j: Journey) {
  if (j.path.at(-1)?.groceries) {
    j.beforeRide = false
    return
  }
  const job = day.jobs.find(job => {
    const task = job.terms ?? story.missions[job.id]
    return (task?.client === a.profile.id || task?.companions?.includes(a.profile.id)) && passenger(task)
  })
  if (job?.offer === 'standby') return
  const destination = j.path.at(-1)!
  // Errands during a stopover are part of the booking, even on reload.
  if (!job || j.next === j.path.length || job.paid || job.aboard) {
    j.beforeRide = false
    return
  }
  const from = j.path[j.next - 1], to = j.path[j.next]
  if (!j.wait && (j.climbing !== undefined || j.driving || from.stairs !== undefined ||
    to.stairs !== undefined || a.crossing || from.lot !== to.lot || (j.door && !j.inside))) return
  j.beforeRide = false
  if (!j.path.slice(j.next, -1).some(p => p.action)) {
    // Already on the last leg. Do not replace a path around an obstacle.
    if (j.wait) j.wait = from.chair ? Math.min(j.wait, sittingTime) : 0
    return
  }
  const start = j.wait && from.chair ? from : {
    x: a.x, y: a.y, z: a.z, lot: j.inside, level: j.inside ? j.level : undefined, terrain: j.terrain,
  }
  takeWalk(a, walkBetween([start, destination]), 'pickup')
  a.trip!.beforeRide = false
  if (start.chair) {
    a.trip!.elapsed = j.elapsed
    a.trip!.wait = sittingTime
  }
}

// The host starts the exchange when the visitor actually reaches
// the counter or table. Chatting to the pilot can delay the visitor.
export function meeting(f: Flight, a: Person, j: Journey, stop: Point) {
  const other = f.staff.find((b) => b.profile.id === stop.meet)
  const present =
    other && other.trip?.wait && other.speed < 0.1 && other.trip.inside === j.inside && inEarshot(a, j, other)
  if (present && other) {
    if (j.company !== 'present') {
      j.company = 'present'
      j.action = stop.action!
      j.motion = stop.motion
      j.elapsed = stop.chair ? Math.min(j.elapsed, sittingTime) : 0
      j.facing = Math.atan2(other.y - a.y, other.x - a.x)
    }
    return f.conversation?.id === stop.meet
  }
  if (j.company === 'present') {
    j.company = 'left'
    j.facing = undefined
    if (j.next < j.path.length) j.wait = Math.min(j.wait, stop.chair ? sittingTime : 0.65)
    else {
      j.action = 'Taking a break'
      j.motion = 'rest'
      if (!stop.chair) j.elapsed = 0
    }
  } else if (!j.company) {
    j.company = 'waiting'
    j.action = 'Waiting for ' + (other?.profile.name.split(' ')[0] ?? stop.meet)
    j.motion = 'rest'
  }
  return j.company === 'waiting'
}

function inEarshot(a: Person, j: Journey, b: { x: number; y: number; z: number }) {
  if (Math.abs(a.z - b.z) >= 0.7 || (b.x - a.x) ** 2 + (b.y - a.y) ** 2 >= 2.82 ** 2) return false
  // People can chat across a counter or a dining table, but a wall
  // between adjacent rooms should keep the appointment pending.
  const lot = j.inside
  return !lot || walkAt(lot)(j.level).across(local(lot, a.x, a.y), local(lot, b.x, b.y))
}

function atTable(a: Person, j: Journey, p: Point) {
  return j.inside === p.lot && inEarshot(a, j, p.chair ? { ...p.chair, z: p.z } : p)
}

// A visitor who got there first should still find the shopkeeper.
// Only reserve the actual appointment, never an unrelated stop later
// in the day. Release both parties if the plan changed under them.
export function expectedAtCounter(f: Flight, a: Person, j: Journey) {
  for (const other of f.staff) {
    const route = other.trip
    if (!route || other === a || route.period !== j.period) continue
    for (let i = route.next - 1; i < route.path.length; i++) {
      const p = route.path[i]
      if (p.meet !== a.profile.id || !atTable(a, j, p)) continue
      // Two people already together can have another appointment here
      // at dusk. Let them both step into it instead of each holding the
      // other on the final second of the previous activity.
      const next = j.path[j.next]
      if (i === route.next && next?.meet === other.profile.id && atTable(other, route, next)) continue
      if (i >= route.next || (route.wait && !route.company)) return true
    }
  }
  return false
}

function coming(f: Flight, host: Person, j: Journey, id: string) {
  const visitor = f.staff.find((b) => b.profile.id === id)
  if (!visitor) return false
  const route = visitor.trip
  if (!route) return true
  if (
    j.period === 'afternoon' &&
    (route.period === 'morning' || route.period === 'pickup' || route.period === 'arrival')
  )
    return true
  for (let i = route.next - 1; i < route.path.length; i++) {
    const p = route.path[i]
    if (p.action && (i >= route.next || route.wait) && atTable(host, j, p)) return true
  }
  return false
}

// Jobs can come in or be finished in either order. An unrelated payment
// can start the afternoon, but can't put a missing part in someone's hand.
export function awaitingWork(day: Shift, j: Journey, stop: Point) {
  const { mission, when } = stop.after!
  const job = day.jobs.find((b) => b.id === mission)
  if (job && !job.closed && (job.offer === 'standby' || (when !== 'offered' && job.offer) || (when === 'paid' && !job.paid))) {
    if (!j.deferred) {
      const title = (job.terms ?? story.missions[mission]).title
      j.deferred = true
      j.action =
        (when === 'offered'
          ? 'Waiting for the call'
          : when === 'accepted'
            ? 'Waiting for the pilot'
            : 'Waiting for delivery') +
        ' · ' +
        title
      j.motion = when === 'offered' ? 'rest' : 'look'
    }
    return true
  }
  if (j.deferred) {
    j.deferred = false
    j.action = stop.action!
    j.motion = stop.motion
    j.elapsed = stop.chair ? Math.min(j.elapsed, sittingTime) : 0
  }
  return false
}

export function pendingCall(day: Shift, a: Person, id: string) {
  const job = day.jobs.find((j) => j.id === id)
  if (!job) return false
  if (job.offer === 'standby') return true
  const mission = job.terms ?? story.missions[job.id]
  if (mission?.injury) a.injury = mission.injury
  return false
}

export function heading(j: Journey) {
  if (j.driving)
    return j.driving.phase === 'enter'
      ? 'Getting into the truck'
      : j.driving.phase === 'exit'
        ? 'Parking the truck'
        : 'Driving to the valve house'
  if (j.climbing !== undefined) {
    const climb = j.path[j.next - 1].climb
    return climb === 'ladder' ? 'On the lookout ladder' : 'Climbing pitch ' + climb
  }
  for (let i = j.next; i < j.path.length; i++) {
    const destination = j.path[i].destination
    if (destination) return (j.path[i].pace ? 'Running to ' : 'Walking to ') + destination.split(' · ')[0]
  }
}

export function approaching(a: Person) {
  const j = a.trip
  if (j?.period !== 'pickup' || j.next === j.path.length) return false
  const meeting = j.path.at(-1)!
  return !!j.inside || !!a.speed || Math.hypot(a.x - meeting.x, a.y - meeting.y) > 1.2
}

export function reportForDuty(a: Person, point: Point) {
  const j = a.trip!
  const from = j.path[j.next - 1],
    to = j.path[j.next]
  // Finish crossing a sill, stair or climbing pitch before turning
  // back. A route planned from a sloping tread starts on the wrong floor.
  if (
    to &&
    (j.climbing !== undefined ||
      j.driving ||
      from.stairs !== undefined ||
      to.stairs !== undefined ||
      from.lot !== to.lot ||
      (j.door && !j.inside))
  ) {
    j.recall = point
    return
  }
  walk(a, 'care', [point])
}

// Start the patient's part of the examination after Sal's initial checks.
// A late return to base must not skip straight to the evening activity.
export function bedsideActivity(f: Flight, a: Person, part: Period) {
  const j = a.trip
  if (!f.day || j?.motion !== 'cot') return
  const book = datedStops(f.day, a.profile.id, part)
  const activity = onWard(book ?? story, book ? f.day.morning.number : schedule(f.day), a.profile.id, part)
  j.action = activity.action
  j.recovery = { when: part, motion: activity.motion }
}

export function continueDay(f: Flight, a: Person, part: Period) {
  const j = a.trip!,
    day = f.day!
  if (j.circuit || (j.fuel && j.next < j.path.length)) return
  if (j.motion === 'cot') {
    if (part !== 'evening' || j.elapsed < 28 || j.recovery?.when === part) return
    const doctor = f.staff.find((b) => b.profile.id === 'sal')?.trip
    if (doctor?.period === 'care') return
    bedsideActivity(f, a, part)
    return
  }
  if (a.profile.id === 'june' && breadDone(day) && j.wait && j.period && j.period !== 'evening' &&
      j.next === j.path.length && j.inside === stations.bread.lot) {
    walk(a, j.period, [mark(j.path[j.next - 1], visitingJo)])
    return
  }
  // Jason can hand back the key after Kit has already settled in at Evie’s.
  if (j.period === 'evening' && a.profile.id === 'kit' && j.next === j.path.length && j.wait &&
      j.inside === stations.kitBed.lot && j.path[j.next - 1].chair && movedIn(day)) {
    walk(a, 'evening', [mark(j.path[j.next - 1], kitHome)])
    return
  }
  if (!j.period || j.period === part || !j.wait || a.speed > 0.01) return
  if (j.period === 'evening' && (j.path.at(-1)?.groceries || day.jobs.some(b => b.id === 'crew-in' && b.paid &&
      (a.profile.id === b.terms?.client || b.terms?.companions?.includes(a.profile.id))))) return
  const id = a.profile.id
  if (j.period === 'pickup') {
    if (!day.shift || j.next < j.path.length || !day.jobs.some(b => b.closed &&
        (b.terms?.client === id || b.terms?.companions?.includes(id)))) return
    j.action = 'Making other plans'
    j.motion = 'look'
    j.period = 'arrival'
    j.elapsed = 0
    return
  }
  if (j.period === 'morning' || j.period === 'afternoon') {
    const current = j.path[j.next - 1]
    // The pilot sets the pace of the day. Finish a personal errand
    // even when two payments arrive within seconds of one another.
    if (current.meet && j.company === 'waiting' && !coming(f, a, j, current.meet)) {
      j.company = 'left'
      // A final appointment has no next stride. Keep its unbounded
      // wait until the next period actually supplies a destination.
      if (j.next < j.path.length) j.wait = Math.min(j.wait, current.chair ? sittingTime : 0.67)
    }
    if (j.company === 'waiting' || j.deferred) return
    if (activitiesFor(day, id, j.period, true) && (j.next < j.path.length || j.elapsed < 8)) return
    if (expectedAtCounter(f, a, j) || j.path.slice(j.next).some((p) => p.via)) return
  }
  if (j.period === 'care') {
    const rescue = day.jobs.find((job) => job.rescue)
    if (!rescue?.paid || j.next < j.path.length || j.elapsed < 24) return
    const r = rescue.rescue!
    if (r.admission) {
      const patient = f.staff.find((b) => b.profile.id === r.id)?.trip
      if (r.stage !== 'treated' || patient?.motion !== 'cot' || patient.elapsed < 26) return
    }
  }
  if (j.period === 'arrival') {
    if (j.elapsed < 7) return
    if (id === 'ines' && day.jobs.some(b => b.paid && b.id === 'fern-book' && b.terms?.to === stationMeadow.name)) {
      const { x, y, z } = bathhouseDoor
      const stop = pause(trail(x, y, z), 'Studying a fern by the bathhouse', Infinity, -1.1, 'kneel')
      stop.pace = 2.45
      walk(a, 'afternoon', [stop])
      return
    }
    if (id === 'jo' || id === 'june') {
      const bank = day.jobs.find(job => job.paid && job.breakfastBank)?.breakfastBank
      if (bank) {
        // Take the same trail a pilot can walk. June crosses from Box
        // Canyon with the basket. Jo waits where the path meets the bridge.
        const head = stationPoint('bridgeHead')
        const start = id === 'jo' && bank === 'south' ? stationPoint('bivouac') :
          trail(head.x + (id === 'june' ? 1.52 : 3.3), head.y, head.z)
        const stop = id === 'june' ? pause(start, 'Handing out warm rolls', Infinity, Math.PI, 'talk') :
          pause(start, 'Watching the river from the trail', Infinity, bank === 'south' ? -2.1 : 1.8, 'look')
        if (id === 'june') stop.basket = true
        walk(a, 'afternoon', [stop])
        return
      }
    }
  }
  // A passenger delivered to base can land at the very instant dusk
  // starts. Let them finish their errand before heading home.
  if (part === 'evening' && j.period !== 'afternoon' && activitiesFor(day, id, 'afternoon', true))
    part = 'afternoon'
  const steps = activitiesFor(day, id, part)
  if (steps) {
    const stops = stopsFor(steps, j.path[j.next - 1])
    if (part === 'afternoon' && id === 'ken') collectRelay(f, a, stops)
    if (j.period === 'arrival') stops.at(-1)!.pace = runningPace(day, id)
    walk(a, part, stops)
  }
  else j.period = part
}
