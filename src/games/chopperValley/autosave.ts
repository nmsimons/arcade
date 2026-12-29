import { getPlatform } from '../../platform/runtime.ts'
import { valleyProgress } from './progress.ts'
import dialogue from './gameDialogue.ts'
import { breadAvailable } from './bread.ts'
import { displayGift, followNeighbor } from './neighbors.ts'
import type { Favor } from './community.ts'
import type { Gift } from './reputation.ts'
import { breadStops, meteorShower, winterTalk } from './summerStories.ts'
import { endSkywatch } from './exchanges.ts'
import { rememberMeeting } from './conversation.ts'
import { camera as weddingSpot, gather, mingle, weddingGuest } from './wedding.ts'
import { returnCabinKey, ruthsFavour, ruthVisiting } from './home.ts'
import { belowRidge, mineFloor, mineHeight } from './mine.ts'
import { lines } from './access.ts'
import { saveKey, savedMornings, type SavedGame } from './savedDay.ts'
import { accident } from './fall.ts'
import { atTailgate, leaveTown, openTailgate, reachedLastStop } from './lastRoad.ts'
import { dt, step, neutral, type Controls, type Flight } from './flight.ts'
import { cottageRooms, lots } from './lakeBuildings.ts'
import { locate, type Journey, type Point } from './errands.ts'
import { takeWalk, walkBetween } from './dailyLife.ts'
import { fuelPath } from './fuelStop.ts'
import { recoverFooting, support } from './traversal.ts'
import { recoverPickup } from './pickup.ts'
import { stations } from './story/stations.ts'
import { startDay, stepDay, tomorrow, firstMorning, summerMorning, arrivalMorning, dayOne, bedtimeBlocker, wakeForCall, type WorkingFlight } from './workingDay.ts'
import { cargo, caseStop } from './dispatchBay.ts'
import { checkIn, escortInside } from './admission.ts'
import { bays, clinicCover, porch } from './valley.ts'
import { clinicFront, forecourt, gardenGate, hospitalGarden, riverside, turnoff } from './district.ts'
import { local, worldPoint } from './buildings/axes.ts'
import { walkAt } from './buildings/walking.ts'
import { apronX, sawStop } from './lumber.ts'
import { atControls } from './millStation.ts'
import { stand } from './footwork.ts'
import { approach } from './approaches.ts'
import { order, selectJob, waitHere, firstBooking, jobSites, jobs } from './jobs.ts'
import { preview, story } from './story/book.ts'
import { restoreMemories } from './story/runtime.ts'
import { migrateLanding, type Mission } from './story/schema.ts'
import { rehearseVisit } from './story/practice.ts'
import { takeSeat } from './chairs.ts'
import { routine } from './residents.ts'
import { engine, tankLitres } from './engine.ts'
import { acceptOffer, activeCall, checkBoard, settle, fines, flightRecord, focusJob, notify, pending, updateRadio, type Booking, type Day, type Morning } from './daybook.ts'
import { repeatDirections } from './landmarks.ts'
import { closeBooking, followExtra, inCharge, limited, onHold, practise, retireOrder, startAtMill, startOrder, type Order, type Practice } from './extraWork.ts'
import { seasonLength, settleSummer, summerDusk, type Settlement, type WinterAction } from './season.ts'
import { summerPlan } from './summerSchedule.ts'
import { offerTour, type TourRequest } from './guestFlights.ts'
import { gateRepair, supperDay } from './summerCalendar.ts'
import { watchStation } from './sawdust.ts'
import { paidWork, validShift, validSummerPlan } from './summerSave.ts'
import { canReport, highLine, searching } from './lineSurvey.ts'
import { validFieldLens } from './fieldSurvey.ts'
import { helpAction, type HelpAction } from './dispatchHelp.ts'

export { saveKey }
type Store = Pick<Storage, 'getItem' | 'setItem'>
type Person = Flight['staff'][number]
// Unversioned saves predate Riverside. The third survey added the fence.
const hospitalMove = 2, loadingBay = 4, hospitalSetback = 5
const hillCabin = 6
const currentSurvey = hillCabin

// Only the work stops need to survive. Rebuild the route and reattach
// each floor to its real lot (several cottages share a floor plan).
function stop({lot,...point}:Point){
  return {...point, address:lot && [lot.x,lot.y]}
}
function place({address,...point}:ReturnType<typeof stop>):Point{
  const lot=address && lots.find(l=>l.x===address[0] && l.y===address[1])
  // Both earlier stops put Leon inside the north rack's clearance.
  if (lot === riverside.sawmill.lot && [-2.56, -3.45].some(y =>
    Math.hypot(point.x - (lot.x + sawStop.x), point.y - (lot.y + y)) < .01))
    Object.assign(point, worldPoint(lot, sawStop.x, sawStop.y))
  return {...point,lot}
}

// Save motion, work and possessions. The surveyed routes, mesh buffers,
// ground functions and references to other actors belong to this build.
function resident(person: Person) {
  const { x, y, z, yaw, speed, vx, vy, crossing, along, waiting, trip } = person
  return {
    id: person.profile.id,
    injury: person.injury,
    x,
    y,
    z,
    yaw,
    speed,
    vx,
    vy,
    crossing,
    along,
    waiting,
    routeSize: trip?.path.length,
    stops: trip?.fuel ? [stop(trip.path.at(-1)!)] :
      trip?.period && (trip.period !== 'morning' || trip.rerouted)
        ? trip.path.filter((p, i) => i === 0 || p.action).map(stop) : undefined,
    trip: trip && {
      period: trip.period,
      recall: trip.recall && stop(trip.recall),
      climbing: trip.climbing,
      driving: trip.driving,
      fuel: trip.fuel,
      rerouted: trip.rerouted,
      recovery: trip.recovery,
      company: trip.company,
      deferred: trip.deferred,
      facing: trip.facing,
      next: trip.next,
      passing: trip.passing,
      aside: trip.aside,
      stalled: trip.stalled,
      action: trip.action,
      elapsed: trip.elapsed,
      motion: trip.motion,
      level: trip.level,
      wait: trip.wait,
      duration: trip.duration,
    },
  }
}

function savedGuest(r: NonNullable<Flight['rider']>) {
  return { ...r, person: resident(r.person) }
}

function snapshot(f: WorkingFlight) {
  const jobs: Booking[] = f.day.jobs.map(job => ({
    ...job, agreed: order(job).fare, terms: job.terms ?? story.missions[job.id],
  }))
  return {
    ...f,
    survey: currentSurvey,
    day: { ...f.day, jobs },
    conversation: undefined,
    aircraft: undefined,
    dreaming: undefined,
    ground: undefined,
    terrain: undefined,
    rooms: undefined,
    level: f.rooms?.level ?? 0,
    pilot: { ...f.pilot, parking: undefined, floor: undefined, tread: undefined },
    truck: { ...f.truck, tracks: undefined },
    parking: f.parking.moved,
    staff: f.staff.map(resident),
    riders: f.riders.map(savedGuest),
    rider: undefined as ReturnType<typeof savedGuest> | undefined, // pre-SUV saves
    carry: f.carry && { ...f.carry, person: resident(f.carry.person) },
  }
}

// The first Blackwood survey had a south-facing hospital and a separate
// landing. Rebase only old saves, so a later visit to the meadow stays put.
type SavedPosition = { x: number; y: number; yaw?: number; vx?: number; vy?: number; face?: number }
function moveHospital(p: SavedPosition) {
  const { lot, w, d } = riverside.surgery
  if (Math.hypot(p.x + 85.9, p.y - 49.12) < .05) {
    Object.assign(p, checkIn)
    const angle = Math.atan2(-p.y, -p.x)
    if (p.face !== undefined) p.face = angle
    if (p.yaw !== undefined) p.yaw = angle
  } else if ((Math.abs(p.x + 86) <= w / 2 + .4 && p.y >= 36 - d / 2 - .4 && p.y <= 46) ||
      (Math.abs(p.x + 86) < 3 && p.y > 46 && p.y <= 51)) {
    Object.assign(p, worldPoint(lot, p.x + 86, p.y - 36))
    if (p.yaw !== undefined) p.yaw += lot.turn
    if (p.face !== undefined) p.face += lot.turn
    if (p.vx !== undefined) p.vx *= -1
    if (p.vy !== undefined) p.vy *= -1
  } else if (Math.hypot(p.x + 85, p.y - 60) < 9) {
    p.x += 85
    p.y -= 60
  } else return false
  return true
}

// Keep room coordinates and the veranda intact. The fenced lawn became
// shorter, so preserve each position's fraction of the way to the gate.
function setBackHospital(p: SavedPosition) {
  const { left, right, back, depth } = hospitalGarden
  const canopy = Math.abs(p.x - 3.5) <= clinicCover.width / 2 ? clinicCover.depth : 0
  if (p.x < left - .4 || p.x > right + .4 || p.y < 19 - porch.lip - canopy || p.y > 42.2) return false
  if (p.y <= 29) p.y += riverside.surgery.y - 24
  else p.y = back + (p.y - 29) * depth / 13.2
  return true
}

