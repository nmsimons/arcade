import { stageWork } from './dailyLife.ts'
import { breadStop, handleBread } from './bread.ts'
import { handleNeighbor, neighborStop } from './neighbors.ts'
import { opened } from './community.ts'
import { campUpgrades } from './camp.ts'
import { roadStops } from './roadStops.ts'
import { clearWedding, gather, stepWedding, weddingAction } from './wedding.ts'
import { atTurnoff, homeLot, movedIn, parkedForNight, returnCabinKey, yard } from './home.ts'
import { cabinPrompt, handleCabinAction, morningFromKit, visitPorch } from './turnoff.ts'
import { sandingTime, workbench } from './tableLeaf.ts'
import { passengerAction } from './passenger.ts'
import { available } from './conversation.ts'
import { profileFor } from './residents.ts'
import { eddieRoute } from './eddie.ts'
import { staffMember, nearbyPerson } from './staff.ts'
import { stepCargo, releaseTether, callGroundCrew } from './tether.ts'
import { dt, initialFlight, rotorRadius, step, type Controls, type Flight } from './flight.ts'
import { reserveLitres } from './engine.ts'
import { inReach } from './hose.ts'
import { insideTruck, recoverPickup } from './pickup.ts'
import { cottageRooms } from './lakeBuildings.ts'
import { runSpeed, stand } from './footwork.ts'
import { canPetPepper, pepper } from './pepper.ts'
import { tennisBall } from './ball.ts'
import { atRiverside, neighbours, riverside } from './district.ts'
import { exitGoal } from './buildings/exitGoal.ts'
import { worldPoint } from './buildings/axes.ts'
import { walkAt } from './buildings/walking.ts'
import { sill } from './errands.ts'
import { activeCall, dayClear, focusJob, isNight, offDuty, openDay, pending, pins, takeHome, updateRadio, wakeTime, type Assignment, type Day, type Morning } from './daybook.ts'
import { eveningBreak, minimumDay, newSummer, settleSummer, summerDusk, type Settlement } from './season.ts'
import { summerPlan } from './summerSchedule.ts'
import { roster } from './summerCalendar.ts'
import { inCharge, onHold, orderBook, pauseOrder, serviceDue, stepOrder } from './extraWork.ts'
import { atControls } from './millStation.ts'
import { handToBo, stageParts, stepService } from './maintenance.ts'
import { reconcileFuel, stepManifest } from './dispatchHelp.ts'
import { checkFlying } from './flyingRules.ts'
import { noteDirections } from './landmarks.ts'
import { shiftMark, visitingFriends } from './shiftGuide.ts'
import { checkRide } from './sentiment.ts'
import { overnight } from './story/runtime.ts'
import { controlLessons, lessonsDone } from './flightHints.ts'
import { landingRange, offers, setUpJobs, checkJobs, routeWind } from './jobs.ts'
import { stepPlatform, surveyControls } from './lineWork.ts'
import { crossingState } from './footbridge.ts'
import { ground, pads } from './valley.ts'
import { arrivalPlan } from './arrivalGuide.ts'
import { arrive, rollingIn, stepArrival } from './arrival.ts'
import { stepExchanges } from './exchanges.ts'

export type WorkingFlight = Flight & { day: Day }

const riversideCabin = neighbours.pilot.lot
const dispatch = riverside.hangar.lot
function furniture(lot: typeof riversideCabin, item: string) {
  const prop = walkAt(lot)(0).floor.props.find((p) => p.item === item)!
  return { ...worldPoint(lot, prop.x, prop.y), z: lot.z + sill, prop }
}
function cabinDesks(cabin: typeof riversideCabin) {
  return { cabin, bed: furniture(cabin, cabin.household === 'turnoff' ? 'double' : 'bed'), charts: furniture(cabin, 'charts') }
}
const riversideDesks = cabinDesks(riversideCabin)
const turnoffDesks = cabinDesks(neighbours.turnoff.lot)
const desks = (day: Day) => movedIn(day) ? turnoffDesks : riversideDesks
const board = furniture(dispatch, 'board')

