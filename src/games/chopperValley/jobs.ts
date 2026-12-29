import dialogue from './gameDialogue.ts'
import { cargoHint, cargoName, generator } from './tether.ts'
import { roadStops } from './roadStops.ts'
import { admit, cot, entrance, inTreatment, onDuty, treatmentCot } from './admission.ts'
import { exitGoal } from './buildings/exitGoal.ts'
import type { Goal } from './goals.ts'
import { atWinch, winchGoal } from './rescueWinch.ts'
import { carriedToHospital } from './carry.ts'
import { belowRidge, chimneyHover, hookSpot, mineFloor, wayOut } from './mine.ts'
import { searchAreas, searchContact, sweeping } from './backcountry.ts'
import { rescueStart, rescueGoal, rescueTask, southApproach, updateRescue } from './rescue.ts'
import type { WorkingFlight } from './workingDay.ts'
import { noteCompany, touristRate } from './tourists.ts'
import { acceptOffer, assignments, dayClear, focusJob, missionUpdate, offDuty, pending, settle, type Booking } from './daybook.ts'
import { rememberJob } from './conversation.ts'
import { story } from './story/book.ts'
import { dayMissions, isRescue, offRoad, party, partyNames, serviceFor, travelLabel, winds, type Mission, type RescueType } from './story/schema.ts'
import { price } from './story/rates.ts'
import { brief } from './story/brief.ts'
import { pads } from './valley.ts'
import { pitch, trailhead } from './northWoods.ts'
import { dam } from './lake.ts'
import { profileFor } from './residents.ts'
import { homeLot, parkedForNight } from './home.ts'
import { mainStreet, onForecourt, riverside } from './district.ts'
import { begin, journeyFloor, pause, trail, type Motion } from './errands.ts'
import { afterFlight } from './summerLife.ts'
import { collection, filterBench, filterRecipient } from './consignments.ts'
import { towerLadder } from './lookout.ts'
import { liftedAt, parcels, stowedAt, transferDuration, type Parcel } from './supplies.ts'
import { crown, descent, northBank } from './summit.ts'
import { handleMark, passengerCapacity, pickupVehicle, riderFor, slider, underAircraft } from './boarding.ts'
import { stand } from './footwork.ts'
import { injuryLabel, type Injury } from './injury.ts'
import { dt, type Flight } from './flight.ts'
import { approaching, meetPilot, startPeople, takeWalk, walkBetween } from './dailyLife.ts'
import { stationPoint } from './commute.ts'
import { lodgeDoor } from './camp.ts'
import { shiftMark, visitingFriends } from './shiftGuide.ts'
import { highLine, lineBend, lineSite, markerIndex, outstanding, searching, station, westBend } from './lineSurvey.ts'
import { lineHint, surveyHint, workLine } from './lineWork.ts'
import { followSight, outTheWindow, passengerCue, takeBirthdayPhoto, viewFloor, windowHint } from './passengerView.ts'
import { fieldFor, fieldHint } from './fieldSurvey.ts'
import { byStation, readLedger, springPickup, stationStop, visitingOffice } from './timberTrips.ts'
import { bathhouseDoor, mailTrain, springMeadow, stationMeadow, steamPools, trestle } from './lostTimber.ts'
import { flightPath, passBearing, passHint, timberBends } from './timberRoute.ts'
import { canyonPass, deliveredRelay, secondPass, updateHydroDeparture } from './firstWeek.ts'
import { beginScene } from './exchanges.ts'

type Building = (typeof riverside)[keyof typeof riverside]
type Person = Flight['staff'][number]
type Spot = { x: number; y: number; z: number }
type Freight = { kind: 'freight'; parcel: Parcel } & (
  | { porch: Building; bench: boolean }
  | { drop: (typeof remoteDrops)[string] }
)
type BookingInfo = {
  title: string
  client: Person['profile']['id']
  party: Person['profile']['id'][]
  from: string
  to: string
  fare: number
  flight: boolean
  charter: boolean
  travel: string | undefined
  request: string
  weather: Mission['weather']
  contacts: Mission['contacts']
} & (
  | Freight
  | { kind: 'sling' }
  | { kind: 'passenger'; side: number; plan: string; arrival: string; sights?: string[]; call?: RescueType; injury?: Injury;
      waitingPose?: Mission['waitingPose']; arrivalPose?: Mission['arrivalPose']; clue?: string; eitherBank?: true }
)

// Physical handoffs beyond the road. Keep them clear of the pad so
// the pilot can see the marker and walk up with a parcel from any door.
const remoteDrops: Record<string, Spot & { name: string; label: string; approach: string }> = {
  'Box Canyon': { x: 1064, y: 80, z: 6, name: 'foot of the south wall', label: 'Wall', approach: 'below the south wall' },
  'Fire lookout': { x: towerLadder.x + 1.1, y: towerLadder.y + .8, z: towerLadder.base,
    name: 'foot of the lookout ladder', label: 'Ladder', approach: 'in the clearing below the tower' },
  'Lake shore': { x: -1053, y: -274, z: 26, name: 'east cottage', label: 'Cottage', approach: 'south of the cottages' },
  'South cove': { x: -1264, y: 249, z: 25, name: 'cabin', label: 'Cabin', approach: 'northwest of the cabin' },
  'Spruce hollow': { x: pitch.x, y: pitch.y + 3, z: 0, name: 'orange tent', label: 'Tent', approach: 'east of the tent' },
  'Fox ridge': { x: trailhead.x, y: trailhead.y + 1.5, z: 0, name: 'trail sign', label: 'Trail', approach: 'west of the trail' },
}

// A booking refers to a real address or one particular resident. The
// dispatch copy, chart, interaction and receipt all use the same record.
function bookingInfo(m: Mission, radio = false, agreed?: number): BookingInfo {
  const { title, from, to, weather, contacts } = m
  const fare = agreed ?? price(m, jobSites(), radio).fare
  const passengers = party(m) as BookingInfo['party']
  const service = serviceFor(m)
  const info = {
    title, client: passengers[0], party: passengers, from, to, fare, request: brief(m), weather, contacts,
    flight: service === 'flight' || service === 'charter' || m.type === 'sar',
    charter: service === 'charter' || m.type === 'sar', travel: travelLabel(m),
  }
  if (m.type === 'sling') return { ...info, kind: 'sling' }
  if (m.type === 'freight') {
    const parcel = m.parcel!
    const drop = remoteDrops[to]
    if (drop) return { ...info, kind: 'freight', parcel, drop }
    const bench = to === 'Logging camp'
    const porch = bench ? riverside.mess : to === 'Dam works' ? riverside.powerhouse : riverside.shearing
    return { ...info, kind: 'freight', parcel, porch, bench }
  }
  const call = isRescue(m.type) ? m.type : undefined
  return {
    ...info, kind: 'passenger', side: m.side!, plan: m.plan!, arrival: m.arrival!,
    waitingPose: m.waitingPose, arrivalPose: m.arrivalPose, ...(m.eitherBank && { eitherBank: true }),
    ...(call && { call, clue: m.clue }), ...(m.injury && { injury: m.injury }),
    ...(m.sights && { sights: m.stopover ? [m.stopover, ...m.sights] : m.sights }),
  }
}

export type JobId = string
const roster = story.days.map(dayMissions)

export function firstBooking(id: JobId) {
  return roster.findIndex((list) => list.includes(id)) + 1
}

export function bookings(day: number) {
  return roster[(day - 1) % roster.length]
}

export function offers(day: number) {
  return assignments(story.days[(day - 1) % story.days.length])
}

const retainedOrders = new WeakMap<Booking, BookingInfo>()
export function order(job: Booking): BookingInfo {
  if (!job.terms && !job.call && (job.agreed === undefined || job.agreed === jobs[job.id]?.fare)) return jobs[job.id]
  let saved = retainedOrders.get(job)
  if (!saved) {
    saved = bookingInfo(job.terms ?? story.missions[job.id], !!job.call, job.agreed)
    retainedOrders.set(job, saved)
  }
  return saved
}
export function client(job: Booking) {
  return profileFor(order(job).client)
}
export function passengerNames(job: Booking, short = false) {
  const name = (who: string) => {
    const full = profileFor(who).name
    return short ? full.split(' ')[0] : full
  }
  return partyNames(order(job).party.map(name))
}