function moveAircraft(aircraft: Pick<Morning['aircraft'], 'x' | 'y' | 'z'>, survey: number) {
  const { x, w } = riverside.surgery
  if (Math.abs(aircraft.x - x) < w / 2 + 5 && aircraft.y > clinicFront - 7 && aircraft.y < gardenGate[1] + 2)
    Object.assign(aircraft, { x: 0, y: 0, z: 0 })
  else if (survey < hospitalMove && Math.hypot(aircraft.x + 85, aircraft.y - 60) < 9) moveHospital(aircraft)
}

// A pickup saved on the old grass can be penned in even if none of
// its wheels touch a rail. Park beside the garden facing the dirt road.
function movePickup(truck: Morning['pickup'], survey: number) {
  if (!truck) return false
  const park = (x: number, y: number) => {
    Object.assign(truck, { x, y, z: .025, c: 0, s: 1, slope: 0, grade: 0 })
    return true
  }
  const { left, right } = hospitalGarden
  const across = 2.16 * Math.abs(truck.c) + .95 * Math.abs(truck.s) + .1
  const along = 2.16 * Math.abs(truck.s) + .95 * Math.abs(truck.c) + .1
  // The new loading pad occupies ground that used to be open to parking.
  if (survey < loadingBay && cargo.some(box =>
    Math.abs(truck.x - box.x) < across + box.w && Math.abs(truck.y - box.y) < along + box.d))
    return park(cargo[0].x, 7.25)
  // The new ambulance bay extends past the old east wall. Move a
  // pickup parked in its path into the first visitor space.
  const aid = bays.find(b => b.id === 'aid')!
  if (Math.abs(truck.x - aid.x) < across + aid.length / 2 && Math.abs(truck.y - aid.y) < along + aid.width)
    return park(forecourt.left + 1.85, forecourt.bottom - 3.45)
  const underCover = Math.abs(truck.x - riverside.surgery.x) <= clinicCover.width / 2 + across
  const start = clinicFront - porch.lip - (underCover ? clinicCover.depth : 0)
  // The roof projects 32 cm beyond either side of the wall.
  if (truck.x + across < left - .32 || truck.x - across > right + .32 ||
      truck.y + along < start || truck.y - along > gardenGate[1]) return false
  const x = truck.x < hospitalGarden.gate ? left - 3.6 : right + 3.6
  const y = Math.min(gardenGate[1] - 3, Math.max(clinicFront + 2, truck.y))
  return park(x, y)
}

// A saved shift can include a worker checking the cases, or a later
// appointment there. Move the work stop and its facing with the boxes.
function moveCaseStop(p: SavedPosition) {
  if (Math.hypot(p.x + 11.44, p.y - 12.54) > .01) return
  Object.assign(p, caseStop)
  if (p.face !== undefined) p.face = Math.PI
  if (p.yaw !== undefined) p.yaw = Math.PI
}

function migrateHospital(state: ReturnType<typeof snapshot>, survey: number) {
  const original = survey < hospitalMove
  const move = original ? moveHospital : setBackHospital
  const oldX = original ? -86 : 3.5, oldY = original ? 36 : 24
  function moveStop(p: ReturnType<typeof stop>) {
    move(p)
    if (p.address?.[0] === oldX && p.address[1] === oldY)
      p.address = [riverside.surgery.x, riverside.surgery.y]
    if (p.destination === 'Riverside hospital') p.destination = 'Riverside'
  }
  const { pilot, carry } = state
  for (const job of state.day.jobs) {
    if (original && job.terms) migrateLanding(job.terms)
    if (job.rescue?.admission) move(job.rescue.admission)
    job.rescue?.trail?.forEach(move)
  }
  const people = [...state.staff]
  if (carry) people.push(carry.person)
  for (const rider of state.riders ?? (state.rider ? [state.rider] : [])) {
    people.push(rider.person)
    rider.path.forEach(move)
  }
  for (const a of people) {
    move(a)
    a.stops?.forEach(moveStop)
    if (a.trip?.recall) moveStop(a.trip.recall)
  }
  if (carry?.move) {
    move(carry.move.target)
    if ('ground' in carry.move) move(carry.move.ground)
  }
  if (pilot.mode === 'walking' && move(pilot)) stand(pilot, true)
  if (state.kit.place === 'ground') move(state.kit)
  if (state.pepper && !state.pepper.ride) {
    move(state.pepper)
    state.pepper.trail?.forEach(move)
  }
  if (state.ball?.place === 'ground') move(state.ball)
  state.ball?.strays?.forEach(move)
  if (state.grounded) moveAircraft(state, survey)
}

// Keep local offsets for a player already at the old cabin, including
// the parked vehicles. Leave through traffic and airborne flights alone.
function moveFromOldCabin(p?: { x: number; y: number; z: number }) {
  if (!p) return false
  const x = p.x + 43, y = p.y - 553
  if (!(x > -12 && x < 22 && y > -22 && y < 8) && Math.hypot(x + 22, y + 12) >= 16) return false
  p.x = turnoff.x + x
  p.y = turnoff.y + y
  p.z += turnoff.z
  return true
}

function migrateCabin(state: ReturnType<typeof snapshot>) {
  state.survey = hillCabin
  if (!state.day?.shift?.cabin) return
  if (state.grounded) moveFromOldCabin(state)
  moveFromOldCabin(state.truck)
  const { pilot, pepper, ball } = state
  if ((pilot.mode !== 'seated' || state.grounded) && moveFromOldCabin(pilot) && pilot.mode === 'walking') stand(pilot, true)
  if (pepper && (!pepper.ride || pepper.ride.kind !== 'aircraft' || state.grounded)) {
    moveFromOldCabin(pepper)
    pepper.trail?.forEach(moveFromOldCabin)
  }
  if (ball?.place === 'ground') moveFromOldCabin(ball)
  ball?.strays?.forEach(moveFromOldCabin)
  if (state.kit.place === 'ground') moveFromOldCabin(state.kit)
}

// A wider rack can move a whole aisle without changing the number of
// corners. Check the saved footing and the walk to the next turn.
function blockedAtMill(a: Person, j: Journey) {
  const lot = riverside.sawmill.lot
  if (j.path[j.next - 1]?.lot !== lot) return false
  const room = walkAt(lot)(0)
  const here = local(lot, a.x, a.y)
  const next = j.path[j.next]
  return !room.clear(here) || (!j.wait && next?.lot === lot && !room.direct(here, local(lot, next.x, next.y)))
}

// Moving a fixture can add or remove corners from a walk. An old index
// can then point into the street while its owner is still upstairs.
// A pause belongs to a task. In transit, use the nearest stretch of the
// new walk and prefer the direction of travel on an out-and-back route.
function rejoin(a: Person, j: Journey) {
  const path = j.path
  j.passing = undefined
  j.stalled = 0
  // An old walk can now be a single meeting point, or have no
  // remaining segments of nonzero length. Never reuse a stale index.
  j.next = 1
  if (j.wait > 0) {
    const index = j.wait === Infinity ? path.length - 1 : path.findIndex(p => p.action === j.action)
    if (index >= 0) {
      j.next = index + 1
      const p = path[index]
      if (p.lot) Object.assign(a, {x: p.x, y: p.y, z: p.z, yaw: p.face ?? a.yaw})
      return
    }
  }
  let best = Infinity
  let point = path[0]
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i]
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z
    const length2 = dx * dx + dy * dy + dz * dz
    if (!length2) continue
    const dot = (a.x - from.x) * dx + (a.y - from.y) * dy + (a.z - from.z) * dz
    const t = Math.min(1, Math.max(0, dot / length2))
    const x = from.x + t * dx, y = from.y + t * dy, z = from.z + t * dz
    const reverse = dx * Math.cos(a.yaw) + dy * Math.sin(a.yaw) < 0
    const cost = (x - a.x) ** 2 + (y - a.y) ** 2 + (z - a.z) ** 2 + (reverse ? .03 : 0)
    if (cost >= best) continue
    best = cost
    j.next = i
    point = { x, y, z }
  }
  if (path[j.next - 1]?.lot || path[j.next]?.lot) {
    a.x = point.x
    a.y = point.y
    a.z = point.z
  }
}

function setupOf(m: Mission) {
  return JSON.stringify([m.type, m.client, m.companions, m.helicopter, m.from, m.to, m.side, m.sights, m.parcel, m.injury, m.weather, m.line, m.pass, m.lift, m.hitch, m.eitherBank, m.stopover])
}

// Summer saves contain both the morning offers and the active bookings.
// Refresh the words only when the same trip is still on the calendar.
function refreshBriefs(morning: Morning, day?: Day) {
  const season = morning.season
  if (!season?.plan) return
  const saved = season.plan
  const current = summerPlan(season, morning.number)
  // A new shift note can refer to a job added after this day was saved.
  // Keep the original instructions when the roster has changed.
  if (saved.title === current.title && saved.part === current.part && saved.jobs.length === current.jobs.length &&
      saved.jobs.every((job, i) => {
        const row = current.jobs[i]
        return typeof job !== 'string' && typeof row !== 'string' && job.id === row.id &&
          job.terms?.type === row.terms?.type
      })) {
    saved.note = current.note
    if (day?.shift) day.shift.note = current.note
  }
  for (const [i, job] of saved.jobs.entries()) {
    if (typeof job === 'string' || !job.terms) continue
    const match = current.jobs.find(row => typeof row !== 'string' && row.id === job.id)
    // Mel's trip to the depot used to insist on the helicopter. Open the
    // road on a day saved before that, at the fare already agreed.
    if (job.id === 'carbon-copy' && match && typeof match !== 'string' && !match.terms?.helicopter) delete job.terms.helicopter
    if (!match || typeof match === 'string' || !match.terms || match.terms.title !== job.terms.title ||
        setupOf(match.terms) !== setupOf(job.terms)) continue
    job.terms.request = match.terms.request
    if (match.terms.briefs) job.terms.briefs = match.terms.briefs
    else delete job.terms.briefs
    // validShift checked that the saved terms are identical, in this order.
    if (day && !day.jobs[i].tour) day.jobs[i].terms = job.terms
  }
}