export const atHome = (f: Flight) => f.rooms?.cut?.lot === homeLot(f.day)

const homePad = { x: 0, y: 0, z: 0, yaw: -Math.PI / 2 }
export const firstMorning = (): Morning => ({
  number: 1,
  balance: 42000,
  aircraft: { ...homePad, fuel: 180 },
})

export function summerMorning(seed?: number): Morning {
  const season = newSummer(seed)
  season.plan = summerPlan(season, 1)
  return { ...firstMorning(), season }
}

// A new summer opens the evening before, on the road in.
export function arrivalMorning(seed?: number): Morning {
  const season = newSummer(seed)
  season.plan = arrivalPlan()
  return { ...firstMorning(), season, arriving: 'road' }
}

// Nothing from the first evening reaches the books. Bo fills the tank and
// has the helicopter back on the pad, and the SUV stays where it was parked.
export function dayOne(f: WorkingFlight): Morning {
  const { x, y, z, c, s, slope, grade } = f.truck
  const season = { ...f.day.morning.season! }
  season.plan = summerPlan(season, 1)
  if (f.day.shift?.landmarks) season.landmarks = true
  const home = atRiverside(f.truck, 'road') && !insideTruck(f.truck, homePad.x, homePad.y, rotorRadius)
  return {
    ...firstMorning(), season,
    ...(f.day.firstSteps && { learned: f.day.firstSteps }),
    ...(home && { pickup: { x, y, z, c, s, slope, grade } }),
  }
}

export function startDay(
  morning = firstMorning(),
  dream = false,
  slate?: Assignment[],
  resuming = false,
): WorkingFlight {
  const season = morning.season
  const plan = season && (season.plan ?? summerPlan(season, morning.number))
  const day = openDay(morning, slate ?? plan?.jobs ?? offers(morning.number), dream)
  if (plan && season) {
    day.shift = {
      ...(morning.number === 42 && { ceremony: { line: 0 } }),
      ...(season.keepsakes?.eddie && { eddie: season.keepsakes.eddie }),
      ...(season.keepsakes?.mina && { mina: season.keepsakes.mina }),
      ...(season.cabin && { cabin: { ...season.cabin } }),
      page: plan.page, title: plan.title, note: plan.note, off: plan.off,
      ...(season.landmarks && { landmarks: true as const }),
      ...(season.safeStops && { savedJobs: 0 }),
      ...(plan.part && { service: { part: plan.part, stage: 'collect' as const } }),
      orders: orderBook(season.seed, morning.number),
    }
    if (plan.off) day.finished = 0
  }
  const f = Object.assign(initialFlight(undefined, 0, true, season ? morning.number : 0), { day })
  if (crossingState(morning) === 'open') {
    f.parking.washedOut = true
    f.ground = (x, y, fromZ = Infinity) => ground(x, y, fromZ, true)
  }
  if (season) {
    if (movedIn(day) && season.owned && season.extras) f.parking.upgrades = { ...season.extras }
    if (season.cabin?.swing) f.parking.upgrades.swing = true
    if (opened(season, 'shelter')) f.parking.upgrades.shelter = true
    if (opened(season, 'lodge')) f.parking.upgrades.lodge = true
    const restart = season.keepsakes?.power ? 4 : 10
    f.parking.campRows = morning.number < restart ? 2 : morning.number < restart + 4 ? 3 : 4
  }
  f.memories = morning.memories
  const { fuel, ...position } = morning.aircraft
  Object.assign(f, plan?.part ? homePad : position)
  f.engine.fuel = fuel
  if (morning.pickup && !plan?.part) Object.assign(f.truck, morning.pickup)
  const { cabin, bed } = desks(day)
  // On a service morning Bo leaves the serviced SUV at the house.
  if (movedIn(day) && (plan?.part || !morning.pickup))
    Object.assign(f.truck, { ...yard, c: 1, s: 0 })
  const p = f.pilot
  Object.assign(p, {
    mode: 'walking',
    x: bed.x - (bed.prop.item === 'double' ? 1.24 : 1.12),
    y: bed.y,
    z: cabin.z + sill,
    yaw: Math.PI,
    focus: 1,
    parking: f.parking,
  })
  f.rooms = cottageRooms()
  f.pepper = pepper(cabin)
  f.ball = tennisBall(cabin)
  setUpJobs(f)
  if (day.shift?.ceremony) gather(f)
  const visit = eddieRoute(f)
  if (visit) {
    const eddie = staffMember(profileFor('eddie'), visit)
    f.staff.push(eddie)
    if (morning.number === 30) stageWork(f, eddie, 'morning')
  }
  visitPorch(f)
  returnCabinKey(f)
  stageParts(f)
  if (morning.pickup) recoverPickup(f)
  f.rooms.resume?.(f, 0)
  stand(p)
  if (morning.arriving && !resuming) arrive(f, morning.arriving)
  return f
}