export function caller(job: Booking) {
  const id = order(job).contacts?.find(c => c.role === 'caller')?.person
  if (id) return profileFor(id)
}
export function incomingMessage(job: Booking) {
  const task = order(job)
  if (job.community === 'return') return 'Market day · Meet Miho and Ken back at Town green'
  if (job.terms?.hitch) return client(job).name.split(' ')[0] + ' · ' + dialogue.incidental.passengerHitch.replace('{destination}', task.to)
  if (task.kind === 'passenger' && task.call) return 'Rescue call for ' + client(job).name + ' · ' + task.from
  return 'Late request at ' + task.from + ' · ' + (caller(job) ?? client(job)).name
}
export function introduction(job: Booking) {
  if (job.terms?.line) return job.terms.line === 'patrol' ? 'Line inspector at Dam works' : 'Line technician at Dam works'
  const person = client(job)
  if (!person.visitor) return person.job
  const home = person.home
  if (home.number !== undefined) return 'Guest at ' + mainStreet.hotel.name + ', room ' + (11 + home.number)
  const role = person.id === 'doug' ? 'Climber' : person.id === 'lou' ? 'Birdwatcher' : person.job
  return role + ' at ' + home.name + ', Canyon Camp'
}

export function jobRoute(job: Booking) {
  const work = order(job)
  if (job.terms?.line) {
    if (job.terms.line === 'marker' && !job.visits) return ['High line', work.from, 'Repair', work.to]
    return [work.from, job.terms.line === 'patrol' ? 'Seven pylons' : 'High line', work.to]
  }
  return [work.from, ...(work.kind === 'passenger' ? work.sights ?? [] : []), work.to]
}

// A navigation fix only. Leave the top of the big climb bare granite.
const summitFix = { name: 'Granite crown', x: descent[0][0] + 2, y: descent[0][1] - 1, z: crown - 0.143 }
let fixes: typeof pads
export const jobSites = () => (fixes ??= [...pads, summitFix, northBank, stationMeadow, springMeadow, mailTrain, trestle, steamPools, ...searchAreas])
export const jobs: Record<JobId, BookingInfo> =
  Object.fromEntries(Object.entries(story.missions).map(([id, mission]) => [id, bookingInfo(mission)]))
const site = (name: string) => jobSites().find((p) => p.name === name)!
export function routeSites(job: Booking) {
  if (!job.terms?.line) return jobRoute(job).map(site)
  // Follow the bends around the western hills. The same corridor serves
  // the trip home and is independent of the missing marker's location.
  return [site(job.terms.from), ...[highLine[0].start, ...highLine.map(s => s.end)].map(({ x, y, z }, i) =>
    ({ x, y, z, name: i === 0 ? 'Works gantry' : i === highLine.length ? 'Tunnel gantry' : 'Pylon ' + i }))]
}
// A weather forecast belongs to the ground along the route, even if
// another fare is selected. Taper into it over 200 m to avoid a step in
// cyclic response. The manual free-flight wind is a valley-wide floor.
const corridors = new WeakMap<Booking, ReturnType<typeof jobSites>>()
export function routeWind(f: WorkingFlight, ambient: number) {
  let wind = ambient
  for (const job of f.day.jobs) {
    const speed = winds[order(job).weather ?? 'calm']
    if (speed <= wind) continue
    let path = corridors.get(job)
    if (!path) {
      path = flightPath(routeSites(job))
      corridors.set(job, path)
    }
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i]
      const dx = b.x - a.x, dy = b.y - a.y
      const x = f.x - a.x, y = f.y - a.y
      const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)))
      const u = Math.max(0, Math.min(1, (260 - Math.hypot(x - dx * t, y - dy * t)) / 200))
      wind = Math.max(wind, speed * u * u * (3 - 2 * u))
    }
  }
  return wind
}
const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y)
const porch = (b: Building) => ({ x: b.x, y: b.y + b.d / 2 + 1.15, z: b.lot.z })
const dropPoint = (task: Freight) => 'drop' in task ? task.drop : porch(task.porch)
const deliveryRadius = 3.25
const inRange = (pos: Spot, goal: Spot, range: number) =>
  distance(pos, goal) <= range && Math.abs(pos.z - goal.z) < 0.42

// Replace the day's ordinary errand in place. No second copy of a guest
// remains in the hotel or tent while the real person is in the aircraft.
export function waitHere(a: Person, spot: Spot, yaw: number, action: string, motion: Motion = 'read') {
  const point = pause(belowRidge(spot) ? { x: spot.x, y: spot.y, z: spot.z } : trail(spot.x, spot.y, spot.z), action, Infinity, yaw, motion)
  const trip = begin([point])
  Object.assign(a, {
    x: point.x,
    y: point.y,
    z: point.z,
    yaw,
    trip,
    crossing: false,
    waiting: 0,
    speed: 0,
    vx: 0,
    vy: 0,
  })
  a.floor = (x, y) => journeyFloor(trip, x, y)
  a.tread = undefined
  stand(a)
}

function meetingPoint(f: WorkingFlight, task: Extract<BookingInfo,{kind:'passenger'}>, companion = 0) {
  const landing=site(task.from)
  const spot=task.call && task.call!=='medevac'
    ? rescueStart(task.call, f.day.morning.number, task.from, f.day.morning.season?.seed)
    : task.from === springMeadow.name && task.client === 'ines' ? bathhouseDoor
    : {...landing,x:landing.x+7.5*task.side,y:landing.y + [0, -1.6, 1.6][companion],yaw:task.side>0?Math.PI:0}
  const motion = task.call ? task.injury?.kind === 'head' ? 'rest' : 'signal' : task.waitingPose ?? 'read'
  return pause({...(task.call === 'mine' ? spot : trail(spot.x,spot.y,spot.z)),destination:task.from},
    companion ? 'Waiting with ' + profileFor(task.client).name : task.plan,
    Infinity, spot.yaw, companion ? 'watch' : motion)
}

function prepare(f: WorkingFlight, job: Booking, opening = false) {
  const task = order(job)
  if (task.kind === 'sling') {
    f.cargo = f.stagedCargo
    f.stagedCargo = null
    return
  }
  if (task.kind === 'freight') return
  const person = f.staff.find((a) => a.profile.id === task.client)!
  const meeting = meetingPoint(f, task)
  for (let i = 1; i < task.party.length; i++) {
    const partner = f.staff.find(a => a.profile.id === task.party[i])!
    if (opening || partner.trip?.period !== 'pickup') takeWalk(partner, [meetingPoint(f, task, i)], 'pickup', true)
  }
  if (opening || person.trip?.period !== 'pickup') takeWalk(person,[meeting],'pickup',true)
  if (job.tour === 'breakfast') person.trip!.path.at(-1)!.basket = true
  person.injury = task.injury
  if (task.call) {
    job.rescue = { call: task.call, id: task.client, stage: 'search', trail: [] }
    if (task.call === 'mine') job.rescue.resting = f.time - 1
    onDuty(f, job.rescue, opening)
    // Acceptance changes the rescue state. Never relocate the person
    // the pilot may already be standing next to.
    takeWalk(person,[{...meeting,x:person.x,y:person.y,z:person.z}],'pickup')
    person.trip!.period=undefined
    if (task.call === 'mine') person.floor = mineFloor
  }
}

function slingPickup(f: WorkingFlight, origin: ReturnType<typeof site>) {
  // Leave the load, the mechanic and the hook approach clear of
  // both vehicles, even when the aircraft's long tail points into the yard.
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
  const positions = origin.name === 'Logging camp' ? [[12, -2], [0, 0], [6, 8], [-6, -8]] :
    [[0, 0], [8, 0], [0, -8], [0, 8], [8, -8], [8, 8]]
  for (const [dx, dy] of positions) {
    const x = origin.x + dx, y = origin.y + dy
    const u = x - f.x, v = y - f.y
    const along = u * c + v * s
    if (along > -10 && along < 5.8 && Math.abs(u * s - v * c) < 4.5) continue
    if (Math.hypot(x - f.truck.x, y - f.truck.y) < 5) continue
    return { ...origin, x, y }
  }
  return origin
}