function resumeBooking(job: Booking) {
  // Old snapshots embedded the original offer in the mission definition.
  const legacy = (job.terms as { fare?: number } | undefined)?.fare
  if (job.agreed === undefined && legacy !== undefined) job.agreed = legacy
  // Leave copy edits live. Swapping the parcel, patient or route out from
  // under a saved pose, however, can make the shift impossible to finish.
  if (job.priority || !job.terms || !story.missions[job.id] || setupOf(job.terms) !== setupOf(story.missions[job.id])) return job
  const resumed = { ...job }
  delete resumed.terms
  return resumed
}

function restoreFlightRecord(day: Day) {
  const record = day.record ??= flightRecord()
  if (day.shift?.final || !('noise' in record.counts || 'night' in record.counts)) return
  // Rebuild an open day's bill from its landings. Keep the last contact
  // across a reload so a bouncing arrival still only incurs one fine.
  const { town = 0, road = 0 } = record.counts
  day.record = {
    counts: { town, road },
    total: town * fines.town.cents + road * fines.road.cents,
    homeTicks: record.homeTicks,
    landingContact: record.landingContact,
    roadSince: record.roadSince,
    advisory: record.advisory?.endsWith(' m above homes') ? '' : record.advisory ?? '',
  }
  if (/^(Noise|Night) complaint · Fine /.test(day.notice)) {
    day.notice = ''
    day.until = 0
  }
}

// Saves from before the mine was added can only resume above ground.
function validMine({ mine, pilot }: ReturnType<typeof snapshot>) {
  if (mine === undefined) return !belowRidge(pilot)
  return !!mine && typeof mine.inside === 'boolean' && mine.inside === belowRidge(pilot) &&
    (!mine.inside || (pilot.mode === 'walking' && mineHeight(pilot.x, pilot.y) !== undefined))
}

function restore(state: ReturnType<typeof snapshot> & { daisy?: Flight['pepper'] }) {
  if ((state.survey ?? 1) < hospitalSetback) migrateHospital(state, state.survey ?? 1)
  const { survey = 1, level, parking, staff, rider, riders, carry, truck, pilot, daisy, ...body } = state
  if (survey < hospitalSetback && movePickup(truck, survey)) {
    Object.assign(truck, { speed: 0, spin: 0, slide: 0, steer: 0, curvature: 0, power: 0 })
    if (pilot.mode === 'driving') Object.assign(pilot, { x: truck.x, y: truck.y, z: truck.z, yaw: Math.PI / 2 })
  }
  if (
    ![body.time, body.x, body.y, body.z, pilot.x, pilot.y, pilot.z].every(Number.isFinite) ||
    !Array.isArray(pilot.feet) || pilot.feet.length !== 2 ||
    !Number.isFinite(body.engine.fuel) ||
    body.engine.fuel < 0 ||
    body.engine.fuel > tankLitres ||
    accident(body) ||
    (!body.day.jobs.length && !body.day.shift?.off) ||
    !validMine(state) ||
    !validShift(body.day) ||
    body.day.jobs.some((j) => !order(j))
  )
    throw Error('Invalid shift')
  restoreFlightRecord(body.day)
  const lens = body.lineLens
  const focus = body.day.jobs[body.day.selected]
  if (lens && (!body.autoHover || (lens.field ? !validFieldLens(lens, focus) :
      (!searching(focus) && !canReport(body.day)) || !Number.isInteger(lens.span) || !highLine[lens.span] ||
      !Number.isInteger(lens.slot) || !highLine[lens.span].balls[lens.slot] || !Number.isFinite(lens.repeat)))) body.lineLens = undefined
  body.day = { ...body.day, jobs: body.day.jobs.map(resumeBooking) }
  // A damaged, short-lived receipt should never cost a pilot the shift.
  const { slot, updates } = body.day
  if (slot !== 'A' && slot !== 'B') delete body.day.slot
  if (!Array.isArray(updates) || updates.length > 2 || updates.some(note =>
    !note || (note.slot !== 'A' && note.slot !== 'B') || !Number.isFinite(note.until) ||
    typeof note.message !== 'string' || typeof note.paid !== 'boolean')) delete body.day.updates
  const f = startDay(body.day.morning, false, body.day.jobs, true)
  const initialKit = f.kit
  // Keep new animation and path fields at their morning defaults
  // when resuming an older save, including one from before the dogs.
  const { dog, pepper } = f
  Object.assign(f, body, { aircraft: f.aircraft, dreaming: false })
  if (dog) f.dog = Object.assign(dog, body.dog)
  if (pepper) f.pepper = Object.assign(pepper, body.pepper ?? daisy)
  if (f.ball) f.ball.strays ??= []
  const hoist = pilot.rappel ?? f.mine.hoist
  const t = pilot.travel
  if (t.mode === 'rappel' && (!pilot.rappel || !t.ride || !f.autoHover) ||
      t.mode === 'abseil' && !t.descent) throw Error('Invalid rope')
  // Restore the shared anchors used for collision and rendering. Pausing
  // on a line no longer requires replaying every analogue stick sample.
  const fixedLine = (a: { x: number; y: number; top: number }) =>
    lines.find(l => !l.ladder && l.x === a.x && l.y === a.y && l.top === a.top)
  if (t.mode === 'rope') {
    const anchor = t.line && fixedLine(t.line)
    if (!anchor) throw Error('Unknown rope')
    t.line = anchor
  }
  for (const cord of t.cords) cord.line = fixedLine(cord.line) ?? cord.line
  if (t.descent && t.lifeline) t.lifeline.rope = t.descent.rope
  for (const line of [f.cargo?.line, f.cargo?.crewLine, hoist?.tail, hoist?.tether, t.descent?.rope, ...t.cords]) {
    if (!line) continue
    line.at = Float64Array.from(Object.values(line.at))
    if (!Number.isInteger(line.n) || line.n < 1 || line.n >= line.at.length ||
        line.p.length !== line.at.length || line.old.length !== line.at.length)
      throw Error('Invalid rope')
  }
  // Resuming must never finish a partly held release.
  if (hoist) delete hoist.release
  const legacy = typeof f.kit.freight === 'boolean'
  // The first playable saves used one yellow case and a boolean. Keep
  // anything the pilot has already moved exactly where they left it.
  if (legacy) {
    const freight = f.day.jobs.map(order).find((t) => t.kind === 'freight')
    f.kit.freight = freight?.parcel ?? null
    f.kit.shelf = 0
    if (
      f.kit.place === 'ground' &&
      !f.kit.transfer &&
      !f.kit.delivered &&
      Math.hypot(f.kit.x - 5, f.kit.y - 2.4) < 0.1
    )
      f.kit = initialKit
  }
  Object.assign(f.truck, truck)
  for (const moved of parking) {
    const car = f.parking.cars.find((a) => a.id === moved.id)
    if (!car) continue
    f.parking.mask |= 1 << car.index
    f.parking.moved.push(Object.assign(car, moved))
  }
  if (f.day.shift?.ceremony?.mingling && !f.day.shift.alarm) mingle(f)
  const residents = new Map(f.staff.map((p) => [p.profile.id, p]))
  function actor(saved: ReturnType<typeof resident>) {
    if (survey < loadingBay) {
      moveCaseStop(saved)
      saved.stops?.forEach(moveCaseStop)
      if (saved.trip?.recall) moveCaseStop(saved.trip.recall)
    }
    const { id, trip, routeSize, stops, ...pose } = saved
    const a = residents.get(id)!
    const booking = f.day.jobs.find((j) => !j.offer && order(j).kind === 'passenger' &&
      order(j).party.includes(id))
    // Earlier routes left Ken at the switches or waiting by the truck.
    // Start an untouched morning on the porch beside the delivery.
    if (id === 'ken' && !booking && trip?.period === 'morning' && !stops &&
        a.trip?.path[0].destination === stations.hydroPorch.name &&
        (routeSize !== 1 || pose.x !== a.x || pose.y !== a.y)) return a
    // Older saves have Kit at Dispatch and Ruth at the kiln. Their
    // workplace coordinates and route indices don't belong on the
    // pier or porch. Keep actual guests' strides, including after the photo.
    if (trip?.period && !booking && (weddingGuest(f.day, id) || (id === 'ruth' && ruthVisiting(f.day)))) return a
    // Old shifts left Ray up at the logging camp and Ruth in the kiln.
    if (trip?.period && !booking && watchStation(f.day, id) && (pose.x !== a.x || pose.y !== a.y)) return a
    // Older Fridays started in the shed and at the trough. Both hands
    // now stay at the gate until evening. Only resume a matching pose.
    if (!booking && (id === 'joy' || id === 'art') && gateRepair(f.day.morning) &&
        (trip?.period === 'morning' || trip?.period === 'afternoon') &&
        (pose.x !== a.x || pose.y !== a.y)) return a
    // Don't resume an older afternoon walk through Fran and Nate's picture.
    if (id === 'lou' && !booking && f.day.shift?.ceremony && !f.day.shift.alarm && trip?.period === 'afternoon' &&
        stops?.some(s => s.x === stations.pier.x && s.y === stations.pier.y)) return a
    // Before the timeline a guest kept their ordinary walk right up
    // to acceptance. Those indices and waits belong to routine(), not
    // to the new stops. The original walk and actual fares can resume.
    if (trip && !trip.period && !booking && a.trip?.period && a.trip.path !== routine(a.profile)) return a
    // Waiting guests in old, untouched bookings now use the meeting
    // point printed on the new board. Never move a guest mid-journey.
    if (
      legacy &&
      trip &&
      booking &&
      !booking.paid &&
      !booking.aboard &&
      (booking.id === 'crag' || booking.id === 'return')
    )
      return a
    Object.assign(a, pose)
    if (trip?.fuel && stops) {
      takeWalk(a, fuelPath(place(stops[0]), trip.fuel), trip.period)
    } else if (trip?.period && stops) {
      takeWalk(a,walkBetween(stops.map(place)),trip.period)
    } else if (trip && booking?.rescue?.admission) {
      const task = order(booking)
      escortInside(a, booking.rescue.admission, booking.paid && task.kind === 'passenger' ? task.arrival : undefined)
    } else if (trip && booking) {
      waitHere(a, pose, pose.yaw, trip.action, trip.motion)
      if (booking.paid && !booking.rescue) a.trip!.period = 'arrival'
    }
    if (trip && a.trip) {
      Object.assign(a.trip, trip)
      if(trip.recall)a.trip.recall=place(trip.recall)
      // JSON encodes an unbounded wait at the end of a route as null.
      a.trip.wait = trip.wait ?? Infinity
      a.trip.duration = trip.duration ?? Infinity
      if (routeSize !== a.trip.path.length || a.trip.next > a.trip.path.length || blockedAtMill(a, a.trip)) rejoin(a, a.trip)
      // An older save may only have a single pickup mark for a walk
      // that was in progress. A final mark has no stride to resume.
      if (a.trip.next === a.trip.path.length) a.trip.wait = a.trip.duration = Infinity
      // A finished route stops ticking. Place a settled occupant at
      // the current fixture even when an older floor plan moved it.
      const stop = a.trip.path.at(-1)
      if (stop?.lot && a.trip.next === a.trip.path.length && !a.speed) {
        a.x = stop.x
        a.y = stop.y
        if(stop.chair)takeSeat(a,a.trip,stop)
      }
      locate(a.trip, a.x, a.y)
      if (a.trip.inside) a.z = a.floor(a.x, a.y)
    } else {
      a.trip = undefined
      a.tread = undefined
      a.floor = (x, y) => support(x, y, f.parking)
    }
    if (belowRidge(a)) a.floor = mineFloor
    for (const foot of a.feet) {
      foot.x = a.x - Math.sin(a.yaw) * foot.side * 0.13
      foot.y = a.y + Math.cos(a.yaw) * foot.side * 0.13
      foot.z = a.z
      foot.yaw = a.yaw
    }
    return a
  }
  f.staff = staff.map(actor)
  // An in-progress summer from before the visit has no saved crew chief.
  const eddie = residents.get('eddie')
  if (eddie && !f.staff.includes(eddie)) f.staff.push(eddie)
  if (f.day.shift?.alarm) delete f.parking.upgrades.ceremony
  else if (f.day.shift && f.day.morning.number === 42 && !f.day.shift.ceremony) {
    f.day.shift.ceremony = { line: 0 }
    gather(f)
  }
  if (f.day.shift?.cabin?.swing) f.parking.upgrades = { ...f.parking.upgrades, swing: true }
  // On foot a passenger shares their resident object with the walking
  // simulation. Aboard, the seat is the sole owner of that same person.
  // The old pickup only had a front passenger door. Keep anyone
  // partway across that step at the same seat on their first load.
  const seats = riders ?? (rider ? [{ ...rider, front: !!rider.truck }] : [])
  f.riders = seats.map(saved => {
    const person = residents.get(saved.person.id)!
    if (!f.staff.includes(person)) actor(saved.person)
    return { ...saved, person }
  })
  if (carry) f.carry = { ...carry, person: actor(carry.person) }
  returnCabinKey(f)
  // Footwork always stores the left boot first. Recover a missing side
  // before the first step can use it to look up the supporting foot.
  pilot.feet[0].side = -1
  pilot.feet[1].side = 1
  f.pilot = { ...pilot, parking: f.parking }
  if (f.mine.inside) f.pilot.floor = mineFloor
  recoverPickup(f)
  f.rooms = cottageRooms()
  f.rooms.resume?.(f, level)
  recoverFooting(f, true)
  const lift = f.day.shift?.orders.mill
  if (lift) {
    // A saved operator at the old outdoor shutter can walk inside and
    // resume with the same suspended load, placements and clock.
    if (lift.operating && !atControls(f)) lift.operating = false
    if (Math.abs(lift.helperX) <= .58) lift.helperX += apronX
  }
  return f
}