// The radio still reaches the pilot anywhere. The physical counter at
// Dispatch closes when the last person leaves for the night.
const dispatchOpen = (f: Flight) => !isNight(f) || f.staff.some(a => a.trip?.inside === dispatch)

export function atDesk(f: Flight, waking = false): 'board' | 'bed' | undefined {
  const p = f.pilot
  if (
    !f.day ||
    f.carry ||
    f.pepper?.pet ||
    f.time < wakeTime ||
    f.crash || f.fall ||
    p.mode !== 'walking' ||
    p.travel.mode !== 'ground' ||
    f.kit.place === 'hands' ||
    f.kit.transfer ||
    f.hose.place === 'hands' ||
    f.hose.transfer
  )
    return
  const near = (point: { x: number; y: number }, distance: number) => Math.hypot(point.x - p.x, point.y - p.y) < distance
  const lot = f.rooms?.cut?.lot
  const { cabin, bed, charts } = desks(f.day)
  const evening = f.day.arrival
  if (evening) return evening.stage === 'bed' && lot === cabin && near(bed, 1.83) ? 'bed' : undefined
  if (lot === cabin) {
    // The turn-in prompt is hidden when we first wake. Don't let a
    // hidden bed action steal the visible greeting beside the stove.
    if (near(bed, 1.83) && ((!waking && near(bed, 1.47)) || !canPetPepper(f))) return 'bed'
    if ((!movedIn(f.day) || f.rooms?.name === 'Kitchen') && near(charts, 1.95) &&
        typeof f.day.shift?.sanding !== 'number' && !cabinPrompt(f)) return 'board'
  }
  if (lot === dispatch && near(board, 2.66) && dispatchOpen(f)) {
    // Kit works beside the board. Use the closer target, except that a
    // highlighted invitation always takes priority over either of them.
    if (passengerAction(f)?.booking) return
    const person = available(f, nearbyPerson(f))
    if (!person || !near(person, Math.hypot(board.x - p.x, board.y - p.y))) return 'board'
  }
}

export function boardGoal(f: WorkingFlight) {
  if (f.day.arrival && f.day.arrival.stage !== 'bed') return
  if (f.pilot.mode !== 'walking' || f.time < wakeTime || f.conversation) return
  const { cabin, bed, charts } = desks(f.day)
  // With the work done, home means the front door and then the bed. The
  // middle of the cabin floor isn't somewhere to go.
  const mark = shiftMark(f)
  if (mark?.favour || mark?.vehicles === 'helicopter' || visitingFriends(f)) return
  if (offDuty(f.day) || mark?.label === 'Home') {
    if (atHome(f)) return { site: bed, radius: 0, subject: bed.prop }
    return exitGoal(f, cabin) ?? { site: cabin, radius: 0, door: cabin }
  }
  if (f.day.selected >= 0) return
  if (f.day.shift && (f.day.shift.orders.active || f.day.shift.recovery || serviceDue(f.day))) return
  // Once checked in, the radio reaches the pilot anywhere. Don't keep
  // pointing back to an empty board while waiting for or answering a call.
  if (f.day.checkedIn !== undefined && !f.day.jobs.some(job => job.offer === 'board')) return
  const lot = f.rooms?.cut?.lot
  const desk = lot === cabin ? charts : lot === dispatch && dispatchOpen(f) ? board : undefined
  if (desk) return { site: desk, radius: 0, subject: desk.prop }
  if (dispatchOpen(f)) return exitGoal(f, dispatch)
}