export function setUpJobs(f: WorkingFlight) {
  const { number, season } = f.day.morning
  if (number === 34 && season && season.keepsakes?.reported === markerIndex(season.seed)) {
    const marker = f.day.jobs.find(j => j.terms?.line === 'marker')
    if (marker && !marker.visits) marker.visits = 1
  }
  // The crew can work on the generator before the pilot checks the
  // board. Only an accepted booking enables the sling and hook.
  const load = f.day.jobs.find(job => order(job).kind === 'sling')
  if (load) {
    const { from, to } = order(load)
    f.stagedCargo = generator(slingPickup(f, site(from)), site(to), load.terms?.lift)
  }
  if (f.day.jobs.length || f.day.shift) startPeople(f)
  let parcel: Parcel | null = null
  let counter: string | undefined
  for (const job of f.day.jobs) {
    const task = order(job)
    if (job.id === 'lost' && !job.overnight && task.kind === 'passenger' && task.call === 'sar' && task.client === 'lou')
      f.day.dawn = null
    // A posted fare stays the same across a save, even if the story changes.
    job.agreed ??= task.fare
    if (task.kind === 'freight' && job.offer !== 'standby') {
      parcel = task.parcel
      counter = task.from
    } else if (!job.offer) prepare(f, job, true)
    else if (task.kind === 'passenger' && job.community !== 'return') {
      task.party.forEach((id, i) => {
        const person = f.staff.find(a => a.profile.id === id)!
        if (job.id === 'crew-out') {
          takeWalk(person, walkBetween([lodgeDoor(i), meetingPoint(f, task, i)]), 'pickup', true)
        } else if (job.community === 'market' || job.id === 'crew-in') {
          takeWalk(person, [meetingPoint(f, task, i)], 'pickup', true)
        } else if (task.call === 'mine' || task.call === 'sar') {
          takeWalk(person, [meetingPoint(f, task)], 'pickup', true)
          if (task.call === 'mine') person.floor = mineFloor
        } else meetPilot(f.day, person, job, meetingPoint(f, task, i), !!task.call)
      })
    }
  }
  const { x, y, z, yaw, shelf } = collection(parcel ?? 'relay', counter)
  Object.assign(f.kit, { freight: parcel, x, y, z, yaw, shelf })
}

// Accepting a second booking must not reset an existing journey, a
// suspended load, or a patient already in the helicopter.
export function selectJob(f: WorkingFlight, index: number) {
  const job = f.day.jobs[index]
  if (!job || !pending(job) || job.offer === 'standby') return false
  if (acceptOffer(f.day, job, f.time)) {
    const task = order(job)
    if (task.kind === 'freight' && !f.kit.freight) {
      const { x, y, z, yaw, shelf } = collection(task.parcel, task.from)
      Object.assign(f.kit, { freight: task.parcel, x, y, z, yaw, shelf })
    }
    prepare(f, job)
  }
  focusJob(f.day, index)
  return true
}

export function booked(f: Flight, id: string) {
  return (
    !f.day ||
    f.day.jobs.some(
      (j) =>
        !j.paid && !j.offer && !searching(j) &&
        order(j).kind === 'passenger' &&
        order(j).party.some(who => who === id) &&
        (!j.rescue || (j.rescue.resting === undefined && (j.rescue.stage === 'guide' || j.rescue.stage === 'pickup'))),
    )
  )
}

const seconds = 1.6
// A pass along the railway should follow the track. Its two views are
// only 56 m apart, closer than one ordinary sightseeing circle.
const sightRadius = (name: string) =>
  name === mailTrain.name || name === trestle.name ? 26 : name === steamPools.name ? 33 : 85
function observe(f: WorkingFlight, job: Booking, name: string) {
  const stop = site(name)
  const range = distance(f, stop)
  if (range > sightRadius(name)) return 'approach'
  const height = f.z - stop.z
  if (height > 100) return 'lower'
  if (height < viewFloor(job, name)) return 'higher'
  if (Math.hypot(f.vx, f.vy) > 21) return 'slower'
  const correction = windowHint(f, job, name, range)
  if (correction) return correction
  return job.dwell > 0 ? 'watch' : 'start'
}

function taskFor(f: WorkingFlight, id: string) {
  return riderFor(f, id)?.person ?? f.staff.find((a) => a.profile.id === id)
}

// The east end of the hospital forecourt is beyond the shared pad's
// drop-off radius. Someone getting out there is already at the door.
function landingFor(p: Spot, task: Extract<BookingInfo, { kind: 'passenger' }>) {
  return task.eitherBank && distance(p, site('Box Canyon')) < 48 ? 'Box Canyon' : task.to
}
function atDropoff(p: Spot, task: Extract<BookingInfo, { kind: 'passenger' }>, radius = 19) {
  // A hospital run still ends at its own door, not at the kerb.
  const kerb = task.call ? undefined : roadStops[task.to]
  return inRange(p, site(landingFor(p, task)), radius) || (!!kerb && inRange(p, kerb, radius)) ||
    (!!task.call && !!task.injury && onForecourt(p.x, p.y) && Math.abs(p.z - entrance.z) < .42)
}

export function atPassengerStop(f: Flight, person: Person, position: Spot = person) {
  return f.day?.jobs.some(job => {
    const task = order(job)
    return !job.paid && job.aboard && !outstanding(job) && task.kind === 'passenger' &&
      task.party.includes(person.profile.id) &&
      (stationStop(job) ? byStation(position) : !task.sights?.[job.visits] && atDropoff(position, task))
  })
}

// Miho and Ken leave the aircraft, shop and return on foot. Accepting
// the return early must never teleport a shopper or skip the counter.
export function shopping(f: Flight, job: Booking) {
  return job.community === 'return' && !job.aboard && order(job).party.some(id => {
    const j = f.staff.find(a => a.profile.id === id)?.trip
    return j?.period === 'pickup' && j.path.at(-1)?.groceries && j.next < j.path.length
  })
}

function shop(f: WorkingFlight, person: Person, index: number) {
  const backHome = f.day.jobs.find(b => b.community === 'return')
  if (!backHome) return
  const flight = order(backHome)
  if (flight.kind !== 'passenger') return
  const counter = stationPoint(index ? 'apples' : 'basket')
  const stop = pause(counter, index ? 'Choosing apples' : 'Collecting the orders', 6, index ? 0 : Math.PI, 'list')
  const back = { ...meetingPoint(f, flight, index), groceries: true, pace: 2.35 }
  const start = trail(person.x, person.y, person.z)
  takeWalk(person, walkBetween([start, stop, back]), 'pickup')
}

