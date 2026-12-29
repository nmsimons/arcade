import { searchFootprint } from './searchlight.ts'
import { searchArea, searchContact, searchRadius, sweeping } from './backcountry.ts'
import { weddingPrompt } from './wedding.ts'
import { breadPrompt } from './bread.ts'
import { neighborPrompt } from './neighbors.ts'
import { cabinPrompt } from './turnoff.ts'
import { wreck } from './lostTimber.ts'
import { onFinal, type SchoolMark } from './training.ts'
import { drawBinoculars } from './binoculars.ts'
import { canCallPepper, canPetPepper } from './pepper.ts'
import { ballHint } from './ball.ts'
import { actionButton, chartButton, jumpButton, sprintButton } from './buttons.ts'
import { atGenerator, cargoName, inDropZone, slingTrim } from './tether.ts'
import { canLower } from './abseil.ts'
import { readyToTravel, rightDoorsBusy } from './boarding.ts'
import { jobSites, passengerNames, waypoint } from './jobs.ts'
import { missionRange, pinColors, type Objectives } from './trackedJobs.ts'
import { deliverySurface } from './consignments.ts'
import { boardGoal, type WorkingFlight } from './workingDay.ts'
import { atHolds, tower } from './gym.ts'
import { atLine, lineEnd, lineLength } from './rappel.ts'
import { mineChart } from './mineChart.ts'
import { chimneyHold, inChimney, rappelEdge } from './chimney.ts'
import { mineHint } from './mine.ts'
import { liftHint, rescueHint } from './rescue.ts'
import { passengerAction } from './passenger.ts'
import { interruption } from './holdActions.ts'
import { flightLesson, heightHint } from './flightHints.ts'
import { instrumentScale } from './instrumentScale.ts'
import { finderAngle, wayFinder } from './wayFinder.ts'
import { roadDirections } from './roadDirections.ts'
import { exchange } from './exchanges.ts'
import { walkingDirections } from './walkingDirections.ts'
import { neighbour, nearbyPerson } from './staff.ts'
import { inMill, millClosed } from './millStation.ts'
import { millDesk } from './extraWork.ts'
import { greetingTarget } from './conversation.ts'
import { nearTruck, slidesAcross } from './pickup.ts'
import { chassis, oneMph } from './driving.ts'
import { atCargoDoors, bagAction, payload, parcels } from './supplies.ts'
import { handToBo } from './maintenance.ts'
import { canClipIn, nearLine, walkingAhead } from './traversal.ts'
import { cockpitStep, pepperDoor, nearDoor } from './pilot.ts'
import { basis, bounceRate, clamp, hardLandingRate, hoverLever, softLandingLimits } from './flight.ts'
import { criticalLitres, idleCollectiveRaised, reserveLitres, tankLitres } from './engine.ts'
import { filler, fromPump, hoseAction, inReach, interlock, pumpAt, pumpHeight, reach } from './hose.ts'
import type { Flight } from './flight.ts'
import type { View } from './view.ts'
import type { Site } from './region.ts'
import { plungePool, sink } from './canyon.ts'
import { pads, townGreen } from './valley.ts'
import { onGreen } from './flyingRules.ts'
import { riversideChart } from './riversideChart.ts'
import { drawHeldChart } from './heldChart.ts'
import { wakeTime } from './daybook.ts'

export function firstStepHint(f: WorkingFlight, controller: boolean) {
  const p = f.pilot, steps = f.day.firstSteps
  if (p.mode === 'seated') return f.lineLens || f.day.shift?.orders.camera.open ? undefined :
    flightLesson(f, controller) ?? heightHint(f, controller)
  // The first thing anyone does in the valley is drive into it.
  if (f.day.arrival?.stage === 'road' && p.mode === 'driving') {
    if (f.time < wakeTime) return
    if (f.truck.y > 560) return { action: 'Drive', keys: controller ? 'RT / R2 · Steer with the left stick' : 'WASD or arrows' }
    return
  }
  if (!steps || f.time < wakeTime || f.day.dusk !== null || f.crash || f.conversation || f.carry ||
      p.mode !== 'walking' || p.travel.mode !== 'ground' || p.injury || p.bed || p.feedback ||
      f.kit.transfer || f.hose.transfer || f.hose.place === 'hands' || f.pepper?.pet) return
  if (steps.walked < 1.8) return { action: 'Move', keys: controller ? 'Left stick' : 'WASD or arrows' }
  const teachRun = !steps.ran && steps.outdoors > 1 && steps.outdoors < 13
  if (f.rooms?.cut || (!teachRun && steps.jumped)) return
  const ahead = walkingAhead(f)
  if (ahead === 'low' && !steps.jumped) return { action: 'Jump', keys: controller ? jumpButton.label : 'Space' }
  if (ahead === 'open' && teachRun) return { action: 'Sprint', keys: controller ? 'Hold ' + sprintButton.label : 'Hold Shift' }
}

function hoseHint(f: Flight, key: string) {
  const h = f.hose
  if (h.transfer) return {
    take: 'Taking nozzle', connect: 'Connecting hose', disconnect: 'Disconnecting hose', return: 'Returning nozzle',
  }[h.transfer.action]
  switch (hoseAction(f)) {
    case 'take': return key + '  Take fuel nozzle'
    case 'return': return key + '  Return nozzle'
    case 'connect': return interlock(f) || key + '  Connect hose'
    case 'disconnect': {
      const amount = f.engine.fuel
      const status = amount === tankLitres ? 'Tank full' : interlock(f) || Math.floor(amount) + ' / ' + tankLitres + ' L'
      return status + '     ' + key + '  Disconnect'
    }
  }
  if (h.place !== 'hands') return ''
  if (fromPump(f.pilot.x, f.pilot.y, pumpAt(f)) > reach - 0.7) return 'Hose at full reach'
  return h.returning || !inReach(f) ? 'Return the nozzle to the pump' : 'Take the nozzle behind the left door'
}

export type HudMessage = {
  text: string
  tone?: 'warning' | 'danger'
  detail?: string
  softLanding?: boolean
}

export const hudScale = (w: number, h: number) => Math.max(1, Math.min(2, w / 1440, h / 900))
export { instrumentScale }