export function bedtimeBlocker(f: Flight) {
  if (atDesk(f) !== 'bed') return 'Walk to the bed in your cabin.'
  if (f.rider) return 'See your passenger off first.'
  if (!f.grounded || f.engine.stage !== 'off') return 'Park and shut down the helicopter first.'
  if (f.hose.place !== 'pump') return 'Return the fuel hose to the pump first.'
  if (f.day?.shift) {
    if (activeCall(f.day)) return 'A rescue is still in progress.'
    if (serviceDue(f.day)) return 'Get the helicopter ready with Bo first.'
    if (!dayClear(f.day)) return 'Work remaining · Check the job board.'
    if (f.day.shift.orders.active) return f.day.shift.orders.practice ?
      f.day.shift.favor === 'rack' || f.day.shift.orders.practice === 'approach' ?
        'Finish the favor or pause it in Blackwood.' : 'End practice in Extra work.' : 'Finish or release your order.'
    if (f.day.shift.recovery && f.day.shift.recovery.stops < 4) return 'Finish the SUV deliveries first.'
  }
  return ''
}

export function recoveryStatus(f: WorkingFlight) {
  const { number, season } = f.day.morning
  if (season && roster(season.seed, number + 1, season.winterWeek) === 'parts') return
  if (!f.grounded || f.crash || f.engine.stage !== 'off' || f.engine.fuel > reserveLitres || inReach(f)) return
  if (f.rider || f.hose.place !== 'pump') return
  return insideTruck(f.truck, homePad.x, homePad.y, rotorRadius) ? 'blocked' : 'available'
}

// A pilot can walk home and leave either vehicle on tomorrow’s worksite.
// The camp crew clears just that site. Keep the fuel and stay at camp.
export function clearWorksite(f: WorkingFlight, result: Morning['season']) {
  const today = f.day.morning.season
  const site = campUpgrades.find(b => opened(result, b.upgrade) && !opened(today, b.upgrade) &&
    (b.upgrade === 'lodge' || 'canopy' in b))
  if (!site) return
  const within = (p: { x: number; y: number }, margin: number) =>
    Math.hypot(Math.max(0, Math.abs(p.x - site.x) - site.w), Math.max(0, Math.abs(p.y - site.y) - site.d)) < margin
  const tail = { x: f.x - 7 * Math.cos(f.yaw), y: f.y - 7 * Math.sin(f.yaw) }
  const aircraft = within(f, rotorRadius + .5) || within(tail, 1.4)
  const truck = within(f.truck, 2.6)
  if (!aircraft && !truck) return
  const pad = pads.find(p => p.name === 'Canyon camp')!
  const road = roadStops['Canyon camp']
  const parked = !truck && insideTruck(f.truck, pad.x, pad.y, rotorRadius + 1)
  const close = !aircraft && Math.hypot(f.x - road.x, f.y - road.y) < 10
  return {
    aircraft: aircraft && { x: pad.x + (parked ? f.truck.x <= pad.x ? 8 : -8 : 0), y: pad.y, z: pad.z, yaw: -Math.PI / 2 },
    truck: truck && { x: road.x, y: road.y + (close ? f.y <= road.y ? 11 : -11 : 0),
      z: road.z + .025, c: 1, s: 0, slope: 0, grade: 0 },
  }
}