export type BoardAction = 'bread' | 'ruth' | 'open' | 'report' | 'sunset' | 'stars' | 'release' | 'follow-extra' | 'landmarks' | 'directions' | 'safe-stops' | number | HelpAction |
  ({ index: number } & TourRequest) |
  { favor: Favor | 'pause' } | { display: Gift } |
  { crane: 'practice' | 'paid'; acceptRisk: boolean } |
  { order: Order; acceptRisk: boolean } | { practice: Practice } | { decline: number }
type Tick = { input: Controls; wind: number; repeat?: number } | { board: BoardAction }

function applyBoardAction(f: WorkingFlight, action: BoardAction) {
  const { day, time } = f
  if (day.shift?.final || day.arrival) return false
  if (action === 'open') checkBoard(day, time)
  else if (typeof action === 'number') {
    const job = day.jobs[action]
    if (!job || onHold(f, job) || (job.priority === 'outing' && limited(day) && job.offer)) return false
    return selectJob(f, action)
  } else if (!day.shift) return false
  else if (action === 'bread') {
    if (!breadAvailable(f)) return false
    const run = day.shift.bread ??= { stop: 0 }
    delete day.shift.favor
    delete run.paused
    focusJob(day, -1)
    notify(day, time, 'Jo’s list · ' + breadStops[run.stop][1])
  } else if (action === 'ruth') {
    const step = ruthsFavour(day)
    if (!step || activeCall(day) || inCharge(f) || day.shift.orders.active) return false
    delete day.shift.favor
    if (day.shift.bread) day.shift.bread.paused = true
    if (step === 'available') day.shift.cabin = { stage: 'search' }
    focusJob(day, -1)
    notify(day, time, step === 'photos' ? 'Take the tin to Ruth Cole.' :
      'Ruth · ' + dialogue.incidental.ruthDirections)
  } else if (action === 'safe-stops') {
    if (day.shift.savedJobs === undefined) day.shift.savedJobs = 0
    else delete day.shift.savedJobs
  } else if (action === 'landmarks') {
    if (day.shift.landmarks) delete day.shift.landmarks
    else day.shift.landmarks = true
  } else if (action === 'directions') {
    const cue = repeatDirections(f)
    if (!cue) return false
    notify(day, time, cue)
  } else if (action === 'report') {
    endSkywatch(day)
    checkBoard(day, time)
    if (day.radioAt !== undefined && !day.jobs.some(j => pending(j) && j.offer !== 'standby'))
      updateRadio(day, Math.max(time, day.radioAt))
  } else if (action === 'sunset') {
    if (day.dusk !== null || bedtimeBlocker(f)) return false
    day.dusk = time
  } else if (action === 'stars') {
    if (!meteorShower(day) || bedtimeBlocker(f)) return false
    day.dusk = Math.min(day.dusk ?? time, time - summerDusk)
    day.shift.skywatch = { start: time, next: time + 10.5 }
  } else if (action === 'release') return retireOrder(day)
  else if (action === 'follow-extra') return followExtra(f)
  else if ('favor' in action) return followNeighbor(f, action.favor)
  else if ('display' in action) return displayGift(f, action.display)
  else if ('tour' in action) {
    const job = day.jobs[action.index]
    if (!job || limited(day) || onHold(f, job)) return false
    const tour = offerTour(day, job, action)
    if (!tour) return false
    day.jobs[action.index] = tour
    return selectJob(f, action.index)
  }
  else if ('crane' in action) return startAtMill(f, action.crane === 'practice', action.acceptRisk)
  else if ('practice' in action) return practise(f, action.practice)
  else if ('order' in action) return startOrder(f, action.order, action.acceptRisk)
  else if ('decline' in action) {
    const job = day.jobs[action.decline]
    return !!job && !activeCall(day) && !inCharge(f) && closeBooking(day, job, time, 'declined')
  } else return helpAction(f, action)
  return true
}