// Lay out every overlay in the same units, including projected world
// points. The camera and the canvas backing resolution stay untouched.
export function hudView(view: View, scale: number): View {
  if (scale === 1) return view
  return {
    ...view, w: view.w / scale, h: view.h / scale, zoom: view.zoom / scale,
    project(x, y, z) {
      const point = view.project(x, y, z)
      return { x: point.x / scale, y: point.y / scale }
    },
  }
}

// Expand the first metre per second either side of hover. Fast descents
// still move the pointer, and the digits remain live beyond the last tick.
function rateOffset(rate: number) {
  return -Math.sign(rate) * Math.min(26, 8 * Math.log2(1 + Math.abs(rate)))
}

function verticalInstrument(
  c: CanvasRenderingContext2D,
  v: View,
  centre: { x: number; y: number },
  top: number,
  climb: number,
  rate: string,
  color: string,
  rotorRadius: number,
  onApproach: boolean,
  left: boolean,
) {
  const { w, h, zoom } = v
  const size = Math.max(.88, instrumentScale(w, h))
  const width = 94 * size
  const half = 32 * size
  const gap = Math.max(50 * size, zoom * rotorRadius + 16)
  const x = Math.round(clamp(centre.x + (left ? -gap - width : gap), 8, w - width - 9))
  const y = Math.round(clamp(centre.y, top + half, h - 100 * size - half))
  c.save()
  c.translate(x, y)
  c.scale(size, size)

  // Outline just the marks and digits so the terrain shows through.
  const ink = '#071b19eb'
  c.beginPath()
  c.moveTo(15.5, -26)
  c.lineTo(15.5, 26)
  for (const tick of [-8, -4, -2, -1, 1, 2, 4, 8]) {
    const offset = Math.round(rateOffset(tick)) + 0.5
    c.moveTo(15.5, offset)
    c.lineTo(Math.abs(tick) === 1 ? 9.5 : 12, offset)
  }
  c.strokeStyle = ink
  c.lineWidth = 3
  c.stroke()
  c.strokeStyle = '#fff7dfde'
  c.lineWidth = 1
  c.stroke()
  c.beginPath()
  c.moveTo(9, 0)
  c.lineTo(20, 0)
  c.strokeStyle = ink
  c.lineWidth = 4
  c.stroke()
  c.strokeStyle = '#ffbb51'
  c.lineWidth = 2
  c.stroke()
  if (onApproach) {
    // The interval just below zero is the gentle touchdown window.
    const extent = rateOffset(-softLandingLimits.descent)
    c.fillStyle = ink
    c.fillRect(16, 1, 7, extent)
    c.fillStyle = '#91f4ce'
    c.fillRect(17, 2, 5, extent - 2)
  }
  const pointer = rateOffset(climb)
  c.fillStyle = color
  c.beginPath()
  c.moveTo(11, pointer)
  c.lineTo(1, pointer - 5)
  c.lineTo(1, pointer + 5)
  c.closePath()
  c.strokeStyle = ink
  c.lineWidth = 3
  c.stroke()
  c.fill()

  c.textAlign = 'left'
  c.lineWidth = 3.5
  const height = Math.max(0, v.clearance).toFixed(1) + ' m'
  c.font = '750 17px system-ui,sans-serif'
  c.strokeText(height, 26, -2, 68)
  c.fillStyle = '#fff7df'
  c.fillText(height, 26, -2, 68)
  c.font = '750 13px system-ui,sans-serif'
  c.strokeText(rate, 26, 16, 68)
  c.fillStyle = color
  c.fillText(rate, 26, 16, 68)
  c.restore()
}

export function dangerMessage(f: Flight, door: string) {
  const p = f.pilot
  if (f.crash || p.mode === 'seated') return ''
  if (f.unattended) {
    if (!f.grounded) return 'Chopper out of control!'
    if (p.mode === 'walking' && p.travel.mode === 'ground' && !f.kit.transfer && f.kit.place !== 'hands' && nearDoor(f))
      return 'Flight RPM    ' + door + '  Get back in'
    return 'Chopper unattended at flight RPM'
  }
  if (f.engine.stage === 'flameout') return 'Engine off · Chopper descending!'
  if (p.mode === 'exiting' && p.rappel && !f.autoHover) return 'Nobody’s flying the chopper!'
  return ''
}

function pilotLineHint(p: Flight['pilot'], action: string, jump: string, drop: string) {
  const line = p.rappel!
  if (line.release) {
    const verb = line.release.jump ? jump + ' to jump' : drop + ' to let go'
    return 'Hold ' + verb + ' · ' + Math.ceil(p.z - line.floor) + ' m drop'
  }
  if (line.fastening !== undefined && line.fastening < 1) return 'Clipping in'
  const paid = line.top - p.z + (p.travel.ride?.rise ?? 0)
  const hold = chimneyHold(p)
  if (paid >= lineLength - .04 && lineEnd(line) > line.floor) {
    const reach = hold ? action + '  Grab rock' : Math.ceil(lineEnd(line) - line.floor) + ' m to the floor'
    return 'End of line · ↑  Hoist    ' + reach
  }
  return 'Pilot line · ' + paid.toFixed(1) + ' / ' + lineLength + ' m    ↑  Hoist' + (hold ? '    ' + action + '  Grab rock' : '    ↓  Rappel')
}