export function checkJobs(f: WorkingFlight) {
  const { day, kit } = f
  updateHydroDeparture(f)
  for (const job of day.jobs) {
    if (job.offer === 'radio' && job.terms?.hitch && distance(f.pilot, site(job.terms.from)) > 95) {
      job.closed = 'unneeded'
      job.offer = 'board'
      if (day.transmission === job.id) delete day.transmission
      if (dayClear(day)) day.finished = f.time
      continue
    }
    if (job.paid || job.offer) continue
    const task = order(job)
    if (task.kind === 'sling') {
      if (!f.cargo?.delivered) continue
    } else if (task.kind === 'freight') {
      if (kit.transfer || kit.delivered || kit.freight !== task.parcel) continue
      // Loading the case or changing your mind at the pad isn't a journey.
      if (kit.place === 'truck' && Math.abs(f.truck.speed) > 0.5 && !task.flight) job.transport = 'truck'
      if (kit.place === 'aboard' && !f.grounded) job.transport = 'helicopter'
      if (kit.place !== 'ground' || (task.flight && job.transport !== 'helicopter')) continue
      if ('bench' in task && task.bench) {
        if (kit.shelf !== filterBench().shelf || !inRange(kit, filterBench(), 0.05)) continue
      } else if (!inRange(kit, dropPoint(task), deliveryRadius)) continue
      kit.delivered = true
      if (job.id === 'relay' && task.client === 'ken' && task.to === 'Dam works') deliveredRelay(f)
    } else {
      if (job.rescue && f.carry?.person.profile.id === task.client) {
        if (f.carry.move?.kind !== 'lift') {
          const { x, y, z, yaw } = f.pilot
          Object.assign(f.carry.person, { x, y, z, yaw })
        }
        if (job.aboard && atDropoff(f.pilot, task)) carriedToHospital(f, job.rescue)
        continue
      }
      const rider = riderFor(f, task.client)
      const guest = taskFor(f, task.client)
      if (!guest) continue
      if (job.rescue) updateRescue(f, job, guest, dt)
      const riding = rider?.mode === 'riding' && task.party.every(id => {
        const seat = riderFor(f, id)
        return seat?.mode === 'riding' && !seat.slide && !!seat.truck === !!rider.truck
      })
      const flying = riding && !rider.truck && !f.grounded && f.pilot.mode === 'seated'
      if (flying || (!task.flight && riding && rider.truck && f.pilot.mode === 'driving' && Math.abs(f.truck.speed) > 0.5)) {
        job.aboard = true
        job.transport = flying ? 'helicopter' : 'truck'
        noteCompany(f, job)
      }
      if (outstanding(job)) {
        workLine(f, job, !!flying, dt)
        continue
      }
      if (stationStop(job)) {
        if (job.aboard && !rider && readLedger(f, guest)) {
          job.visits++
          missionUpdate(day, day.jobs.indexOf(job), f.time,
            'Vera · ' + dialogue.incidental.veraDate)
        }
        continue
      }
      const next = task.sights?.[job.visits]
      const fernTrip = job.id === 'fern-book' && day.shift
      const lookingOut = fernTrip && (rider?.outlook ?? 0) >= .68
      if (next) {
        const look = flying && !fieldFor(job) && observe(f, job, next)
        if (look && day.jobs[day.selected] === job) followSight(f, job, site(next), look === 'approach', dt)
        // It takes twice as long to see much from the wrong side of the cabin.
        // A pass along the railway is too short to ask for a turn as well.
        const clear = sightRadius(next) < 85 || job.terms?.pass || outTheWindow(f, task.party, site(next))
        job.dwell = look === 'start' || look === 'watch' ? job.dwell + (clear ? dt : dt / 2) : 0
        if (job.dwell >= seconds) {
          const photo = job.terms?.pass === 'birthday' && next === 'Dam works'
          if (photo && day.shift) day.shift.birthday = takeBirthdayPhoto(f)
          if (lookingOut) fernTrip.fernView = true
          job.visits++
          job.dwell = 0
          delete job.viewCall
          if (job.id === 'two-rolls' && next === 'Box Canyon' && day.shift && day.morning.number === 4) {
            canyonPass(f)
            continue
          }
          // The wayfinder already advances to the next stop. Only break
          // in for a choice or something the passenger actually noticed.
          const remark = task.eitherBank ? 'June · ' + dialogue.incidental.juneBank :
            job.id === 'old-route' && next === mailTrain.name ? 'Abe · ' + dialogue.incidental.abeEngine :
            fernTrip && next === steamPools.name && !lookingOut ? 'Ines · ' + dialogue.incidental.inesSteam :
            undefined
          if (remark) missionUpdate(day, day.jobs.indexOf(job), f.time, remark)
        }
        continue
      }
      if (flying && job.id === 'two-rolls' && day.shift?.firstWeek?.canyon) {
        const look = observe(f, job, 'Box Canyon')
        secondPass(f, look === 'start' || look === 'watch', dt)
      }
      // The normal pass can finish while Ines is still bracing. Lingering
      // or coming around for a second look gives her time to relax.
      if (lookingOut && !fernTrip.fernView && flying && job.visits && task.sights?.[0]) {
        const look = observe(f, job, task.sights[0])
        if (look === 'start' || look === 'watch') fernTrip.fernView = true
      }
      // The fee is earned only after a trip and both boots have left the vehicle. A flyover or a pilot arriving alone fails.
      if (!job.aboard || task.party.some(id => riderFor(f, id))) continue
      const r = job.rescue
      if (r?.stage !== 'treated' && !atDropoff(guest, task)) continue
      if (r && guest.injury && r.stage !== 'treated') {
        if (r.stage === 'pickup') {
          r.stage = 'escort'
          missionUpdate(day, day.jobs.indexOf(job), f.time, 'Walk ' + guest.profile.name.split(' ')[0] + ' to the hospital entrance')
        }
        continue
      }
      if (r) admit(f, r, guest, task.arrival)
      else {
        const arrived = task.party.map(id => taskFor(f, id)).filter((p): p is Person => !!p && atDropoff(p, task))
        if (arrived.length !== task.party.length) continue
        if (task.eitherBank) {
          const bank = landingFor(guest, task)
          if (arrived.some(a => landingFor(a, task) !== bank)) continue
          job.breakfastBank = bank === 'Box Canyon' ? 'south' : 'north'
        }
        for (const person of arrived) {
          if (job.community === 'market') {
            shop(f, person, arrived.indexOf(person))
            continue
          }
          if (job.id === 'crew-in') {
            const i = arrived.indexOf(person)
            const spot = pause(lodgeDoor(i), task.arrival, Infinity, Math.PI, 'talk')
            takeWalk(person, walkBetween([trail(person.x, person.y, person.z), spot]), 'evening')
            continue
          }
          const motion = day.shift && job.terms ? afterFlight(day.morning.number, job.id, job.terms, person.profile.id) :
            task.arrivalPose ?? 'watch'
          waitHere(person, person, person.yaw, task.arrival, motion)
          const trip = person.trip!
          trip.period = 'arrival'
          trip.elapsed = 0
          if (task.eitherBank && person.profile.id === 'june') trip.path[0].basket = true
          if (job.community === 'return') {
            trip.path[0].groceries = true
            trip.period = 'evening'
          }
          if (motion === 'talk' || job.terms?.pass === 'birthday') {
            const other = arrived.find(a => a !== person)
            if (other) trip.facing = Math.atan2(other.y - person.y, other.x - person.x)
          }
        }
      }
    }
    settle(day, job, task.fare, f.time, task.title, task.kind === 'passenger' ? touristRate(f, job, task) : 0)
    if (day.morning.number === 42 && job.rescue?.id === 'jo') beginScene(f, 'bakery', { near: 'jo' })
    for (const id of task.party) rememberJob(f, id, job.id)
  }
}

export function destination(f: WorkingFlight, job: Booking) {
  const alternate = southApproach(f, job.rescue)
  if (alternate) return alternate
  const task = order(job)
  if (task.kind === 'sling') return f.cargo && (f.cargo.line || distance(f.cargo, f.cargo.to) < 11) ? task.to : task.from
  if (task.kind === 'freight') {
    if (f.kit.place === 'ground' && f.kit.shelf) return task.from
    return task.to
  }
  if (!task.party.some(id => riderFor(f, id))) {
    if (job.terms?.stopover && job.aboard && task.sights?.[job.visits]) return job.terms.stopover
    if (springPickup(job) && f.day.invitation?.id === job.id && byStation(f)) return stationMeadow.name
    return job.aboard ? landingFor(f, task) : task.from
  }
  return task.sights?.[job.visits] ?? landingFor(f, task)
}

// The heights that suit the view a passenger has asked for, once it's close.
export function viewBand(f: WorkingFlight) {
  const job = f.day.jobs[f.day.selected]
  if (!job || job.offer || !job.aboard || !pending(job) || stationStop(job) || fieldFor(job)) return
  const task = order(job)
  const sight = task.kind === 'passenger' && task.sights?.[job.visits]
  if (!sight) return
  const stop = site(sight)
  if (distance(f, stop) > sightRadius(sight)) return
  return { low: stop.z + viewFloor(job, sight), high: stop.z + 100 }
}