// Closing the books is the only operation that advances the date. The
// next opening balance already includes tonight's bills. Never top up.
export function tomorrow(f: WorkingFlight, requestRecovery = false, choice: Settlement = {}): Morning {
  const { x, y, z, c, s, slope, grade } = f.truck
  const recover = requestRecovery && recoveryStatus(f) === 'available'
  const result = f.day.morning.season && (f.day.shift?.final ?? settleSummer(f.day, { ...choice, recover }))
  const number = f.day.morning.number + 1
  // Returning the keys closes the purchase agreement. Preserve the summer
  // receipt, but never carry a purchase balance or title into a hired shift.
  const next = result && f.day.shift?.winter?.choice === 'stay'
    ? { ...result, winterWeek: true as const, ...(!result.owned && { hired: true as const, owing: 0 }) } : result
  const season = next && { ...next, plan: summerPlan(next, number) }
  // Bo brings both vehicles to the workshop overnight for a booked
  // service. The helicopter comes back with exactly the fuel left in it.
  const move = clearWorksite(f, season)
  const pad = recover || season?.plan.part ? homePad : move?.aircraft || { x: f.x, y: f.y, z: f.z, yaw: f.yaw }
  return {
    number,
    balance: result?.receipt?.cash ?? takeHome(f.day, recover),
    ...(season && { season }),
    ...(f.memories && { memories: overnight(f.memories, f.day.morning.number) }),
    aircraft: { ...pad, fuel: Math.max(0, f.engine.fuel - (f.day.shift?.suppliedLeft ?? 0)) },
    ...(!season?.plan.part && !f.day.shift?.winter?.arrived && { pickup: move?.truck || { x, y, z, c, s, slope, grade } }),
  }
}

export function wakeForCall(f: WorkingFlight, choice: Settlement) {
  const { day, time } = f
  const job = day.jobs.find(j => j.overnight && j.offer === 'standby' && pending(j))
  if (!job || !day.shift) return false
  job.offer = 'radio'
  day.transmission = job.id
  day.finished = null
  day.selected = -1
  day.dusk = time - summerDusk - 1
  day.shift.alarm = { time, clock: day.morning.season!.plan?.clock ?? '02:16' }
  if (day.shift.ceremony) clearWedding(f)
  day.shift.draft = choice
  day.notice = ''
  day.dream = false
  return true
}

export const wakingAtNight = (day: Day, now: number) =>
  !!day.shift?.alarm && now - day.shift.alarm.time < 3.8