// Keep the exact stick samples for a swing or climb. A long hold on a
// rope only needs one input and a tick count, even across many saves.
function packInputs(ticks: Tick[]) {
  const runs: Tick[] = []
  let last = ''
  for (const tick of ticks) {
    if ('board' in tick) {
      runs.push(tick)
      continue
    }
    const sample = JSON.stringify(tick.input)
    const run = runs.at(-1)
    if (run && 'input' in run && run.wind === tick.wind && sample === last) run.repeat = (run.repeat ?? 1) + (tick.repeat ?? 1)
    else runs.push({ ...tick })
    last = sample
  }
  return runs
}
type Save = {
  morning: Morning
  survey?: number
  state?: ReturnType<typeof snapshot>
  // A literal true references state itself. Otherwise keep one frozen
  // snapshot alongside the live save, never a chain of previous saves.
  stop?: true | ReturnType<typeof snapshot>
  recovered?: true
  dream?: boolean
  tail?: Tick[]
  selected?: number
}
type Loaded = { flight: WorkingFlight; base?: string; inputs?: Tick[]; stop?: string; notice?: string; point?: Recovery }

// Each step back gives up more of the day. A shift that loads and then
// fails carries on down the same list as one that cannot be read.
const recoveries = ['live', 'checkpoint', 'stop', 'morning'] as const
export type Recovery = typeof recoveries[number]
const recoveryNotice = {
  live: undefined,
  checkpoint: 'Restored the last checkpoint before the climb',
  stop: 'Restored the last safe stop',
  morning: 'Restored the morning checkpoint',
}
// Damage shows within a step or two. Later trouble may be the pilot's
// own doing, so ask before giving up any of the day.
const settling = 120

function placed(f: Flight) {
  const { pilot: p, truck: t } = f
  return [f.x, f.y, f.z, p.x, p.y, p.z, t.x, t.y].every(Number.isFinite)
}

export type SaveProblem =
  | { kind: 'storage' | 'invalid'; message: string }
  | { kind: 'conflict'; other: string | null; day?: number; message: string }
const unavailable: SaveProblem = { kind: 'storage', message: 'Autosave unavailable on this device' }

function conflict(other: string | null, again = false): SaveProblem {
  let day: number | undefined
  try {
    const save = other && JSON.parse(other)
    day = savedMornings(save).find(Boolean)?.number
  } catch {
    // Never offer to load a missing or unreadable save.
  }
  const message = !day ? 'The other save is missing or unreadable.' :
    getPlatform().standalone ? (again ? 'The save file changed again. Please choose again.' : 'The save file changed while you were playing.') :
    again ? 'Another tab saved again. Please choose again.' : 'Another tab saved this day.'
  return { kind: 'conflict', other, day, message }
}

// Check even explicit replacements against the exact save the player saw.
function writeSave(store: Store, expected: string | null, data: string): SaveProblem | undefined {
  try {
    const other = store.getItem(saveKey)
    if (other !== expected) return conflict(other)
    store.setItem(saveKey, data)
  } catch {
    return unavailable
  }
}

// The slot already holds the full morning, which load() reattaches before
// restoring either state. Keep the date and seed for checking a safe stop,
// without embedding the same two JPEGs in every copy of the day.
function slotState(state: ReturnType<typeof snapshot>) {
  const { day } = state
  const { season } = day.morning
  if (!season?.postcard && !season?.keepsakes) return state
  const morning = { ...day.morning, season: { ...season, postcard: undefined, keepsakes: undefined } }
  return { ...state, day: { ...day, morning } }
}

function newGameSave(flight = startDay(arrivalMorning())) {
  return JSON.stringify({ morning: flight.day.morning, state: slotState(snapshot(flight)) })
}

export function replaceSavedDay({ store, current }: SavedGame) {
  return writeSave(store, current, newGameSave())?.message
}

function checkpoint(f: WorkingFlight) {
  const p = f.pilot
  return (
    !f.day.jobs.some((j) => j.rescue?.stage === 'rig' || j.rescue?.stage === 'descent') &&
    !f.carry?.winch &&
    (!p.travel.lifeline || p.travel.mode === 'abseil') &&
    (!p.travel.line || p.travel.mode === 'rope') &&
    !p.travel.ascent &&
    (p.mode === 'seated' ||
      p.mode === 'driving' ||
      (p.mode === 'walking' && (p.travel.mode === 'ground' || p.travel.mode === 'swim' ||
        p.travel.mode === 'rope' || p.travel.mode === 'abseil' ||
        (p.travel.mode === 'rappel' && !!p.rappel && f.autoHover))))
  )
}

function newStop(f: WorkingFlight) {
  const shift = f.day.shift
  if (shift?.savedJobs === undefined || shift.final || !f.grounded || f.engine.stage !== 'off' || f.rpm > .04 ||
      f.riders.length || f.carry || f.kit.transfer || f.kit.place === 'hands' || f.cargo?.line ||
      f.hose.place !== 'pump' || f.hose.transfer || f.sliders.handle || f.day.invitation ||
      f.pilot.rappel || (f.pilot.mode !== 'seated' && (f.pilot.mode !== 'walking' || f.pilot.travel.mode !== 'ground')) ||
      shift.orders.camera.open || shift.orders.mill?.operating || activeCall(f.day)) return 0
  const paid = paidWork(f.day)
  return paid > shift.savedJobs && checkpoint(f) ? paid : 0
}

function sameShift(stop: ReturnType<typeof snapshot>, active: WorkingFlight) {
  const d = stop.day, current = active.day
  return stop.survey === currentSurvey && stop.time <= active.time && !accident(stop) && !d?.shift?.final &&
    d?.morning?.number === current.morning.number && d.morning.season?.seed === current.morning.season?.seed &&
    !!d.shift?.savedJobs && d.shift.savedJobs === current.shift?.savedJobs &&
    Array.isArray(d.jobs) && d.jobs.length === current.jobs.length &&
    d.jobs.every((j, i) => j?.id === current.jobs[i].id && (!j.paid || current.jobs[i].paid)) &&
    paidWork(d) === d.shift.savedJobs &&
    (d.shift.recovery?.stops ?? 0) <= (current.shift?.recovery?.stops ?? 0) &&
    d.shift.orders.receipts.every((r, i) => {
      const paid = current.shift?.orders.receipts[i]
      return r.order === paid?.order && r.cents === paid.cents
    })
}

// A rollback changes work, never a pilot's navigation or crash settings.
// Leave the opening accounts and itinerary exactly as they were.
function restartMorning({ day: { morning, shift } }: WorkingFlight) {
  const s = morning.season
  if (!s || !shift) return morning
  const safeStops = shift.savedJobs !== undefined
  if (safeStops === !!s.safeStops && s.landmarks === shift.landmarks) return morning
  const season = { ...s }
  if (safeStops) season.safeStops = true
  else delete season.safeStops
  if (shift.landmarks) season.landmarks = true
  else delete season.landmarks
  return { ...morning, season }
}