// How far to the place where this leg of the job ends on the ground.
export function landingRange(f: WorkingFlight) {
  const job = f.day.jobs[f.day.selected]
  const active = !!job && !job.offer && pending(job)
  if (active) {
    const task = order(job)
    if (searching(job) || job.terms?.line || (task.kind === 'passenger' && job.aboard && !stationStop(job) && task.sights?.[job.visits])) return
  }
  const goal = searchContact(f, job) ?? jobSites()[jobSite(f)]
  return goal && distance(f, goal)
}
// Home at Riverside with nobody left to fly today. Whoever is aboard gets
// out here, and any call still to come keeps the turbine ready.
export function lastLanding(f: WorkingFlight) {
  const { day } = f
  if (!f.grounded) return false
  if (day.finished != null && !f.rider) return parkedForNight(f)
  if (!inRange(f, site('Riverside'), 14)) return false
  const endsHere = (job: Booking) => {
    const task = order(job)
    if (task.kind === 'freight') return f.kit.place === 'aboard' && f.kit.freight === task.parcel && task.to === 'Riverside'
    return task.kind === 'passenger' && !!job.aboard && !outstanding(job) && !stationStop(job) &&
      !task.sights?.[job.visits] && atDropoff(f, task)
  }
  return day.jobs.some(job => job.paid || (pending(job) && endsHere(job))) &&
    day.jobs.every(job => !pending(job) || (job.overnight && job.offer === 'standby') || (!job.offer && endsHere(job)))
}
// Getting out here is part of the job, or there's no job to interrupt.
export function leavingHere(f: WorkingFlight) {
  const job = f.day.jobs[f.day.selected]
  if (!job || job.offer || !pending(job)) return true
  const range = landingRange(f)
  return range !== undefined && range < 24
}

export function jobSite(f: WorkingFlight) {
  const mark = shiftMark(f)
  if (mark) return jobSites().findIndex(p => p.name === mark.pad)
  if (f.day.finished != null || offDuty(f.day)) return 0
  const job = f.day.jobs[f.day.selected]
  return job && !job.offer ? jobSites().indexOf(site(destination(f, job))) : -1
}

// The direct bearing between Riverside and South cove cuts across a high
// ridge. Guide the pilot through the river gap without requiring a flyover.
const damCrossing = { x: dam.x, y: dam.y, z: dam.crest, name: 'Over the dam' }
export function rescueCrossing(job: Booking) {
  return job.rescue && order(job).from === 'South cove' ? damCrossing : undefined
}
export function routeBend(f: WorkingFlight, goal: { x: number; y: number }) {
  if (f.pilot.mode !== 'seated') return
  const bend = timberBends(f, goal)[0]
  if (bend) return bend
  if ((goal.x < dam.x - 30 && f.x > dam.x + 30) ||
      (goal.x > dam.x + 30 && f.x < dam.x - 30)) return damCrossing
}
export function jobVia(f: WorkingFlight, job = f.day.jobs[f.day.selected]) {
  if (f.pilot.mode === 'seated' && job?.rescue?.call === 'mine' &&
      (job.rescue.stage === 'search' || job.rescue.stage === 'guide') &&
      distance(f, chimneyHover) < 195) return chimneyHover
  if (f.day.shift && f.pilot.mode === 'seated') {
    const active = job && !job.offer && pending(job)
    const goal = active ? lineSite(f, job) ?? site(destination(f, job)) : shiftMark(f) ?? jobSites()[jobSite(f)]
    const via = goal && routeBend(f, goal)
    if (via) return via
    if (active && job.terms?.line && !searching(job) && f.z < 85) return lineBend(f, goal)
  }
  if (!job || job.offer) return
  const r = job.rescue
  if (!r || !rescueCrossing(job) || job.paid || offDuty(f.day) || f.pilot.mode !== 'seated') return
  if (r.stage === 'search' && f.x > dam.x + 30) return damCrossing
  const rider = riderFor(f, r.id)
  if (rider && !rider.truck && rider.mode === 'riding' && f.x < dam.x - 30)
    return damCrossing
}

// Point to the actual latch in use, even when the fare is sitting
// across the bench or the group is filing in through a single door.
function nextDoor(f: Flight, task: BookingInfo) {
  const guests = f.riders.filter(r => task.party.includes(r.person.profile.id))
  return guests.find(r => r.mode === 'waiting' || r.mode === 'coming') ??
    guests.find(r => r.mode === 'boarding' || r.slide) ??
    guests.find(r => !r.getOut && r.mode === 'riding') ?? guests[0]
}

// The next stop for a flight accepted at the wheel is the aircraft,
// wherever the pilot last parked it. On foot, keep real handoffs available.
function toAircraft(f: WorkingFlight, job: Booking, task: BookingInfo) {
  if (!task.flight || job.paid || job.rescue?.call === 'sar') return false
  if (f.pilot.mode === 'driving') return true
  if (f.pilot.mode !== 'walking' || task.kind !== 'passenger' || job.aboard || f.day.invitation?.id === job.id ||
      nextDoor(f, task) || (springPickup(job) && byStation(f))) return false
  const guest = taskFor(f, task.client)
  // A trip that only requires flying its last leg can still start with
  // a local passenger getting into the SUV. A charter cannot.
  return !guest || distance(guest, f.pilot) >= 47 || !pickupVehicle(f, guest, task)
}