export function stepDay(f: WorkingFlight, input: Controls, ambient: number) {
  const wind = routeWind(f, ambient)
  const { day } = f
  const wasGrounded = f.grounded
  const book = day.shift?.orders
  const night = wakingAtNight(day, f.time)
  const handoff = !!(input.action || input.interact) && !!handToBo(f)
  const operating = book?.mill?.operating ||
    (book?.active === 'rack' && !activeCall(day) && !inCharge(f) && (input.action || input.interact) && atControls(f))
  if (f.workout && (f.time - f.workout.start >= 5 || activeCall(day) || f.fall || f.crash ||
      input.vehicle || input.walk?.jump || input.walk?.drop || (input.walk && Math.hypot(input.walk.x, input.walk.y) > .1)))
    f.workout = undefined
  if (day.shift && typeof day.shift.sanding === 'number') {
    const elapsed = f.time - day.shift.sanding
    if (elapsed >= sandingTime) day.shift.sanding = 'done'
    else if (elapsed < 0 || !workbench(f) || activeCall(day) || f.fall || f.crash || input.vehicle ||
      input.walk?.jump || input.walk?.drop || (input.walk && Math.hypot(input.walk.x, input.walk.y) > .1))
      delete day.shift.sanding
  }
  const handled = !night && !handoff && !operating && (input.action || input.interact) &&
    (weddingAction(f) || handleNeighbor(f) || handleBread(f) || handleCabinAction(f))
  if (f.time < wakeTime || night || handoff || operating || handled || f.workout || typeof day.shift?.sanding === 'number')
    step(f, { lever: 0, forward: 0, right: 0, pedal: 0, ...rollingIn(f) }, wind)
  else {
    if (f.lineLens || input.camera) input = surveyControls(f, input)
    if (f.lineLens && book?.camera.open) pauseOrder(book)
    if (input.releaseCargo) {
      if (f.cargo?.line) releaseTether(f)
      else callGroundCrew(f)
    }
    const { pilot: p } = f
    const { x, y } = p
    const learning = p.mode === 'walking' && p.travel.mode === 'ground' ? day.firstSteps : undefined
    step(f, input, wind)
    // Record demonstrated actions in the day so restoring a save or replaying
    // its inputs doesn't repeat a lesson. Pushing against a wall doesn't count.
    const lessons = day.firstSteps, flown = lessons?.airborne ?? 0
    if (lessons && p.mode === 'seated' && !f.crash) {
      if (flown < controlLessons) {
        if (!f.grounded && !f.autoHover) lessons.airborne = Math.min(controlLessons, flown + dt)
      // One landing where the job wanted it, and that's learned too.
      } else if (flown < lessonsDone && f.grounded && (landingRange(f) ?? 99) < 24) lessons.airborne = lessonsDone
    }
    const walk = input.walk
    if (learning && walk && p.mode === 'walking' && !input.inspecting) {
      if (walk.jump && (p.travel.mode === 'air' || p.travel.mode === 'vault')) learning.jumped = true
      const distance = Math.min(dt * runSpeed, Math.hypot(p.x - x, p.y - y))
      if (distance && (walk.x || walk.y) && p.travel.mode === 'ground') {
        learning.walked += distance
        if (!f.rooms?.cut) learning.outdoors += distance
        if (Math.hypot(walk.x, walk.y) > .65) learning.ran = true
      }
    }
  }
  if (f.fall) return
  if (day.shift?.ceremony) stepWedding(f)
  if (f.cargo) stepCargo(f, dt, wind)
  if (f.crash) return
  if (day.arrival) stepArrival(f)
  else checkFlying(f, wasGrounded)
  checkRide(f, dt)
  noteDirections(f)
  if (!day.shift && day.dusk !== null) return
  updateRadio(day, f.time)
  if (!day.shift?.exercise && f.time >= wakeTime + 1 && f.time - dt < wakeTime + 1) morningFromKit(f)
  if (day.finished == null) checkJobs(f)
  if (day.shift && !day.shift.exercise) stepExchanges(f, input)
  if (f.linePlatform || f.riders.length) stepPlatform(f, dt)
  if (day.shift) {
    const selected = day.jobs[day.selected]
    if (selected && onHold(f, selected)) {
      const rescue = day.jobs.findIndex(j => j.rescue && pending(j))
      // A pair can show both routes as held while the radio is ringing.
      // A lone instruction would still ask for a pickup we just suspended.
      if (rescue >= 0 || !pins(day)) focusJob(day, rescue)
    }
    reconcileFuel(f)
    stepManifest(f, dt)
    stepService(f, handoff)
    stepOrder(f, input, dt)
    if (activeCall(day) || day.dusk !== null) return
    // Let Leon finish the last paid rack before he closes up for night duty.
    const finishingRack = book?.active === 'rack' && !book.practice
    if (day.shift.late && !finishingRack && f.time >= minimumDay + wakeTime) day.dusk = f.time
    if (day.dusk !== null || inCharge(f) || serviceDue(day)) return
  }
  if (day.finished != null) {
    // Deliveries can also come back by road. A parked aircraft at home
    // doesn't count while the pilot is still away in the pickup.
    const p = f.pilot
    const arrived =
      p.mode === 'seated'
        ? parkedForNight(f)
        : (p.mode === 'driving' || (p.mode === 'walking' && p.travel.mode === 'ground')) &&
          (atRiverside(p, 'road') || atTurnoff(day, p))
    if (arrived && day.shift && (breadStop(f) || neighborStop(f))) return
    if (arrived && day.shift) {
      day.shift.homeAt ??= f.time
      if (!day.shift.orders.active && f.time >= Math.max(minimumDay + wakeTime, day.shift.homeAt + eveningBreak)) day.dusk = f.time
    } else if (arrived) day.dusk = f.time
  }
}