// Local playtesting starts at the selected job. Use a fresh in-memory
// slot so neither a reload nor a crash can alter the player's real day.
export function practiceSession(name: string | null) {
  // Even a client-side navigation from a draft must not open the real save.
  if (preview) name = preview.day === 0 ? 'one-spare-seat' : 'day-' + preview.day
  if (name === 'one-spare-seat') return rehearsal(newGameSave())
  if (name?.match(/^opening-[1-5]$/)) {
    const morning = summerMorning(7)
    morning.number = Number(name.at(-1))
    morning.season!.plan = summerPlan(morning.season!, morning.number)
    return rehearsal(JSON.stringify({ morning }))
  }
  if (name?.startsWith('day-')) {
    const day = Number(name.slice(4))
    const summer = preview?.story.summer && preview.story.dialogue && day >= 1 && day <= seasonLength
    const morning = summer ? summerMorning(7) : firstMorning()
    if (summer && morning.season) {
      morning.number = day
      morning.season.plan = summerPlan(morning.season, day)
    } else if (Number.isInteger(day) && day > 0 && day <= story.days.length) morning.number = day
    if (preview?.memories) morning.memories = preview.memories
    if (preview?.resident) {
      const isolated=rehearsal(JSON.stringify({morning}))
      if(rehearseVisit(isolated.flight,preview.resident.id,preview.resident.part))return isolated
    }
    return rehearsal(JSON.stringify({ morning }))
  }
  if (name === 'winter' || name === 'winter-hired' || name === 'stars') {
    const morning = summerMorning(7)
    morning.number = name === 'stars' ? 55 : seasonLength
    const season = morning.season!
    if (name === 'winter') {
      season.owned = 56
      season.owing = 0
      season.cabin = { stage: 'home', roof: 'fixed', stove: 'fixed', swing: true }
      season.keepsakes = { mina: 'pinned', eddie: { talk: 'offer', rigged: true }, roll: true, bread: true, bridge: true }
    }
    season.plan = summerPlan(season, morning.number)
    const f = startDay(morning)
    f.time = 20
    checkBoard(f.day, f.time)
    for (const job of f.day.jobs) {
      if (job.offer) acceptOffer(f.day, job, f.time)
      settle(f.day, job, job.agreed!, f.time, order(job).title)
    }
    if (name === 'stars') {
      f.time += 12
      const session = rehearsal(newGameSave(f))
      session.board('stars')
      return session
    }
    f.day.shift!.final = settleSummer(f.day, {})
    return rehearsal(newGameSave(f))
  }
  if (name === 'supper' || name === 'table') {
    const morning = summerMorning(7)
    morning.number = supperDay
    const season = morning.season!
    season.hired = season.winterWeek = true
    season.owing = 0
    if (name === 'table') {
      season.cabin = { stage: 'home', roof: 'fixed', stove: 'fixed', swing: true }
      season.keepsakes = { mina: 'pinned' }
    }
    season.plan = summerPlan(season, morning.number)
    const f = startDay(morning)
    f.time = 20
    if (name === 'table') {
      rememberMeeting(f, 'nate')
      f.day.shift!.firstWeek = { seen: ['supper'], answered: ['supper'] }
      Object.assign(f.pilot, worldPoint(turnoff, 1.8, -1.01), { yaw: turnoff.turn })
    } else {
      Object.assign(f.pilot, { x: 299, y: 153.2, z: 0, yaw: Math.PI / 2 })
      Object.assign(f.pepper!, { x: 298.65, y: 152.3, z: 0, nap: 0, awake: true })
    }
    stand(f.pilot)
    f.rooms!.resume?.(f, 0)
    return rehearsal(newGameSave(f))
  }
  if (name === 'bread') {
    const morning = summerMorning(7)
    morning.number = 43
    morning.season!.plan = summerPlan(morning.season!, morning.number)
    return rehearsal(JSON.stringify({ morning }))
  }
  if (name === 'wedding') {
    const morning = summerMorning(7)
    morning.number = 42
    morning.season!.plan = summerPlan(morning.season!, morning.number)
    const f = startDay(morning)
    f.time = 20
    const flowers = f.day.jobs.find(j => j.id === 'flowers')!
    checkBoard(f.day, f.time)
    acceptOffer(f.day, flowers, f.time)
    settle(f.day, flowers, flowers.agreed!, f.time, order(flowers).title)
    f.time += 12
    Object.assign(f.pilot, { ...weddingSpot, z: 0, yaw: -Math.PI / 2 })
    Object.assign(f.pepper!, { x: weddingSpot.x - 1.1, y: weddingSpot.y, z: 0, yaw: -Math.PI / 2, nap: 0, awake: true })
    stand(f.pilot)
    f.rooms!.resume?.(f, 0)
    return rehearsal(newGameSave(f))
  }
  if (name === 'eddie' || name === 'eddie-porch') {
    const morning = summerMorning(7)
    const porch = name === 'eddie-porch'
    morning.number = porch ? 30 : 29
    if (porch) morning.season!.cabin = { stage: 'home', roof: 'fixed', stove: 'fixed' }
    morning.season!.plan = summerPlan(morning.season!, morning.number)
    const f = startDay(morning)
    f.time = 20
    if (porch) {
      const guest = f.staff.find(a => a.profile.id === 'eddie')!
      Object.assign(f.pilot, { x: guest.x + 1.45, y: guest.y - 1.3, z: guest.z, yaw: Math.PI / 2 })
    } else {
      checkBoard(f.day, f.time)
      selectJob(f, f.day.jobs.findIndex(job => job.terms?.lift === 'return'))
      const { x, y, z } = f.cargo!.from
      Object.assign(f, { x, y, z: z + 9, grounded: false, rpm: 1, lever: .54, cushion: 0, steadyTime: 1 })
      f.engine = { ...engine(false), fuel: morning.aircraft.fuel }
      Object.assign(f.pilot, { mode: 'seated', x, y, z: f.z, focus: 0 })
    }
    stand(f.pilot)
    f.rooms!.resume?.(f, 0)
    return rehearsal(newGameSave(f))
  }
  if (name === 'porch-swing') {
    const morning = summerMorning(7)
    morning.number = 51
    morning.season!.cabin = { stage: 'home', roof: 'fixed', stove: 'fixed', swing: true }
    morning.season!.plan = summerPlan(morning.season!, morning.number)
    const f = startDay(morning)
    f.time = 20
    Object.assign(f.pilot, { x: turnoff.x - 2.25, y: turnoff.y - 6.1, z: turnoff.z, yaw: 2.25 })
    stand(f.pilot)
    f.rooms!.resume?.(f, 0)
    return rehearsal(newGameSave(f))
  }
  if (name === 'mina') {
    const morning = summerMorning(7)
    morning.number = 23
    morning.season!.plan = summerPlan(morning.season!, morning.number)
    const f = startDay(morning)
    const { x, y } = stations.green
    f.time = 20
    Object.assign(f.pilot, { x: x - .35, y: y + 1.65, z: 0, yaw: -Math.PI / 2 })
    stand(f.pilot)
    f.rooms!.resume?.(f, 0)
    Object.assign(f.pepper!, { x: x - 1.35, y: y + 1, z: 0, nap: 0, awake: true })
    return rehearsal(newGameSave(f))
  }
  const ready = name && approach(name)
  if (ready) return rehearsal(newGameSave(ready))
  const practice = {
    tether: 'generator', canyon: 'bolts', pickup: 'crag', breakfast: 'two-rolls',
    cliff: 'ledge', arm: 'pier', ankle: 'last-step', head: 'cove',
  } as const
  if (!name || !Object.hasOwn(practice, name)) return
  const id = practice[name as keyof typeof practice]
  const morning = firstMorning()
  morning.number = firstBooking(id)
  if (!morning.number) return rehearsal(JSON.stringify({ morning: firstMorning() }))
  const { x, y, z } = jobSites().find((p) => p.name === jobs[id].from)!
  const task = jobs[id]
  if (task.kind === 'passenger' && (task.call || id === 'two-rolls')) Object.assign(morning.aircraft, { x, y, z })
  // A named rehearsal jumps straight to its own assignment. Other
  // offers and later calls keep their timing and normal acceptance flow.
  const f = startDay(morning)
  f.time = 3
  checkBoard(f.day, f.time)
  const slot = f.day.jobs.findIndex(job => job.id === id)
  const job = f.day.jobs[slot]
  if (job.offer === 'standby') job.offer = 'radio'
  selectJob(f, slot)
  if (id === 'generator') {
    Object.assign(f, { x, y, z: z + 9, grounded: false, rpm: 1, lever: 0.54, cushion: 0, steadyTime: 1 })
    f.engine = { ...engine(false), fuel: morning.aircraft.fuel }
    Object.assign(f.pilot, { mode: 'seated', x, y, z: f.z, focus: 0 })
    f.rooms = cottageRooms()
  } else if (id !== 'bolts') {
    if (id === 'crag') {
      // The pickup tutorial starts at the invitation, after the walk
      // from the shop. Ordinary days and story previews keep the walk.
      Object.assign(f.truck, { x: x - 1, y: y - 6 })
      const visitor=f.staff.find(a=>a.profile.id===task.client)!
      takeWalk(visitor,[visitor.trip!.path.at(-1)!],'pickup',true)
    }
    Object.assign(f.pilot, { x: x + (id === 'crag' ? 7.5 : 2.37), y: y + (id === 'crag' ? 1.8 : 0.49), z, yaw: id === 'cove' ? 1 : -Math.PI / 2 })
    f.rooms = cottageRooms()
    f.rooms.resume?.(f, 0)
  }
  stand(f.pilot)
  return rehearsal(JSON.stringify({ morning, state: snapshot(f) }))
}

function rehearsal(value: string) {
  return workingSession({
    getItem: () => value,
    setItem: (_, data) => {
      value = data
    },
  }, firstMorning, value)
}