export function jobHint(f: WorkingFlight, job: Booking, pad = false): string {
  if (!job || job.offer) return 'Check the job board'
  if (searching(job)) return surveyHint(f, pad)
  if (f.carry && job.rescue) {
    const a = f.carry.person
    const name = a.profile.name.split(' ')[0]
    const r = job.rescue
    if (f.carry.winch) return f.carry.winch.phase === 'board' ? 'Secure ' + name + ' in the rear seat' :
      'Rescue hoist · Ride up with ' + name
    const hoist = !f.rooms?.cut && winchGoal(f)
    if (r.stage === 'escort' && !hoist) {
      if (inTreatment(f)) return 'Hand ' + name + ' over to Sal'
      return f.rooms?.cut ? 'Treatment · Last door on the left' : 'Carry ' + name + ' to the hospital entrance'
    }
    if (hoist) {
      if (atWinch(f)) return 'Clip in with ' + name + ' for the lift'
      if (!f.mine.inside) return 'Carry ' + name + ' to the pilot line'
      if (hoist.label === 'Hoist') return 'Bring ' + name + ' under the chimney to clip in'
      if (hoist.label === 'Shallows') return 'Wade through the shallows with ' + name
      if (hoist.label === 'Rails' || hoist.label === 'Rock slope') return 'Follow the rails back to the slope with ' + name
      return 'Follow the water uphill to the chimney'
    }
    if (f.mine.inside) return distance(f.pilot, hookSpot) < 3 ?
      'Set ' + name + ' down · Climb out and hover above the chimney' :
      'Carry ' + name + ' uphill · Hover above the chimney for a hoist'
    const goal = rescueGoal(f, r, a)
    if (goal.label === 'Shore') return 'Carry ' + name + ' back along the pier'
    if (goal.label === 'Bridge') return 'Carry ' + name + ' across the suspension bridge'
    return 'Carry ' + name + ' to either rear cabin door'
  }
  if (job.paid) return 'Complete'
  const { kit, pilot: p } = f
  const task = order(job)
  if (toAircraft(f, job, task)) {
    const instruction = p.mode !== 'driving' ? 'Take the helicopter' :
      distance(f.truck, f) < 22 ? 'Switch to the helicopter' : 'Drive to the helicopter'
    if (task.kind !== 'passenger' || job.aboard || nextDoor(f, task)) return instruction
    const who = task.party.length > 1 ? passengerNames(job, true) : client(job).name
    return instruction + ' · Meet ' + who + ' at ' + task.from
  }
  if (task.kind === 'sling') return cargoHint(f, f.cargo!)
  // Idle keeps the turbine ready for the next leg. After the last one, shut down.
  const last = lastLanding(f)
  const park = f.grounded && p.mode === 'seated' &&
    (f.engine.stage === 'running' || (last && (f.engine.stage === 'cooling' || f.engine.stage === 'idle')))
  const parked = (then: string) => (last ? 'Shut down before ' : 'Select ground idle before ') + then
  if (task.kind === 'freight') {
    const target = dropPoint(task)
    const item = parcels[task.parcel].name
    const name = task.parcel === 'relay' ? 'case' : item
    if (kit.place === 'ground' && kit.shelf) return 'Pick up the ' + item + ' from ' + collection(task.parcel, task.from).where
    if ('drop' in task) {
      const mark = task.drop.name
      if (job.transport !== 'helicopter' && (kit.place === 'ground' || kit.place === 'hands') && distance(kit, target) < 66)
        return 'Helicopter required · Fly the ' + name + ' in before delivery'
      if (kit.place === 'truck') return distance(f.truck, f) < 22
        ? 'Take the ' + name + ' from the tailgate to a rear cabin door'
        : 'Drive back to the helicopter · The road ends before ' + task.to
      if (kit.place === 'ground') return distance(kit, target) < 66
        ? 'Move the ' + name + ' to the ' + mark : 'Collect the ' + name + ' where you left it'
      if (kit.place === 'hands') {
        const metres = distance(p, target)
        if (metres < 2.7) return 'Set down the ' + name + ' here'
        if (metres < 66) return mark[0].toUpperCase() + mark.slice(1) + ' · ' + Math.round(metres) + ' m'
        if (distance(p, f) < 22) return 'Load the ' + name + ' at a rear cabin door'
        return 'Load the ' + name + ' at the SUV tailgate or a rear helicopter door'
      }
      if (distance(f, target) > 53 || !f.grounded) return 'Fly to ' + task.to + ' · Land ' + task.drop.approach
      return park ? parked('unloading') : 'Unload the ' + name + ' at a rear cabin door'
    }
    if (kit.place === 'ground') {
      if (task.bench && inRange(kit, target, 49) && filterRecipient(f, job)) return 'Bring the carton to Mel in the mess hall'
      if (task.bench && inRange(kit, target, 49))
        return 'Take the ' + name + ' inside to ' + filterBench().where
      if (inRange(kit, target, 49)) return 'Move the ' + name + ' to the marked spot on the porch'
      return 'Collect the ' + item + ' where you left it'
    }
    if (kit.place === 'hands' && task.bench && distance(p, target) < 66) {
      if (filterRecipient(f, job)) return 'Bring the carton to Mel in the mess hall'
      return f.rooms?.cut?.lot === task.porch.lot
        ? 'Put the ' + name + ' on ' + filterBench().where
        : 'Take the ' + name + ' inside the logging camp mess'
    }
    if (kit.place === 'hands')
      return distance(p, target) < 66
        ? 'Set the ' + name + ' down in the rectangle on the porch'
        : 'Load the ' + name + ' at the SUV tailgate or a rear helicopter door'
    const road = kit.place === 'truck'
    const vehicle = road ? f.truck : f
    if (distance(vehicle, target) < 53) {
      if (!road && park) return parked('unloading the ' + name)
      if (p.mode === 'walking')
        return road ? 'Take the ' + name + ' from the tailgate' : 'Unload the ' + name + ' at a rear cabin door'
      if (!road && f.grounded) return 'Step out to unload the ' + name
      return road ? 'Park near ' + task.porch.name : 'Land at ' + task.to
    }
    return (road ? 'Drive to ' : 'Fly to ') + task.to + ' · ' + task.porch.name
  }
  const rider = nextDoor(f, task)
  const first = rider && rider.mode !== 'riding' ? rider.person.profile.name.split(' ')[0] : passengerNames(job, true)
  const guest = taskFor(f, task.client)
  const via = jobVia(f, job)
  if (via && passBearing(via)) return passHint(via, f.z)
  if (via === westBend) return f.z < 32 ? 'Climb above the wires · Follow the line to West bend' :
    'Round West bend for ' + (lineSite(f, job)?.name ?? task.to)
  if (via && via !== chimneyHover) return job.rescue?.stage === 'search'
    ? 'Fly over the dam to South cove · ' + first + (task.injury ? ' · ' + injuryLabel(task.injury) : '')
    : 'Fly ' + first + ' over the dam to ' + task.to
  if (!rider) {
    if (shopping(f, job)) return 'Miho and Ken are shopping · Meet them back at Town green'
    if (guest && stationStop(job) && visitingOffice(guest))
      return guest.trip?.inside ? 'Vera is checking the ledger in the ticket office' : 'Follow Vera to the ticket office'
    if (guest && springPickup(job) && byStation(f)) {
      if (f.day.invitation?.id === job.id) return 'Meet Ines back at the helicopter by the station'
      if (distance(p, guest) < 16) return 'Invite Ines to walk back up to the station'
      return park ? parked('stepping out') : 'Follow the rails west and take the switchbacks down to the bathhouse'
    }
    if (f.day.invitation?.id === job.id && guest) {
      if (task.party.length + f.riders.length > passengerCapacity) return 'Make room for ' + first
      if (guest.trip?.inside) return 'Leave the way out clear for ' + first
      const vehicle = pickupVehicle(f, guest, task)
      if (!vehicle) return (task.charter || offRoad.has(task.from) ? 'Land near ' : 'Bring the SUV or land near ') + first
      if (p.mode !== 'walking') return 'Park and step out for ' + first
      if (vehicle === 'heli' && underAircraft(f, guest.x, guest.y))
        return 'The tail is in ' + first + '’s way · Turn the helicopter'
      return 'Leave a clear path to the ' + (vehicle === 'truck' ? 'passenger' : 'rear') + ' door for ' + first
    }
    if (park && !sweeping(job) && via !== chimneyHover && distance(f, searchContact(f, job) ?? site(task.from)) < 24) return parked('stepping out')
    if (guest && visitingOffice(guest)) return 'Invite Vera back aboard for the flight over Mill yard'
    if (springPickup(job)) return guest && distance(p, guest) < 22 && p.mode === 'walking'
      ? 'Invite Ines aboard outside the bathhouse' : 'Meet Ines at the bathhouse · Land by the springs or walk down from the station'
    if (job.rescue && guest) {
      const help = rescueTask(f, job.rescue, guest, task.clue, task, pad)
      if (help) return help
    }
    if (guest && approaching(guest) && distance(p, guest) > 12 && distance(p,site(task.from))<65)
      return first + ' is on the way to ' + task.from
    if (!guest || (!job.aboard && distance(p, guest) > 48))
      return 'Meet ' + client(job).name + ' at ' + task.from
    const vehicle = pickupVehicle(f, guest, task)
    if (!vehicle) return (task.charter || (!job.aboard && offRoad.has(task.from)) ? 'Land' : 'Bring the SUV or land') + ' within 20 m of ' + first
    return 'Walk over to ' + first + (vehicle === 'truck' ? ' and invite them into the SUV' : ' and invite them aboard')
  }
  if (rider.truck) {
    if (rider.mode === 'coming') return 'Leave the ' + (rider.side > 0 ? 'right' : 'left') + (rider.front ? ' front' : ' rear') + ' door clear for ' + first
    if (rider.mode === 'boarding') return first + ' is boarding' + (p.mode === 'walking' ? ' · Use the driver’s door' : '')
    if (rider.mode !== 'riding' || rider.getOut) return 'Give ' + first + ' room to step out'
    const here = !!job.aboard && !task.sights?.[job.visits] && atDropoff(f.truck, task, 14)
    if (here && p.mode !== 'driving') return 'Give ' + first + ' room to step out'
    if (p.mode !== 'driving' || f.truck.shotgun)
      return first + (task.party.length > 1 ? ' are' : ' is') + ' in the SUV · Take the driver’s seat'
    if (here) return (rider.person.injury ? 'Park and step out to help ' : 'Park to drop off ') + first
    if (task.call && task.injury && distance(f.truck, entrance) < 50)
      return 'Drive ' + first + ' to the covered hospital entrance'
    if (!task.flight) return 'Drive ' + first + ' to ' + task.to + (roadStops[task.to] ? ' · ' + roadStops[task.to].where : '')
    return distance(f.truck, f) < 16
      ? 'Park and step out · ' + first + ' will change to the helicopter'
      : 'Drive ' + first + ' to the helicopter · Keep the rear doors clear'
  }
  const door = (rider.side > 0 ? 'right' : 'left') + ' rear door'
  if (rider.mode === 'coming' || rider.mode === 'waiting')
    return slider(f, rider.side).open
      ? 'Leave the ' + door + ' clear for ' + first
      : 'Open the ' + door + ' for ' + first + ' · Approach that side'
  if (rider.mode === 'boarding') return first + ' is boarding'
  if (rider.mode !== 'riding' || rider.getOut) return 'Give ' + first + ' room to step out'
  if (job.terms?.line) {
    const site = station(f.day, job)
    if (site) return lineHint(f, site, job.dwell)
  }
  const sight = task.sights?.[job.visits]
  if (sight && stationStop(job)) {
    if (!job.aboard || !byStation(f)) return 'Land in the clearing north of Lost Timber station'
    if (park) return parked('letting Vera off')
    return p.mode === 'seated' ? 'Step out to let Vera visit the ticket office' : 'Open the ' + door + ' for Vera'
  }
  if (sight) {
    if (f.grounded) return 'Take ' + first + ' up for a view of ' + sight
    const field = fieldFor(job)
    if (field) return f.day.selected === f.day.jobs.indexOf(job) ? fieldHint(f, field, pad) : 'Track this flight to inspect ' + sight
    const state = observe(f, job, sight)
    const floor = viewFloor(job, sight)
    if (['approach', 'higher', 'lower', 'slower', 'start', 'watch'].includes(state))
      return passengerCue(f, task.party, site(sight), state, floor, job.dwell / seconds,
        sightRadius(sight) < 85 || !!job.terms?.pass, job.viewCall)
    return state
  }
  if (!job.aboard || !inRange(f, site(landingFor(f, task)), 14) || (p.mode === 'seated' && !f.grounded))
    return task.eitherBank ? 'Land at North bank or in Box Canyon' : 'Fly ' + first + ' to ' + task.to
  if (park) return parked('letting ' + first + ' off')
  if (rider.assisted) return p.mode === 'seated' ? 'Step out to help ' + first : 'Lift ' + first + ' out at the ' + door
  return p.mode === 'seated' ? 'Step out to let ' + first + ' off' : 'Open the ' + door + ' for ' + first
}