// Draw gauges and world markers here. All player-facing instructions and
// feedback share the same text panel, including when the chart is open.
export function instruments(
  c: CanvasRenderingContext2D,
  f: Flight,
  v: View,
  passengers: number,
  hint: string,
  destination: number,
  overview = false,
  pickup?: number,
  controller = false,
  region?: import('./region.ts').Region,
  pixelNotice = false,
  lesson?: SchoolMark,
  via?: Site,
  chartSpace?: { top: number; tip?: DOMRect; panel?: DOMRect },
  bearing?: Site,
  routes?: Objectives,
  follow = true,
): HudMessage | undefined {
  const sites = region?.pads ?? (f.day ? jobSites() : pads)
  const leg = follow ? routes?.find(r => r.focused) : undefined
  const slot = follow ? leg?.slot ?? f.day?.slot : undefined
  const switchKey = leg && routes?.some(r => !r.focused && !r.held) ? controller ? 'D-pad →' : 'T' : undefined
  const goalColor = slot ? pinColors[slot] : lesson || f.day ? '#79f9db' : '#ffbb51'
  const { w, h, project } = v
  const door = controller ? 'Y / △' : 'E'
  const danger = dangerMessage(f, door)
  c.clearRect(0, 0, w, h)
  if (v.binoculars && !overview) drawBinoculars(c, w, h, v.binoculars)
  if (v.transition > 0 && v.transition < 1) {
    // Close briefly over the lens change, reversing on a short squeeze.
    const closed = Math.min(1, (0.5 - Math.abs(v.transition - 0.5)) / 0.44)
    const lid = closed * closed * (3 - 2 * closed) * h * 0.62
    c.save()
    c.fillStyle = '#071416'
    c.fillRect(0, 0, w, lid)
    c.translate(0, h)
    c.scale(1, -1)
    c.fillRect(0, 0, w, lid)
    c.restore()
    return danger ? { text: danger, tone: 'danger' } : undefined
  }
  if (f.fall || (f.crash && f.pilot.mode === 'seated')) return
  if (v.binoculars && !overview) {
    if (danger) return { text: danger, tone: 'danger' }
    if (v.binoculars.showHint && v.binoculars.elapsed < 3)
      return { text: controller ? 'R3  Binoculars · Release LT / L2 to return' : 'Space  Binoculars · Release B to return' }
    return
  }
  if (overview && f.mine.inside) {
    mineChart(c, f, w, h, Math.max(chartSpace?.top ?? 60, chartSpace?.panel?.bottom ?? 0, chartSpace?.tip?.bottom ?? 0))
    return danger ? { text: danger, tone: 'danger' } : undefined
  }
  const observed = f.pilot.mode === 'seated' ? f : f.pilot
  function find(to: { x: number; y: number; z: number }, name: string, range?: string, color = goalColor, bearingOnly = false) {
    const guide = f.day && !bearingOnly && !overview
    const road = guide && f.pilot.mode === 'driving' ? roadDirections(f.truck, to) : undefined
    const walk = guide && f.pilot.mode === 'walking' ? walkingDirections(f, to) : undefined
    const aim = road?.aim ?? walk?.aim ?? to
    if (road) range = Math.round(road.meters) + ' m'
    const angle = finderAngle(v.rotation, aim.x - observed.x, aim.y - observed.y)
    wayFinder(c, w, h, f.pilot.mode === 'seated', { name, range, cue: road?.cue ?? walk?.cue, angle, color, slot, switchKey })
  }
  // The mine has its own chart, and leaves its passages unmarked.
  if (f.day && (!overview || (leg && w >= 870 && h >= 490)) && !f.stopped && !f.mine.inside) {
    if (leg && !leg.point.mapOnly) find(leg.point, leg.point.name, missionRange(leg, observed), leg.color, leg.directionOnly)
    else if (!routes && observed !== f && (f.day.selected >= 0 || f.day.shift)) {
      const work = f as WorkingFlight
      const mark = waypoint(work)
      const indoors = mark?.label === 'Home' && f.rooms?.name ? boardGoal(work) : undefined
      const point = indoors?.subject ? { ...indoors.site, label: 'Bed', bearing: false } : mark
      if (point?.label) find(point, point.label, point.bearing ? undefined :
        Math.round(Math.hypot(point.x - observed.x, point.y - observed.y)) + ' m', goalColor, point.bearing)
    }
  }
  // The rings still mark the course in the world. Keep the label out
  // of the flight path and off the climbing wall, even as we turn.
  if (f.training && !overview && !f.stopped) {
    const seated = f.pilot.mode === 'seated'
    const site = seated ? lesson?.site ?? sites[destination] :
      lesson?.onFoot && !f.rooms?.cut && !f.pilot.rappel ? lesson.site : undefined
    if (site) {
      const distance = Math.hypot(site.x - observed.x, site.y - observed.y)
      if (distance > (seated ? 7 : 1.5))
        find(site, (lesson?.gate ? lesson.gate + ' · ' : '') + site.name, Math.round(distance) + ' m')
    }
  }
  if (f.conversation && !overview && !danger) return
  if (f.pilot.mode !== 'seated' && !overview) {
    const player = f.pilot
    const action = controller ? actionButton.label : 'E'
    const station = millDesk(f)
    // A tracked rack already gives the action in the mission panel.
    const millHint = station && (!f.day || station === 'orders' || f.day.selected >= 0) ?
      action + '  ' + ({ orders: 'Mill orders', practice: 'Practise crane', resume: 'Resume crane',
        operate: 'Operate crane' })[station] : ''
    const motion = player.travel.mode
    const jump = controller ? jumpButton.label : 'Space'
    const drop = controller ? 'B' : 'Q'
    const near = motion === 'ground' && nearDoor(f)
    const line = region && !f.training ? undefined : nearLine(player, f.rooms)
    const kit = bagAction(f)
    const task = f.kit.transfer
    const label = {
      pack: 'Stow',
      take: 'Take',
      pick: 'Pick up',
      put: 'Set down',
      load: 'Load',
      unload: 'Unload',
    }
    const progress = {
      pack: 'Stowing',
      take: 'Taking',
      pick: 'Picking up',
      put: 'Setting down',
      load: 'Loading',
      unload: 'Unloading',
    }
    const talking = f.day?.shift?.firstWeek?.turn
    const reply = talking && exchange(f)?.reply
    const cargo = f.kit.freight ? ' ' + parcels[f.kit.freight].name : ' medical bag'
    const bagHint = task
      ? progress[task.action] + cargo
      : kit === 'put' && deliverySurface(f)
        ? action + '  Leave' + cargo + ' beside sink'
      : controller && kit === 'put' && talking?.scene === 'waybill' && reply
        ? '' // X answers Mel here. The kitchen bench always keeps its own action.
      : kit === 'unload' && cockpitStep(f)
        ? door + '  Board    ' + (controller ? action : 'X') + '  Unload' + cargo
      : kit
        ? action + '  ' + label[kit] + cargo
        : near && f.kit.place === 'aboard'
          ? door + '  Board    Move to rear door to unload'
          : ''
    const side = nearTruck(f)
    const entryHint = side > 0
      ? rightDoorsBusy(f) ? 'Use the driver’s door' : door + (slidesAcross(f, side) ? '  Drive SUV' : '  Ride shotgun')
      : side < 0 ? door + '  Drive SUV' : ''
    const truckHint =
      player.mode === 'driving'
        ? f.day?.shift?.winter ? '' : f.truck.shotgun
          ? 'Passenger seat    ' + door + '  Exit SUV'
          : door + '  Exit SUV'
        : player.mode === 'dismounting'
          ? 'Getting out'
          : player.mode === 'toTruck' || player.mode === 'mounting'
            ? 'Getting in'
            : entryHint
    // After drop-off the pilot is still beside the empty slider. Let X
    // answer the passenger there. Boarding and occupied doors stay usable.
    const passenger = passengerAction(f)
    const rider = reply && passenger?.side && !passenger.person ? undefined : passenger
    const latch = rider?.side && near && !controller && !rider.person ? 'X' : action
    const board = rider?.side && near && readyToTravel(f) && (controller || !rider.person)
      ? '    ' + door + '  Board' : ''
    const person = nearbyPerson(f)
    const speaker = greetingTarget(f, person)
    const greet = speaker && action + '  ' + (speaker.prompt ?? 'Greet ' + (neighbour(f, speaker.person) ?? speaker.person.profile.name))
    const rope = player.rappel
    const winch =
      player.mode === 'walking' && motion === 'rappel' && rope
        ? pilotLineHint(player, action, jump, drop)
        : !f.carry && atLine(f) && f.kit.place !== 'hands' && !task
          ? door + '  Clip into pilot line'
          : ''
    const rescue = f.day && rescueHint(f, controller)
    const mine = mineHint(f, action, jump, controller ? chartButton(true).short : 'C')
    const transfer = winch && mine && motion === 'ground' && !f.region && rappelEdge(player)
    const interaction = rescue || mine
    const repair = controller && talking?.scene === 'rent' && reply ? undefined :
      weddingPrompt(f) ?? neighborPrompt(f) ?? breadPrompt(f) ?? cabinPrompt(f)
    const message =
      danger ||
      (repair && action + '  ' + repair) ||
      (handToBo(f) && action + '  Give Bo the ' + f.day!.shift!.service!.part) ||
      (rider?.booking && action + '  ' + rider.label + ' · ' + passengerNames(rider.booking, true)) ||
      hoseHint(f, action) ||
      (inMill(f) && millClosed(f) && 'Cole Timber · Closed for the night') ||
      (f.day && hint) ||
      millHint ||
      (f.autoHover && f.engine.fuelAlertUntil > f.time && 'Low fuel · Return to the chopper') ||
      player.feedback ||
      (!f.region && motion === 'swim' && player.x >= plungePool && player.x < sink &&
        'Swim to the north bank · Follow the trail upstream') ||
      (!f.region && player.mode === 'walking' && motion === 'ground' &&
        Math.hypot(player.x - wreck.x, player.y - wreck.y) < 6 &&
        'Logbook · 1938 · “Both engines iced up. Walking out along the rails.”') ||
      (f.pepper?.ride?.call && 'Letting Pepper out') ||
      ((player.rappel || f.mine.hoist) && player.mode === 'approaching' && 'Clipping in') ||
      (atGenerator(f) && action + '  Attach tether') ||
      (transfer && (controller ? 'B / ○' : 'Q') + '  Rappel into chimney    ' + door + '  Return to chopper') ||
      (winch && rescue && motion === 'ground' ? controller ? rescue + '    ' + winch : rescue : winch) ||
      (motion === 'ladder' && (player.travel.ladderApproach
        ? 'Keep moving to ' + (player.travel.start.z >= player.travel.line!.top - .22 ? 'descend' : 'climb') + ' · Release to stop'
        : '↓  Descend    ↑  Climb')) ||
      interaction ||
      (canClipIn(f) && drop + '  Clip in to rappel') ||
      (motion === 'hang' && canLower(player) && '↓  Rappel') ||
      (player.mode === 'walking' &&
        motion === 'ground' &&
        (!f.region || f.training) &&
        atHolds(player.x, player.y, 2.5, f.training) &&
        jump + '  Jump to holds') ||
      (rider && (interruption(f) === 'use' ? 'Hold ' : '') + latch + '  ' + rider.label + (rider.person ? ' · ' + rider.person.profile.name : '') + board) ||
      bagHint ||
      ((controller || (!near && !truckHint)) && greet) ||
      (f.truck.cargoHandle && (f.truck.cargoOpen ? 'Closing cargo doors' : 'Opening cargo doors')) ||
      (atCargoDoors(f) && action + (f.truck.cargoOpen ? '  Close cargo doors' : '  Open cargo doors')) ||
      (!talking && ballHint(f, controller ? action : 'X', drop)) ||
      truckHint ||
      (near && greet && door + '  Board') ||
      (!talking && neighbour(f, person ?? null)) ||
      (!talking && !near && !greet && player.speed < .45 && canPetPepper(f) &&
        (controller ? action : 'X') + '  Pet Pepper') ||
      (motion === 'ground' && line?.ladder &&
        (player.z >= line.top - .22 ? 'Walk into the ladder to descend' : 'Walk into the ladder to climb')) ||
      (f.rooms?.cut && f.rooms.name) ||
      (player.mode === 'driving' ? '' : player.mode !== 'walking'
        ? player.mode === 'exiting'
          ? 'Stepping out'
          : 'Boarding'
        : near
          ? door + '  Board'
          : motion === 'ground' && line
            ? action + '  Grab rope'
            : '')
    c.save()
    c.textAlign = 'center'
    c.font = '600 13px system-ui,sans-serif'
    // Keep speed and gear fixed in place while moving. Show the exit prompt when parked.
    const moving = player.mode === 'driving' && f.truck.ready && f.truck.pace > 0.32
    if (moving) {
      const d = f.truck
      c.save()
      c.translate(w / 2, h - 39)
      c.fillStyle = '#0c201fee'
      c.beginPath()
      c.roundRect(-63, -21, 126, 42, 8)
      c.fill()
      c.fillStyle = d.gear < 0 ? '#ffbb51' : '#91f4ce'
      c.font = '700 15px system-ui,sans-serif'
      c.fillText(d.gear < 0 ? 'R' : 'D' + d.gear, -40, 5)
      c.fillStyle = '#ffffff33'
      c.fillRect(-21, -11, 1, 22)
      c.fillStyle = '#fff7df'
      c.font = '700 22px system-ui,sans-serif'
      const speed = Math.min(chassis.pickup.top, Math.hypot(d.speed, d.slide))
      c.fillText(String(Math.round(speed / oneMph)), 2, 7)
      c.fillStyle = '#b0c7bd'
      c.font = '600 11px system-ui,sans-serif'
      c.fillText('mph', 37, 6)
      c.restore()
    }
    if (!v.firstPerson && (player.mode === 'walking' || player.mode === 'driving')) {
      const hose = f.hose
      if (player.mode === 'walking' && motion === 'ground' && !hose.transfer && !task && f.kit.place !== 'hands' &&
          (hose.place === 'hands' || (hose.place === 'pump' && f.engine.fuel < tankLitres && inReach(f) &&
            (player.clock < 8 || f.engine.fuel <= reserveLitres) && fromPump(player.x, player.y, pumpAt(f)) < 19))) {
        const toPort = hose.place === 'hands' && !hose.returning && inReach(f)
        const goal = toPort ? filler(f) : pumpAt(f)
        const distance = Math.hypot(goal.x - player.x, goal.y - player.y)
        if (distance > 1.55) {
          const mark = project(goal.x, goal.y, pumpHeight(pumpAt(f)) + 2.35)
          const x = clamp(mark.x, 48, w - 48), y = clamp(mark.y, 65, h - 32)
          c.fillStyle = '#0c201fbd'
          c.beginPath()
          c.roundRect(x - 33, y - 9, 66, 18, 4)
          c.fill()
          c.fillStyle = '#fff1d3'
          c.font = '600 11px system-ui,sans-serif'
          c.fillText((toPort ? 'Filler' : 'Pump') + '  ' + Math.round(distance) + ' m', x, y + 4)
        }
      }
      // A pilot line is equipment, independent of the course target.
      const line = f.carry || inChimney(player) ? null : player.rappel
      if (line && !routes && !f.mine.inside && (!near || f.kit.place === 'hands') && !f.rooms?.cut && motion !== 'rappel') {
        const foot = project(player.x, player.y, player.z)
        const home = project(line.x, line.y, lineEnd(line))
        const dx = home.x - foot.x, dy = home.y - foot.y
        const scale = Math.min((w / 2 - 53) / Math.abs(dx),
          (dy > 0 ? h - (moving ? 84 : 60) - foot.y : foot.y - 68) / Math.abs(dy))
        if (scale > 0 && scale < 1) {
          const x = foot.x + dx * scale, y = foot.y + dy * scale
          c.translate(x, f.training ? Math.max(y, belowCoach(w, h, x)) : y)
          c.fillStyle = '#0c201fee'
          c.beginPath()
          c.roundRect(-40, -14, 80, 28, 6)
          c.fill()
          c.fillStyle = '#ffcb71'
          c.fillText(Math.round(Math.hypot(f.x - player.x, f.y - player.y)) + ' m', 8, 5, 54)
          c.translate(-26, 0)
          c.rotate(Math.atan2(dy, dx))
          c.beginPath()
          c.moveTo(8, 0)
          c.lineTo(-6, -6)
          c.lineTo(-3, 0)
          c.lineTo(-6, 6)
          c.fill()
        }
      }
    }
    c.restore()
    if (moving && message === truckHint) return
    if (!danger && !v.firstPerson && !player.feedback) {
      const lift = f.day && liftHint(f, controller)
      const call = pepperDoor(f) ? (controller ? 'D-pad ←' : 'Z') + '  Call Pepper out' :
        f.pepper?.lost && f.pepper.speed < .1 && !f.rooms?.cut && canCallPepper(f)
          ? (controller ? 'D-pad ←' : 'Z') + '  Call Pepper' : ''
      const help = lift || call ? '    ' + (lift || call) : ''
      if (help) return { text: message + help }
    }
    if (message) return { text: message, tone: danger ? 'danger' : undefined }
    return
  }
  const onGround = f.pilot.mode !== 'seated'
  const observer = onGround ? f.pilot : f
  const gap = v.clearance,
    p = project(f.x, f.y, f.z - gap),
    speed = Math.hypot(f.vx, f.vy)
  const amber = '#ffbb51',
    mint = '#91f4ce',
    white = '#fff7df'
  const climb = Math.abs(f.vz) < 0.05 ? 0 : f.vz
  const rate = (climb > 0 ? '+' : '') + climb.toFixed(1) + ' m/s'
  const onApproach = onFinal(f, lesson) ||
    (!f.grounded && gap < 12 && climb < 0 && speed < 10 && !f.autoHover)
  const tooFast = onApproach ? climb <= -softLandingLimits.descent : climb < -bounceRate
  const rateColor = climb < -hardLandingRate ? '#ff806a' : tooFast ? amber : mint
  c.lineJoin = 'round'
  c.lineCap = 'round'
  function stroke(color: string, width: number) {
    c.strokeStyle = '#10201dc9'
    c.lineWidth = width + 2.5
    c.stroke()
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  const cargo = f.cargo
  if (cargo?.line && !onGround) {
    const floor = f.ground(cargo.x, cargo.y)
    const mark = project(cargo.x, cargo.y, floor)
    c.save()
    c.translate(mark.x, mark.y)
    c.scale(1, v.sin)
    c.beginPath()
    c.arc(0, 0, 22, 0, Math.PI * 2)
    stroke(inDropZone(cargo) ? mint : amber, 2)
    c.restore()
  }
  const centre = project(f.x, f.y, f.z + 1.45)
  if (gap > 0.35 && gap < 26 && speed < 14) {
    c.save()
    // In Follow the tail can sit between the mast and the footprint.
    // Keep the drift cue clear of the projected tail even while banking.
    const [dx, dy, dz] = basis(f.yaw, f.pitch, f.roll)(f.aircraft.tail - 0.29, 0, -0.2)
    const tail = project(f.x + dx, f.y + dy, f.z + 1.45 + dz)
    const separation = p.y - Math.max(centre.y, tail.y)
    c.globalAlpha =
      (1 - clamp((gap - 12) / 14, 0, 1)) *
      (1 - clamp((speed - 5) / 9, 0, 1)) *
      clamp((separation - 28 * v.sin) / 20, 0, 1)
    c.translate(p.x, p.y)
    c.scale(1, v.sin)
    c.beginPath()
    c.arc(0, 0, 14, 0, Math.PI * 2)
    stroke(white, 1.6)
    c.fillStyle = mint
    c.beginPath()
    c.arc(0, 0, 2.5, 0, Math.PI * 2)
    stroke(mint, 1)
    c.fill()
    if (speed > 0.14) {
      c.save()
      const angle = Math.atan2(f.vy, f.vx) + v.rotation
      c.rotate(angle)
      const vertical = Math.sin(angle) * v.sin
      const room = vertical < 0 ? separation - 6 : h - p.y - 95
      const len = Math.min(62, 32 + speed * 7, room / Math.max(0.01, Math.abs(vertical)))
      c.globalAlpha *= clamp((len - 28) / 8, 0, 1)
      c.beginPath()
      c.moveTo(5, 0)
      c.lineTo(len, 0)
      c.lineTo(len - 8, -6)
      c.moveTo(len, 0)
      c.lineTo(len - 8, 6)
      stroke(mint, 2.6)
      c.restore()
    }
    c.save()
    c.rotate(f.yaw + v.rotation)
    c.beginPath()
    c.moveTo(28, 0)
    c.lineTo(13, -7)
    c.lineTo(13, 7)
    c.closePath()
    stroke('#29261d', 1)
    c.fillStyle = amber
    c.fill()
    c.restore()

    c.restore()
  }
  c.save()
  const size = instrumentScale(w, h)
  c.translate(w / 2, h - 14 * size)
  c.scale(size, size)
  function panel(x: number, y: number, w: number, h: number) {
    c.fillStyle = '#0c201fee'
    c.beginPath()
    c.roundRect(x, y, w, h, 6)
    c.fill()
    c.strokeStyle = '#ffffff38'
    c.lineWidth = 1
    c.stroke()
  }
  function text(s: string, x: number, y: number, px: number, color = white) {
    c.font = '600 ' + px + 'px system-ui, sans-serif'
    c.fillStyle = color
    c.textAlign = 'center'
    c.fillText(s, x, y)
  }
  if (onGround) {
    const distance = Math.round(Math.hypot(f.x - observer.x, f.y - observer.y))
    panel(-126, -54, 252, 50)
    text('HELICOPTER', 0, -35, 10, '#b0c7bd')
    text(distance + ' m', 0, -13, 16)
  } else {
    panel(-271, -76, 542, 76)
    const fuel = f.engine.fuel
    const low = fuel <= reserveLitres
    const fuelColor = fuel <= criticalLitres ? '#ff806a' : low ? amber : '#c0d9cf'
    const readings = [
      ['COLLECTIVE', Math.round(f.lever * 100) + '%', f.lever > 0.8 ? amber : white],
      ['ROTOR RPM', Math.round(f.rpm * 100) + '%', f.rpm < 0.98 ? amber : white],
      ['CLIMB', rate, rateColor],
      ['SPEED', speed.toFixed(1) + ' m/s', onApproach && speed >= softLandingLimits.speed ? amber : white],
      [
        'HEADING',
        String(Math.round((((f.yaw * 180) / Math.PI + 90) % 360) + 360) % 360).padStart(3, '0') + '°',
        white,
      ],
      [!fuel ? 'NO FUEL' : low ? 'LOW FUEL' : 'FUEL', (Math.ceil(fuel * 10) / 10).toFixed(1) + ' L', fuelColor],
    ]
    readings.forEach(([label, value, color], i) => {
      const x = (i - 2.5) * 90
      if (i) {
        c.fillStyle = '#ffffff24'
        c.fillRect(x - 45, -57, 1, 38)
      }
      text(label, x, -55, 10, i === 5 && low ? fuelColor : '#b0c7bd')
      text(value, x, -30, 18, color)
    })
    for (const [x, value, mark, color] of [
      [-225, f.lever, hoverLever(payload(f, passengers)) + slingTrim(f), amber],
      [-45, clamp(0.5 + climb / 14, 0, 1), 0.5, rateColor],
      [225, fuel / tankLitres, reserveLitres / tankLitres, fuelColor],
    ] as const) {
      c.fillStyle = '#526764'
      c.fillRect(x - 35, -17, 70, 4)
      c.fillStyle = color
      if (x === 225) {
        if (!low) c.fillStyle = '#80b7a4'
        c.fillRect(x - 35, -17, value * 70, 4)
      } else c.fillRect(x - 35 + value * 70 - 2, -21, 4, 12)
      if (x === -225 && pickup !== undefined) {
        c.fillStyle = mint
        c.fillRect(x - 37 + pickup * 70, -17, 4, 8)
      }
      c.fillStyle = white
      c.fillRect(x - 35 + 70 * mark, -18, 1, 6)
    }
  }
  c.restore()
  // The compass guides the next leg. The open chart shows the whole route.
  const job = f.day?.jobs[f.day.selected]
  const contact = follow && job?.rescue?.call === 'sar' && searchArea(sites[destination]?.name) ? searchContact(f, job) : undefined
  const target: Site | undefined = lesson?.site ?? leg?.via ?? leg?.site ?? (!overview && via ? via : bearing ?? contact ?? sites[destination])
  const sweep = sweeping(job) && target && !!searchArea(target.name)
  const landed = f.grounded && f.touchdown > 0
  const portrait = w < 540
  const bottom = h - 90 * size
  // In portrait a high hover puts the rotor close to the top of the
  // screen. Use the clear ground below it for the chart.
  const below = portrait && !onGround && h >= 570 && centre.y < h * .37
  const mapTop = Math.max((chartSpace?.top ?? 0) + 8, below ? centre.y + 54 : portrait ? 64 : h < 520 ? 48 : 70)
  // Keep a small landscape chart clear of the pilot as the window narrows.
  const chartWidth = portrait ? w - 24 : Math.min(540, w / 2 - 48, Math.max(270, w * .4))
  const chartLeft = portrait ? (w - chartWidth) / 2 : Math.round(w / 75)
  const tip = chartSpace?.tip
  const notice = danger || hint || pixelNotice
  const mapBottom = below ? Math.min(bottom - (routes ? 192 : 90), mapTop + chartWidth * .705) : portrait
    ? Math.min(h * 0.4, bottom - 65, project(observer.x, observer.y, observer.z + 1.45).y - 34)
    : tip && tip.width && tip.left < chartLeft + chartWidth + 3 ? Math.min(bottom, tip.top - 6) : bottom
  const compact = w < 985 || h < 510
  if (!f.grounded && !f.stopped && !onGround) {
    let top = portrait ? 92 : h < 530 ? 52 : 64
    if (overview && portrait && !below) top = Math.max(top, mapBottom + 8)
    else if (overview && compact && !below) top = h < 520 ? 101 : 138
    verticalInstrument(c, v, centre, top, climb, rate, rateColor, f.aircraft.rotor, onApproach, !!f.linePlatform)
  }
  if (f.day && !overview) {
    if (target && (!routes || !follow) && !f.stopped) find(target, target.name, Math.round(Math.hypot(target.x - f.x, target.y - f.y)) + ' m')
  } else if ((!routes || !follow) && (!f.training || overview) && target && !notice && !f.stopped && (!landed || overview || !compact)) {
    const dx = target.x - observer.x,
      dy = target.y - observer.y,
      dist = Math.hypot(dx, dy)
    if (dist > 8 || overview) {
      const angle = finderAngle(v.rotation, dx, dy)
      const short = h < 520 && !portrait
      // Keep the compact destination clear of the height tape throughout
      // the climb. The full chart needs the left side while held open.
      const x = portrait ? w / 2 : compact && !overview && !f.training ? 115 : w - 115
      const header = !overview && !f.training ? chartSpace?.top ?? 0 : 0
      const y = portrait ? bottom - 39 : !compact ? h - 54 : Math.max(short ? 71 : 98, header + (short ? 30 : 40))
      if (overview || (w > 540 && (!compact || y + 32 < bottom))) {
        panel(x - 98, y - (short ? 22 : 32), 196, short ? 44 : 64)
        text(target.name, x + 18, y - (short ? 3 : 6), 13)
        const cycle = controller ? chartButton(onGround && f.pilot.mode !== 'driving').short + ' + Y' : 'M'
        text(Math.round(dist) + (overview && !lesson ? ' m   ' + cycle : ' m'), x + 18, y + (short ? 13 : 15), 11, '#a9bdb5')
        c.save()
        c.translate(x - 73, y)
        c.rotate(angle)
        c.beginPath()
        c.moveTo(-5, -10)
        c.lineTo(5, 0)
        c.lineTo(-5, 10)
        stroke(goalColor, 4)
        c.restore()
      }
    }
  }
  if (overview) {
    drawHeldChart(c, f, {
      x: chartLeft, y: mapTop, w: chartWidth, h: Math.max(100, mapBottom - mapTop),
      sites, target: routes && follow ? undefined : target, region, via, gate: lesson?.gate, routes,
    })
  } else if (w >= 870 && h >= 490) {
    const cx = observer.x, cy = observer.y, radius = 65
    const zoom = radius / (116 + speed * 5 + Math.max(0, gap) * 0.72)
    const squish = v.sin
    c.save()
    c.translate(radius + 17, h - 85)
    c.beginPath()
    c.arc(0, 0, radius, 0, Math.PI * 2)
    c.strokeStyle = '#fceabd90'
    c.lineWidth = 2
    c.stroke()
    c.fillStyle = '#102321ee'
    c.fill()
    c.clip()
    c.save()
    c.scale(zoom, zoom * squish)
    c.rotate(v.rotation)
    c.translate(-cx, -cy)
    if (region) region.chart(c, zoom)
    else riversideChart(c, zoom)
    c.restore()
    const place = (x: number, y: number) => {
      const dx = (x - cx) * zoom,
        dy = (y - cy) * zoom
      return { x: v.c * dx - v.s * dy, y: (v.s * dx + v.c * dy) * squish }
    }
    const here = place(observer.x, observer.y)
    if (onGround) {
      const home = place(f.x, f.y)
      if (Math.hypot(home.x - here.x, home.y - here.y) > 12) {
        c.fillStyle = mint
        c.beginPath()
        c.arc(home.x, home.y, 7, 0, 2 * Math.PI)
        c.fill()
        text('H', home.x, home.y + 3, 10, '#102321')
      }
    }
    const north = place(0, -1)
    const northAngle = Math.atan2(north.y - place(0, 0).y, north.x - place(0, 0).x)
    text('N', Math.cos(northAngle) * (radius - 11), Math.sin(northAngle) * (radius - 11) + 4, 11, '#d0ded4')
    const there = target ? place(target.x, target.y) : undefined
    if (there && sweep) {
      c.beginPath()
      c.ellipse(there.x, there.y, searchRadius * zoom, searchRadius * zoom * squish, 0, 0, Math.PI * 2)
      c.fillStyle = '#ffb03135'
      c.fill()
      c.strokeStyle = '#ffc256'
      c.lineWidth = 1.5
      c.stroke()
    }
    // As the pilot enters the circle, keep its centre clear for the
    // moving beam. Its ground projection can be below the camera's view.
    if (sweep && f.pilot.mode === 'seated') {
      const pool = searchFootprint(f)
      if (pool) {
        const p = place(pool.x, pool.y)
        c.beginPath()
        c.ellipse(p.x, p.y, pool.radius * zoom, pool.radius * zoom * squish, 0, 0, Math.PI * 2)
        c.fillStyle = '#fff4adbe'
        c.fill()
        c.strokeStyle = '#fffce2'
        c.lineWidth = 1
        c.stroke()
      }
    }
    // The other job gets a letter at its actual stop, never a second
    // bearing on the rim. Shared stops use the active marker.
    const other = leg && routes?.find(r => !r.focused && r.site.name !== target?.name)
    for (const pad of sites) {
      if (pad === target || pad.name === other?.site.name || searchArea(pad.name)) continue
      const p = place(pad.x, pad.y)
      if (
        Math.hypot(p.x, p.y) > radius - 7 ||
        Math.hypot(p.x - here.x, p.y - here.y) < 11 ||
        (there && Math.hypot(p.x - there.x, p.y - there.y) < 14)
      )
        continue
      if (zoom < 0.28 || pad.surface === 'grass' || pad.surface === 'gravel') {
        c.beginPath()
        c.arc(p.x, p.y, 2.25, 0, Math.PI * 2)
        c.fillStyle = white
        c.fill()
      } else text('H', p.x, p.y + 4, 11)
    }
    if (other) {
      const p = place(other.site.x, other.site.y)
      if (Math.hypot(p.x, p.y) < radius - 9 && Math.hypot(p.x - here.x, p.y - here.y) > 16 &&
          (!there || Math.hypot(p.x - there.x, p.y - there.y) > 20))
        text(other.slot, p.x, p.y + 4, 12, other.color)
    }
    if (there) {
      const dx = there.x - here.x,
        dy = there.y - here.y
      const distance = Math.hypot(dx, dy)
      // Keep the bearing true but separate the selected badge from the aircraft.
      const length = clamp(distance, 22, radius - 12)
      const x = here.x + (dx * length) / (distance || 1),
        y = here.y + (dy * length) / (distance || 1)
      if (distance > 1 && (!sweep || distance > 22)) {
        c.beginPath()
        c.moveTo(here.x, here.y)
        c.lineTo(x, y)
        c.setLineDash([3, 4])
        c.lineWidth = 1.25
        c.strokeStyle = goalColor
        c.stroke()
        c.setLineDash([])
        c.beginPath()
        c.arc(x, y, 9, 0, 2 * Math.PI)
        c.fillStyle = slot ? goalColor : '#102321'
        c.fill()
        c.stroke()
        if (slot) text(slot, x, y + 4, 12, '#102321')
        else if (sweep) text('?', x, y + 4, 12, goalColor)
        else if (lesson?.gate) text(String(lesson.gate), x, y + 4, 11, goalColor)
        else if (contact || target === via || target === bearing || target?.surface === 'grass' || target?.surface === 'gravel' || lesson && !sites.includes(lesson.site)) {
          c.beginPath()
          c.arc(x, y, 3, 0, Math.PI * 2)
          c.fillStyle = goalColor
          c.fill()
        } else text('H', x, y + 4, 11, goalColor)
      }
    }
    if (f.training && zoom > 0.37) {
      const yard = place(tower.x, tower.y)
      const dx = yard.x - here.x, dy = yard.y - here.y
      if (Math.hypot(yard.x, yard.y) < radius - 12 && Math.hypot(dx, dy) > 6) {
        const x = yard.x, y = yard.y + (dy > 0 ? 8 : -8)
        c.fillStyle = '#102321'
        c.fillRect(x - 15, y - 7, 30, 14)
        text('GYM', x, y + 3.5, 10, mint)
      }
    }
    c.translate(here.x, here.y)
    c.scale(1, squish)
    c.rotate(v.rotation + observer.yaw)
    c.beginPath()
    c.moveTo(10, 0)
    c.lineTo(-6, 5)
    c.lineTo(-3, 0)
    c.lineTo(-6, -5)
    c.closePath()
    c.fillStyle = amber
    c.fill()
    c.restore()
  }
  if (cargo?.line && !onGround && !danger && !hint) {
    const height = Math.max(0, cargo.z - f.ground(cargo.x, cargo.y))
    const status = cargo.grounded ? 'On ground' : height.toFixed(1) + ' m clear'
    return { text: cargoName(cargo) + ' · ' + status + '    ' + (interruption(f) === 'release' ? 'Hold ' : '') + (controller ? 'A / ×' : 'Q') + '  Release tether' }
  }
  if (danger || hint) return {
    text: danger || hint,
    tone: danger || f.engine.cutoffTime
      ? 'danger'
      : f.engine.stage === 'flameout' || idleCollectiveRaised(f) ? 'warning' : undefined,
  }
  if (!landed || overview || onGround) return
  const pad = sites.find((p) => p === townGreen ? onGreen(f.x, f.y) : Math.hypot(p.x - f.x, p.y - f.y) < 5.5 && !searchArea(p.name))
  return {
    text: (pad?.name ?? 'Off field') + '  ·  ' + (f.softLanding ? 'Soft landing' : 'Landed') +
      '  ' + f.landingRate.toFixed(1) + ' m/s',
    // On a working day the reading is enough, unless the landing cost a repair.
    detail: f.day && !(f.day.repairs?.lastKind === 'Hard landing' && f.day.repairs.until > f.time) ? undefined : !f.softLanding && f.landingRate >= softLandingLimits.descent
      ? 'Soft landing · Descend below ' + softLandingLimits.descent + ' m/s'
      : !f.softLanding && f.landingSpeed >= softLandingLimits.speed
        ? 'Soft landing · Drift below ' + softLandingLimits.speed + ' m/s'
        : !f.softLanding && f.landingTilt >= softLandingLimits.tilt
          ? 'Soft landing · Level the skids before touchdown'
          : 'Drift ' + f.landingSpeed.toFixed(1) + ' m/s   Tilt ' + Math.round((f.landingTilt * 180) / Math.PI) + '°',
    softLanding: f.softLanding,
  }
}

// Keep bearings clear of the instructor in the upper left on both
// the walking and flight cameras.
function belowCoach(w: number, h: number, x: number) {
  return x < Math.min(420, w * 0.37 + 98) ? (h < 540 || w <= 850 ? 141 : 178) : 84
}