// A single atomic write contains the current shift and its morning. An
// optional safe stop belongs to this same shift. Never resume a wreck,
// even if the tab closes while the aircraft is still coming to rest.
export function workingSession(store?: Store, opening = firstMorning, approachSave?: string, from?: Recovery) {
  let current: string | null = null
  let problem: SaveProblem | undefined
  let notice = ''
  try {
    store ??= valleyProgress()
    current = store.getItem(saveKey)
  } catch {
    problem = unavailable
  }
  let f: WorkingFlight
  let drive: WorkingFlight | undefined
  const recent: Tick[] = []
  let base = ''
  let stop = ''
  let resumed = false
  let damaged: string | undefined
  let point: Recovery | undefined
  let ticks = 0
  function load(data: string, from: Recovery = 'live'): Loaded {
    let fault: unknown = Error('Invalid morning')
    for (const point of recoveries.slice(recoveries.indexOf(from)))
      for (let copy = 0; copy < 3; copy++) {
        // Replay mutates the flight. Start every attempt from fresh bytes, never
        // a partially applied sequence of controls or payments.
        const save = JSON.parse(data) as Save
        const morning = savedMornings(save)[copy]
        if (!morning) continue
        try {
          const loaded = loadPoint({ ...save, morning }, point)
          if (loaded) return { ...loaded, point, notice: recoveryNotice[point] ?? (copy ? 'Repaired this save' : undefined) }
        } catch (error) {
          if (error instanceof Error && error.message === 'Newer survey') throw error
          fault = error
        }
      }
    throw fault
  }

  function loadPoint(save: Save, point: Recovery): Loaded | undefined {
    if (save.morning.season && !validSummerPlan(save.morning.season)) throw Error('Invalid morning')
    const backup = save.stop === true ? undefined : save.stop
    const survey = save.state?.survey ?? save.survey ?? backup?.survey ?? 1
    if (survey > currentSurvey || (save.survey ?? 1) > currentSurvey)
      throw Error('Newer survey')
    if (save.morning.memories) save.morning.memories = restoreMemories(save.morning.memories)
    if (survey < hospitalSetback) moveAircraft(save.morning.aircraft, survey)
    if (survey < hospitalSetback) movePickup(save.morning.pickup, survey)
    if (survey < hillCabin && save.morning.season?.cabin) {
      moveFromOldCabin(save.morning.aircraft)
      moveFromOldCabin(save.morning.pickup)
    }
    if (save.state?.survey === hospitalSetback) migrateCabin(save.state)
    if (backup?.survey === hospitalSetback) migrateCabin(backup)
    const { morning } = save
    if (point === 'live') {
      if (save.state) return readShift(save, save.state, survey)
      if (save.stop !== undefined || save.tail !== undefined) return
      refreshBriefs(morning)
      return { flight: startDay(morning, save.dream) }
    }
    // An empty tail makes this the live save again. A damaged one may have no length.
    if (point === 'checkpoint')
      return save.state && save.tail && save.tail.length !== 0 ?
        readShift({ ...save, tail: undefined, selected: undefined }, save.state, survey) : undefined
    if (point === 'stop') {
      if (!backup || backup.survey !== currentSurvey || backup.day?.morning?.number !== morning.number ||
          backup.day.morning.season?.seed !== morning.season?.seed) return
      const safe = readShift({ morning, stop: true, recovered: true }, backup, currentSurvey)
      return safe.stop ? safe : undefined
    }
    refreshBriefs(morning)
    return { flight: startDay(morning) }
  }

  function readShift(save: Save, state: NonNullable<Save['state']>, survey: number): Loaded {
    state.day.morning = save.morning
    if (state.memories) state.memories = restoreMemories(state.memories)
    const active = restore(state)
    const protectedState = save.stop === true ? state : save.stop
    let hasStop = false
    if (protectedState) {
      try {
        hasStop = sameShift(protectedState, active)
        if (hasStop && protectedState !== state) {
          protectedState.day.morning = save.morning
          hasStop = validShift(protectedState.day)
          if (hasStop) refreshBriefs(save.morning, protectedState.day)
        }
      } catch {
        // A corrupt backup cannot invalidate a healthy active flight.
        hasStop = false
      }
    }
    refreshBriefs(save.morning, active.day)
    if (active.day.shift) {
      if (active.day.shift.savedJobs && !hasStop) active.day.shift.savedJobs = 0
      if (hasStop && save.recovered) {
        active.day.shift.landmarks = save.morning.season?.landmarks
        notify(active.day, active.time, 'Back at your last safe stop · Completed work kept')
      }
      delete active.day.shift.fuelLimit
      if (active.hose.place === 'connected') {
        active.day.shift.fuelPaused = true
        active.engine.refuelling = false
      }
    }
    state.survey = currentSurvey
    const checkpointData = JSON.stringify(slotState(state))
    const previous = hasStop && protectedState ? save.stop === true ? checkpointData : JSON.stringify(slotState(protectedState)) : ''
    const inputs: Tick[] = []
    for (const tick of save.tail ?? []) {
      if ('board' in tick) {
        applyBoardAction(active, tick.board)
        inputs.push(tick)
        continue
      }
      const count = tick.repeat ?? 1
      if (!Number.isSafeInteger(count) || count <= 0 || count > 60 * 60 * 24 * 60)
        throw Error('Invalid input sequence')
      const input = tick.input as Controls & { callDaisy?: boolean }
      if (!Number.isFinite(tick.wind) || !input ||
          ![input.forward, input.right, input.pedal, input.lever].every(Number.isFinite) ||
          (input.walk && ![input.walk.x, input.walk.y].every(Number.isFinite))) throw Error('Invalid controls')
      if (input.callDaisy) input.callPepper = true
      for (let i = 0; i < count; i++) stepDay(active, input, tick.wind)
      inputs.push(tick)
    }
    if (accident(active)) return { flight: startDay(save.morning, true) }
    if (save.selected !== undefined) {
      const selected = active.day.jobs[save.selected]
      if (selected && !selected.offer && !selected.paid) active.day.selected = save.selected
    }
    // Persist recovered parking even while the resumed game is paused.
    return { flight: active, base: survey < currentSurvey && checkpoint(active) ? '' : checkpointData, inputs, stop: previous }
  }
  // Build the replacement first. An unreadable save must leave the running
  // flight, its checkpoint and any mid-climb inputs together.
  function resume(data: string, from?: Recovery) {
    const loaded = load(data, from)
    current = data
    problem = undefined
    notice = loaded.notice ?? ''
    damaged = notice ? data : undefined
    resumed = loaded.base !== undefined
    point = loaded.point
    ticks = 0
    base = loaded.base ?? ''
    stop = loaded.stop ?? ''
    recent.length = 0
    for (const input of loaded.inputs ?? []) recent.push(input)
    return loaded.flight
  }
  try {
    f = current ? resume(current, from) : startDay(opening())
  } catch (error) {
    const message = error instanceof Error && error.message === 'Newer survey'
      ? 'Saved by a newer version. Autosave is off.' : 'Saved day unreadable. Autosave is off.'
    problem = { kind: 'invalid', message }
    f = startDay(opening())
  }
  let attemptedAt = f.time
  function write(data: string, expected = current) {
    try {
      store ??= valleyProgress()
      // Keep the last damaged slot for recovery. Don't replace it just
      // because the pilot opened the game, or if the backup cannot fit.
      if (damaged && expected === damaged && store.getItem(saveKey) === expected)
        store.setItem(saveKey + ':recovery', damaged)
      problem = writeSave(store, expected, data)
    } catch {
      problem = unavailable
    }
    if (problem) return false
    current = data
    damaged = undefined
    return true
  }
  function saveData() {
    const incident = accident(f)
    const morning = incident ? restartMorning(f) : f.day.morning
    if (f.day.shift?.savedJobs === undefined) stop = ''
    if (incident && stop) return '{"morning":' + JSON.stringify(morning) + ',"state":' + stop + ',"stop":true,"recovered":true}'
    if (incident) return JSON.stringify({ morning, dream: true, survey: currentSurvey })
    // Replay short transitions and climbs with live geometry references
    // from the last rest, including a rest suspended from a line.
    if (checkpoint(f)) {
      const paid = newStop(f)
      if (paid) f.day.shift!.savedJobs = paid
      base = JSON.stringify(slotState(snapshot(f)))
      if (paid) stop = base
      recent.length = 0
    }
    if (!base) base = JSON.stringify(slotState(snapshot(startDay(morning))))
    if (recent.length > 1) {
      const runs = packInputs(recent)
      recent.length = 0
      for (const run of runs) recent.push(run)
    }
    return (
      '{"morning":' +
        JSON.stringify(morning) +
        ',"state":' +
        base +
        (stop ? ',"stop":' + (stop === base ? 'true' : stop) : '') +
        ',"tail":' +
        JSON.stringify(recent) +
        ',"selected":' +
        f.day.selected +
        '}'
    )
  }
  function save() {
    // Storage failures retry at the normal cadence. A conflict or invalid
    // slot needs the player's decision, including on pagehide and unmount.
    if (problem?.kind === 'conflict') return
    attemptedAt = f.time
    // Still compact the input history if the slot is unreadable.
    const data = saveData()
    if (problem?.kind !== 'invalid') write(data)
  }
  if (!base && !problem && !damaged) save()
  function commit(next: WorkingFlight) {
    // On a night call return to the ringing radio. The rescue is still
    // compulsory and abandoning it still costs the entire day.
    const shift = next.day.shift
    if (shift?.alarm && !shift.final && shift.savedJobs !== undefined)
      shift.savedJobs = paidWork(next.day)
    const alarm = shift?.alarm && !shift.final && shift.savedJobs
    const point = alarm ? JSON.stringify(slotState(snapshot(next))) : ''
    const data = point ? '{"morning":' + JSON.stringify(next.day.morning) + ',"state":' + point + ',"stop":true}' : newGameSave(next)
    if (problem?.kind === 'invalid' || problem?.kind === 'conflict' || !write(data)) return f
    f = next
    stop = point
    recent.length = 0
    base = ''
    attemptedAt = f.time
    notice = ''
    return f
  }
  function wake(morning: Morning, dream: boolean) {
    stop = ''
    f = startDay(morning, dream)
    recent.length = 0
    save()
    return f
  }
  return {
    get flight() {
      return drive ?? f
    },
    get onLastDrive() { return !!drive },
    endDrive() {
      drive = undefined
    },
    get warning() {
      return problem?.message ?? notice
    },
    get problem() {
      return problem
    },
    get resumed() {
      return resumed
    },
    get age() {
      return ticks * dt
    },
    // After a failure, the next point worth trying without asking the pilot.
    get recovery(): Recovery | undefined {
      if (!current || !point || ticks > settling) return
      const later = recoveries.slice(recoveries.indexOf(point) + 1)
      return later.find(next => next === 'morning' || (next === 'stop' ? this.safeStop : !!recent.length))
    },
    get point() {
      return point
    },
    get safeStop() {
      return !!stop && stop !== base
    },
    save,
    checkForChanges() {
      if (!store || problem?.kind === 'conflict') return
      try {
        const other = store.getItem(saveKey)
        if (other !== current) problem = conflict(other)
      } catch {
        problem ??= unavailable
      }
    },
    resolveConflict(choice: 'load' | 'keep') {
      const pending = problem
      if (pending?.kind !== 'conflict' || !store) return false
      try {
        if (choice === 'load') {
          const latest = store.getItem(saveKey)
          if (latest !== pending.other) {
            problem = conflict(latest, true)
            return false
          }
          if (!latest || !pending.day) return false
          f = resume(latest)
        } else if (!write(saveData(), pending.other)) {
          problem = problem?.kind === 'conflict' ? conflict(problem.other, true) :
            { ...pending, message: 'Unable to save this session. Try again.' }
          return false
        }
      } catch {
        problem = { ...pending, message: 'Unable to read the other save. Try again.' }
        return false
      }
      attemptedAt = f.time
      return true
    },
    board(action: BoardAction) {
      if (problem?.kind === 'conflict') return false
      if (!applyBoardAction(f, action)) return false
      // Mid-climb saves replay from the last firm footing. Keep changes
      // to the board in sequence with inputs, without advancing physics.
      recent.push({ board: action })
      save()
      return true
    },
    tick(input: Controls, wind: number, afterFrame?: (checkpoint: () => void) => void) {
      if (problem?.kind === 'conflict') return
      if (drive) {
        if (drive.homecoming !== undefined) {
          if (input.interact || openTailgate(drive, dt)) drive = undefined
          return
        }
        step(drive, { ...neutral(), walk: input.walk, toggleLight: input.toggleLight }, wind)
        if (reachedLastStop(drive)) {
          const home = restore(JSON.parse(JSON.stringify(snapshot(f))))
          home.day.shift!.winter!.arrived = true
          // Save first. Skipping the shot or reloading at the door must
          // never send Jason back to the start of the drive.
          if (commit(home) === home && home.day.shift!.winter!.choice === 'stay') atTailgate(drive)
          else drive = undefined
        } else if (accident(drive)) drive = undefined
        return
      }
      if (f.day.shift?.final) return
      const dusk = f.day.dusk
      const radio = f.day.transmission
      const priorFines = f.day.record.total
      const repairs = f.day.repairs?.total
      const earnings = f.day.earnings
      const memories = f.memories
      const pump = f.engine.refuelling
      const previous = accident(f)
      const mode = f.pilot.mode
      const part = f.day.shift?.service?.stage
      const bread = f.day.shift?.bread?.stop
      const favors = f.day.shift?.favors
      const rough = f.day.shift?.roughFlight
      const stack = f.day.shift?.orders.mill?.placed
      const resting = f.day.shift?.orders.mill?.rest
      const operating = f.day.shift?.orders.mill?.operating
      const exposures = f.day.shift?.orders.prints.length
      const reported = f.day.shift?.reported
      const cabin = f.day.shift?.cabin
      const sanding = f.day.shift?.sanding
      const ceremony = f.day.shift?.ceremony
      const eddie = f.day.shift?.eddie
      const mina = f.day.shift?.mina
      const fernView = f.day.shift?.fernView
      const assignment = f.day.jobs[f.day.selected]
      const visits = assignment?.visits
      const firstPier = assignment?.firstPier
      ticks++
      stepDay(f, input, wind)
      // Never write a pilot who is nowhere. The last save still has them.
      if (!placed(f)) throw Error('The pilot’s place in the valley was lost.')
      if (accident(f)) {
        if (!previous) save()
        return
      }
      recent.push({ input, wind })
      if (
        input.toggleLight || input.reply ||
        (f.day.shift?.savedJobs !== undefined && newStop(f)) ||
        input.releaseCargo ||
        ((assignment?.terms?.line || assignment?.terms?.pass || assignment?.terms?.stopover) && assignment.visits !== visits) ||
        firstPier !== assignment?.firstPier ||
        reported !== f.day.shift?.reported ||
        cabin !== f.day.shift?.cabin ||
        sanding !== f.day.shift?.sanding ||
        ceremony !== f.day.shift?.ceremony ||
        eddie !== f.day.shift?.eddie ||
        mina !== f.day.shift?.mina ||
        fernView !== f.day.shift?.fernView ||
        bread !== f.day.shift?.bread?.stop ||
        favors !== f.day.shift?.favors ||
        rough !== f.day.shift?.roughFlight ||
        part !== f.day.shift?.service?.stage ||
        stack !== f.day.shift?.orders.mill?.placed ||
        resting !== f.day.shift?.orders.mill?.rest ||
        operating !== f.day.shift?.orders.mill?.operating ||
        exposures !== f.day.shift?.orders.prints.length ||
        radio !== f.day.transmission ||
        memories !== f.memories ||
        f.day.earnings !== earnings ||
        f.day.record.total !== priorFines ||
        f.day.repairs?.total !== repairs ||
        dusk !== f.day.dusk ||
        (pump && !f.engine.refuelling) ||
        (mode !== f.pilot.mode && checkpoint(f))
      ) save()
      else if (f.time - attemptedAt >= (f.engine.refuelling ? 1 : 6)) {
        if (!afterFrame) save()
        else {
          // A pause, pagehide, incident or day change can save immediately
          // before the queued task. Never replay an older checkpoint over
          // that save. save() still checks the file for external changes.
          const flight = f, previous = current, attempted = attemptedAt
          afterFrame(() => {
            if (f === flight && current === previous && attemptedAt === attempted) save()
          })
        }
      }
    },
    sleep(recover = false, options: Settlement = {}) {
      if (problem?.kind === 'conflict' || bedtimeBlocker(f) || f.day.shift?.final) return f
      if (f.day.arrival) return this.firstNight()
      if (!f.day.shift) return wake(tomorrow(f, recover), false)
      const choice = { ...options, recover }
      if (f.day.jobs.some(j => j.overnight && j.offer === 'standby')) {
        const night = restore(JSON.parse(JSON.stringify(snapshot(f))))
        if (wakeForCall(night, choice)) return commit(night)
      }
      if (f.day.morning.number === seasonLength) {
        const result = settleSummer(f.day, choice)
        if (result.owing && !choice.confirmLoss) return f
        const closing = restore(JSON.parse(JSON.stringify(snapshot(f))))
        closing.day.shift!.final = result
        closing.day.shift!.draft = choice
        return commit(closing)
      }
      return commit(startDay(tomorrow(f, recover, choice)))
    },
    // From the pause menu, or by going to bed on the first evening.
    firstNight(skip = false) {
      if (!f.day.arrival || problem?.kind === 'conflict' || (!skip && bedtimeBlocker(f))) return f
      return commit(startDay(dayOne(f)))
    },
    winter(action: WinterAction) {
      const shift = f.day.shift
      if (!shift?.final || problem?.kind === 'conflict' || drive) return this.flight
      if (action === 'reply') {
        const answer = winterTalk(shift)?.next
        if (!answer) return f
        shift.winterReplies = (shift.winterReplies ?? 0) + 1
        if (answer.call === 'Mina') (shift.final.keepsakes ??= {}).ink = true
        save()
        return f
      }
      if (action === 'morning') return shift.winter?.choice === 'stay' ? this.keepFlying() : f
      if (action === 'drive') {
        if (shift.winter && !shift.winter.arrived) {
          drive = leaveTown(restore(JSON.parse(JSON.stringify(snapshot(f)))))
          drive.rooms = cottageRooms()
        }
        return this.flight
      }
      if (shift.winter) return f
      const closing = restore(JSON.parse(JSON.stringify(snapshot(f))))
      closing.day.shift!.winter = { choice: action }
      delete closing.day.shift!.winterReplies
      return commit(closing)
    },
    keepFlying() {
      const shift = f.day.shift
      if (!shift?.final || drive || shift.winter?.choice === 'north' || problem?.kind === 'conflict' ||
          (!shift.final.owned && shift.winter?.choice !== 'stay') || f.day.morning.number !== seasonLength) return f
      return commit(startDay(tomorrow(f, f.day.shift?.draft?.recover)))
    },
    restart() {
      if (approachSave) {
        const retry = load(approachSave).flight
        if (accident(f)) retry.day.dream = true
        return commit(retry)
      }
      if (problem?.kind === 'conflict' || f.day.shift?.final) return f
      if (accident(f) && stop) {
        const recovered = load(saveData())
        if (recovered.stop) {
          f = recovered.flight
          stop = recovered.stop
          recent.length = 0
          save()
          return f
        }
      }
      return wake(restartMorning(f), !!accident(f))
    },
    newGame() {
      if (problem?.kind === 'conflict') return problem.message
      const fresh = startDay(opening())
      const prior = problem
      if (!write(newGameSave(fresh))) {
        const message = problem?.message
        if (prior?.kind === 'invalid' && problem?.kind === 'storage') problem = prior
        return message
      }
      f = fresh
      stop = ''
      base = ''
      recent.length = 0
      attemptedAt = f.time
      notice = ''
    },
  }
}

// Story rehearsals keep the original calendar. A real pilot starts a
// summer. Loading an existing unversioned day preserves its contract.
export function summerSession(store?: Store, from?: Recovery, opening = arrivalMorning) {
  return workingSession(store, opening, undefined, from)
}