type Waypoint = Spot & Pick<Goal, 'subject' | 'drop' | 'door'> & { label: string; bearing?: boolean; height?: number; vehicle?: boolean; route?: boolean }

export function waypoint(f: WorkingFlight, booking?: Booking): Waypoint | undefined {
  const { day, kit, pilot, truck } = f
  const job = booking ?? day.jobs[day.selected]
  if (f.mine.inside && (job?.rescue?.call !== 'mine' || job.rescue.admission || job.paid)) return wayOut(f)
  const mark = !booking && shiftMark(f)
  if (mark) return mark
  if (!booking && visitingFriends(f)) return
  if (offDuty(day)) return { ...homeLot(day), door: homeLot(day), label: 'Home' }
  if (day.finished != null) return { ...site('Riverside'), label: 'Base' }
  if (!job || job.offer) return
  if (searching(job)) return { x: f.x, y: f.y, z: f.z, vehicle: true, label: 'Heli' }
  if (f.carry && job.rescue) return rescueGoal(f, job.rescue, f.carry.person)
  const task = order(job)
  if (toAircraft(f, job, task)) return { x: f.x, y: f.y, z: f.z, vehicle: true, label: 'Heli' }
  const rider = nextDoor(f, task)
  if (task.kind === 'freight') {
    const target = dropPoint(task)
    if (kit.place === 'ground') {
      if (kit.shelf && !f.rooms?.contains(kit.x, kit.y, kit.z))
        return { ...collection(task.parcel, task.from).entrance, label: parcels[task.parcel].label }
      return { x: kit.x, y: kit.y, z: kit.z, subject: kit, label: parcels[task.parcel].label }
    }
    if ('bench' in task && task.bench && kit.place === 'hands' && f.rooms?.cut?.lot === task.porch.lot) {
      const mel = filterRecipient(f, job)
      if (mel) return { x: mel.x, y: mel.y, z: mel.z, subject: mel, label: 'Mel' }
      const bench = filterBench()
      return { ...bench, height: bench.shelf, drop: { parcel: task.parcel, yaw: bench.yaw }, label: 'Bench' }
    }
    if ('drop' in task) {
      if (kit.place === 'hands' && distance(pilot, target) < 66)
        return { ...target, drop: { parcel: task.parcel, yaw: Math.PI / 2 }, label: task.drop.label }
    }
    if (kit.place === 'aboard' && pilot.mode === 'walking' && f.grounded && distance(f, target) < 53) {
      // Either rear door works. Guide the pilot to the one on their side.
      const side = (pilot.y - f.y) * Math.cos(f.yaw) - (pilot.x - f.x) * Math.sin(f.yaw) >= 0 ? 1 : -1
      return { ...handleMark(f, side), z: f.z, subject: slider(f, side), label: 'Unload' }
    }
    const tailgate = { x: truck.x - 2.9 * truck.c, y: truck.y - 2.9 * truck.s, z: truck.z, vehicle: true, label: 'SUV' }
    const delivering = kit.place === 'hands' && distance(pilot, target) < 66
    // Show the address as soon as the case is loaded. Once parked at
    // the destination, point back to the tailgate until it's unloaded.
    const byRoad = kit.place === 'truck' && (pilot.mode === 'driving' ||
      (distance(pilot, truck) < 6 && distance(truck, target) >= 53))
    if ('porch' in task && (delivering || byRoad)) {
      const { lot } = task.porch
      // On the road, use the name on the job. The porch matters on arrival.
      const label = byRoad && distance(truck, target) >= 53 ? task.to : task.porch.name
      if (task.bench) return { ...target, door: lot, label }
      return { ...target, drop: { parcel: task.parcel, yaw: lot.turn - Math.PI / 2 }, label }
    }
    if (kit.place === 'hands') {
      if (distance(pilot, truck) < distance(pilot, f) && !('drop' in task && distance(f, truck) < 22))
        return tailgate
    }
    if (kit.place === 'truck') return { ...tailgate, subject: kit, label: parcels[task.parcel].label, vehicle: false }
  } else if (task.kind === 'sling') {
    const q = f.cargo!
    if (!q.line && distance(pilot, q) < 35) return { x: q.x, y: q.y, z: q.z, subject: q, label: cargoName(q) }
  } else if (rider) {
    if (rider.truck && pilot.mode !== 'driving' && rider.mode !== 'leaving' && rider.mode !== 'walking' && !rider.getOut &&
        !atPassengerStop(f, rider.person, truck))
      return { x: truck.x + 1.5 * truck.s, y: truck.y - 1.5 * truck.c, z: truck.z, vehicle: true, label: 'Driver' }
    if (rider.truck && task.call && task.injury && distance(truck, entrance) < 50)
      return { ...entrance, door: riverside.surgery.lot, label: 'Hospital' }
    if (rider.truck && !task.flight)
      return { ...(roadStops[task.to] ?? site(task.to)), label: task.to, route: pilot.mode === 'driving' }
    if (!rider.truck && (rider.mode !== 'riding' || atPassengerStop(f, rider.person, f))) {
      const door = slider(f, rider.side)
      const openDoor = pilot.mode === 'walking' && f.grounded && !door.open && !rider.getOut &&
        (rider.mode === 'coming' || rider.mode === 'waiting' || rider.mode === 'riding')
      return { ...handleMark(f, rider.side), z: f.z, vehicle: true, subject: openDoor ? door : undefined, label: 'Door' }
    }
  } else {
    const guest = taskFor(f, task.client)
    if (guest && job.rescue && job.rescue.stage !== 'pickup') return rescueGoal(f, job.rescue, guest)
    if (guest && springPickup(job) && byStation(f) && day.invitation?.id === job.id)
      return { x: f.x, y: f.y, z: f.z, vehicle: true, label: 'Heli' }
    if (guest && day.invitation?.id === job.id)
      return { x: guest.x, y: guest.y, z: guest.z, label: client(job).name.split(' ')[0] }
    if (guest && (job.aboard || (springPickup(job) && byStation(f)) || distance(guest, pilot) < 47 || pilot.mode === 'driving')) {
      return { x: guest.x, y: guest.y, z: guest.z, subject: guest, label: client(job).name.split(' ')[0] }
    }
  }
  return { x: f.x, y: f.y, z: f.z, vehicle: true, label: 'Heli' }
}

// The chart and the wayfinder agree on the actual stop, including a
// helicopter parked away from its usual pad.
export function drivingMark(f: WorkingFlight) {
  if (f.pilot.mode !== 'driving') return
  const point = waypoint(f)
  if (!point?.label || point.bearing || (point.vehicle && point.label !== 'Heli')) return
  return { x: point.x, y: point.y, z: point.z, name: point.label }
}

// The bearing can only name one destination. Keep both vehicles lit
// until a load or a passenger commits the pilot to one of them.
function nextVehicles(f: WorkingFlight, job: Booking, point: Waypoint): Goal['vehicles'] {
  const task = order(job)
  const { kit, pilot, truck } = f
  if (task.kind === 'freight') {
    if (kit.place === 'ground') {
      if (kit.shelf && distance(pilot, kit) > 65) return 'both'
      return
    }
    if (kit.place === 'hands') {
      if (!point.vehicle) return
      return task.flight && (distance(pilot, f) < 22 || distance(f, truck) < 22) ? 'helicopter' : 'both'
    }
    const ride = kit.place === 'truck' ? truck : f
    if (distance(ride, dropPoint(task)) < 53 || (kit.place === 'truck' && task.flight && distance(truck, f) < 22))
      return
    return kit.place === 'truck' ? 'truck' : 'helicopter'
  }
  if (task.kind === 'sling') return point.subject ? undefined : 'helicopter'
  if (searching(job)) return 'helicopter'
  if (task.flight && point.vehicle && point.label === 'Heli') return 'helicopter'
  const rider = nextDoor(f, task)
  if (rider) {
    if (rider.getOut || rider.mode !== 'riding') return
    if (atPassengerStop(f, rider.person, rider.truck ? truck : f)) return
    return rider.truck ? 'truck' : 'helicopter'
  }
  if (job.rescue) {
    if (point.vehicle) return point.label === 'SUV' ? 'truck' : 'helicopter'
    // The search starts at the pack. Walking in from camp or the road
    // doesn't require a flight, even beyond the whistle's range.
    if (job.rescue.call === 'woods') return
    if (job.rescue.stage === 'search' && !point.route && !f.mine.inside && distance(pilot, point) > 85) return 'helicopter'
    return
  }
  if (!point.vehicle) {
    if (f.day.invitation?.id !== job.id) return
    const guest = taskFor(f, task.client)
    if (!guest || guest.trip?.inside || pickupVehicle(f, guest, task)) return
  }
  if (f.rider) return f.rider.truck ? 'truck' : 'helicopter'
  return task.charter || offRoad.has(task.from) ? 'helicopter' : 'both'
}

// Keep the outline through the reach, until the hands lift the parcel.
function transferGoal(f: WorkingFlight): Goal | undefined {
  const t = f.kit.transfer!
  const lift = t.action === 'pick' ? liftedAt :
    t.action === 'take' || t.action === 'unload' ? transferDuration(t) - stowedAt : 0
  if (t.time < lift) return { site: f.kit, radius: 0, subject: f.kit }
}

// Follow the same leg as the chart in flight and the same interaction
// as the bearing on foot. A whistle is only a direction, never a fix.
export function jobGoal(f: WorkingFlight, stop: Spot, via?: Spot): Goal | undefined {
  const { pilot, day, cargo } = f
  const mark = shiftMark(f)
  if (mark?.mapOnly) return
  if (mark?.subject === f.kit && f.kit.transfer) return transferGoal(f)
  if (mark && pilot.mode === 'walking') {
    if (mark.vehicles) {
      if (f.kit.transfer) return
      const ride = mark.vehicles === 'truck' ? f.truck : f
      return exitGoal(f, ride) ?? { site: mark, radius: 0, vehicles: mark.vehicles }
    }
    if (f.rooms?.showing && !f.rooms.contains(mark.x, mark.y, mark.z)) return exitGoal(f, mark)
  }
  if (via && passBearing(via)) return { site: via, radius: 16, floor: 0, flyover: true }
  if (mark) return via ? { site: via, radius: 18, floor: 12, flyover: true } :
    { site: mark, radius: mark.radius ?? 0, subject: mark.subject, door: mark.door, flyover: mark.flyover }
  const job = day.jobs[day.selected]
  if (!job || job.offer || f.conversation || offDuty(day) || (job.paid && day.finished == null)) return
  if (pilot.mode === 'seated') {
    if (via === chimneyHover) return { site: chimneyHover, radius: 5, flyover: true }
    if (via) return { site: via, radius: 18, floor: via === westBend ? 0 : 12, flyover: true }
    if (!job.paid) {
      if (searching(job) || sweeping(job)) return
      const contact = searchContact(f, job)
      if (contact) return { site: contact, radius: 1.6, terrain: f.ground }
      const work = lineSite(f, job)
      if (work && 'fitting' in work) return { site: work.platform ?? work, radius: work.radius, flyover: job.terms?.line === 'patrol' }
      const task = order(job)
      if (task.kind === 'sling' && cargo && !cargo.delivered) {
        return cargo.line || !cargo.grounded
          ? { site: cargo.to, radius: 0, drop: { parcel: 'generator', yaw: 0 } }
          : { site: cargo, radius: 0, subject: cargo }
      }
      if (task.kind === 'passenger' && riderFor(f, task.client) && !stationStop(job) && task.sights?.[job.visits])
        return { site: stop, radius: sightRadius(task.sights[job.visits]), floor: viewFloor(job, task.sights[job.visits]), flyover: true }
    }
    return { site: stop, radius: 6, terrain: stop === summitFix || stop === northBank ? f.ground : undefined }
  }
  if ((pilot.mode !== 'walking' && pilot.mode !== 'driving') || f.hose.place !== 'pump') return
  if (pilot.rappel && !job.rescue)
    return cargo && !cargo.line && !cargo.delivered && order(job).kind === 'sling'
      ? { site: cargo, radius: 0, subject: cargo } : undefined
  if (f.kit.transfer) return order(job).kind === 'freight' ? transferGoal(f) : undefined
  if (job.rescue?.stage === 'rig' || job.rescue?.stage === 'descent') return
  const point = waypoint(f)
  if (!point?.label || point.bearing) return
  if (pilot.mode === 'driving' && point.vehicle && point.label === 'Heli')
    return { site: point, radius: 0, vehicles: 'helicopter' }
  const vehicles = pilot.mode === 'walking' && !job.paid ? nextVehicles(f, job, point) : undefined
  if (vehicles) {
    // Aim for the apron when both are parked together. If they've
    // split up, choose the exit toward the nearer one.
    const site = vehicles === 'truck' ? f.truck : vehicles === 'helicopter' ? f :
      distance(f, f.truck) < 22 ? { x: (f.x + f.truck.x) / 2, y: (f.y + f.truck.y) / 2, z: f.z } :
        distance(pilot, f) < distance(pilot, f.truck) ? f : f.truck
    return exitGoal(f, site) ?? { site: { x: site.x, y: site.y, z: site.z }, radius: 0, vehicles }
  }
  const person = point.subject && f.staff.find(a => a === point.subject)
  const door = point.door ?? person?.trip?.inside
  if (door && !f.rooms?.showing) return { site: point, radius: 0, door }
  if (f.rooms?.showing) {
    if (job.rescue && f.rooms.cut?.lot === riverside.surgery.lot && (job.rescue.stage === 'ward' || f.carry))
      return { site: treatmentCot, radius: 0, subject: cot }
    if (!f.rooms.contains(point.x, point.y, point.z)) return exitGoal(f, point)
  }
  if (point.subject) return { site: point, radius: 0, subject: point.subject }
  if (point.drop) return { site: point, radius: 0, floor: point.height, drop: point.drop }
  // The remaining route points are real places to reach (bridge, shore,
  // mine turns, hoist line or curb). Never pin a whistle or a moving rider.
  if (point.route || (job.rescue && job.rescue.stage !== 'pickup' && !point.vehicle))
    return { site: point, radius: 0 }
}
