import { clearing, needsSweep, nightSearch, twoWhistles, searchStart, searchAreas, searchRadius } from './backcountry.ts'
import dialogue from './gameDialogue.ts'
import type { Flight, Controls } from './flight.ts'
import { chimneyFoot, inChimney, rappelEdge } from './chimney.ts'
import { winchGoal, winchSite } from './rescueWinch.ts'
import { atLine, chimneyTarget, lineEnd, lineLength, rig } from './rappel.ts'
import { belowRidge, chimneyHover, hookSpot, mineClimb, upperPitch, chimney, onChimney, mineTurn, refuge, wayOut } from './mine.ts'
import { rememberMeeting } from './conversation.ts'
import { actionButton, hoverButton } from './buttons.ts'
import { canLift, carryable, carryHint, carryKey, handleCarry, lift, type LineUp } from './carry.ts'
import type { Booking } from './daybook.ts'
import { focusJob, notify } from './daybook.ts'
import type { RescueType } from './story/schema.ts'
import { story } from './story/book.ts'
import { atSlider, passengerCapacity, pickupVehicle, rearReach, riderFor, slider } from './boarding.ts'
import { entrance, insideTreatment, admit, treatmentCot } from './admission.ts'
import { riverside } from './district.ts'
import { summit } from './summit.ts'
import { landing } from './canyon.ts'
import { footbridge } from './footbridge.ts'
import { footing, support, trunkClearance } from './traversal.ts'
import { fishingPier, nearbyTrees } from './valley.ts'
import { cottages } from './lake.ts'
import { balance, stand, steer, stride } from './footwork.ts'
import { injuryLabel, paceLimit } from './injury.ts'
import { inBeam } from './searchlight.ts'
import { beginDescent, guideDescent } from './rescueRope.ts'
import { nearTruck } from './pickup.ts'
import { bagAction } from './supplies.ts'
import { leadCalf } from './wildlife.ts'

type Person = Flight['staff'][number]
type XY = { x: number; y: number }
type Mark = XY & { z: number }
export type Rescue = {
  call: RescueType
  id: string
  stage: 'search' | 'rig' | 'descent' | 'guide' | 'pickup' | 'escort' | 'ward' | 'treated'
  trail: Mark[]
  admission?: Mark & { carried?: true }
  effort?: number
  resting?: number
  found?: true
  lastCall?: number
  answer?: number
  bearing?: number
  answered?: true
  torch?: number
  inLight?: true
  rigging?: number
  side?: number
}

const distance = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)
export const lastSeen = { x: 54, y: -511, z: 0 }
const clearings = [
  [97, -544],
  [113, -529],
  [85, -563],
]
export const shelf = { x: summit.x + 1.81, y: summit.y - 0.87, z: summit.z + summit.pitches[0][2] }
export { northBank } from './summit.ts'
const waitDistance = (a: Person) => a.injury?.kind === 'head' ? 4 : 9
const pierX = (fishingPier.left + fishingPier.right) / 2
const cabin = cottages.find(lot => lot.id === 'cabin')!
const northEnd = { x: footbridge.x, y: footbridge.y - footbridge.half, z: footbridge.h, label: 'Bridge', route: true }
const southEnd = { ...northEnd, y: footbridge.y + footbridge.half }

export function rescueStart(call: Exclude<RescueType,'medevac'>, day: number, from = searchAreas[0].name, seed = 0) {
  if (call === 'sar') {
    const spot = searchStart(from, day, seed)
    return { ...spot, z: support(spot.x, spot.y) }
  }
  if (call === 'mine') return refuge
  if (call === 'cliff') return { ...shelf, yaw: Math.PI / 2 }
  // Stand off the centre of the approach so the pilot's helmet leaves
  // the sling and the head dressing visible at conversation distance.
  if (call === 'pier') return { x: pierX - .54, y: fishingPier.end + 1.9, z: fishingPier.height, yaw: 1.2 }
  if (call === 'cove') {
    const x = cabin.x + 1.52, y = cabin.y - 9
    return { x, y, z: support(x, y), yaw: -2.52 }
  }
  const [x, y] = clearings[Math.floor((day - 1) / story.days.length) % clearings.length]
  return { x, y, z: support(x, y), yaw: 2.4 }
}

function rescueJob(f: Flight) {
  return f.day?.jobs.find((j) => j.rescue && !j.paid)
}

export function rescueAction(f: Flight) {
  const p = f.pilot
  if (
    !f.day ||
    f.carry ||
    f.riders.length >= passengerCapacity ||
    p.mode !== 'walking' ||
    p.travel.mode !== 'ground' ||
    p.ballast ||
    (p.rappel && !winchSite(f)) ||
    f.kit.place === 'hands' ||
    f.kit.transfer ||
    f.hose.place !== 'pump' ||
    f.hose.transfer
  )
    return
  if (f.mine.inside && chimneyFoot(p) && !winchSite(f)) return
  const r = rescueJob(f)?.rescue
  if (!r || needsSweep(r)) return
  const a = f.staff.find((person) => person.profile.id === r.id)
  if (!a) return
  if ((r.resting !== undefined || p.rappel) && canLift(f, r, a))
    return 'Carry ' + a.profile.name.split(' ')[0]
  if (r.stage === 'ward') return insideTreatment(f, a) ? 'Hand over to Sal' : undefined
  if (r.stage !== 'search' || r.resting !== undefined || f.rooms?.cut) return
  if (!p.rappel && distance(p, a) < (r.call === 'cliff' ? 1.92 : 1.63) && Math.abs(p.z - a.z) < 0.36)
    return r.call === 'cliff' ? 'Rig ropes with ' + a.profile.name.split(' ')[0] : 'Lead ' + a.profile.name.split(' ')[0] + ' back'
  if (
    (r.call === 'woods' ? distance(p, lastSeen) < 138 && distance(p, f) > 4 :
      twoWhistles(r) && distance(p, a) <= 83 && !rearReach(f, false)) &&
    !atLine(f) &&
    !nearTruck(f) &&
    !bagAction(f) &&
    (r.lastCall === undefined || f.time - r.lastCall > 3.2)
  )
    return 'Whistle'
}

export function rescueHint(f: Flight, controller: boolean) {
  const r = rescueJob(f)?.rescue
  if (!r) return
  const use = controller ? actionButton.label : 'E'
  if (f.carry) return carryHint(f, r, use, carryKey(controller))
  if (r.stage === 'rig') return 'Clipping into the ropes'
  if (r.stage === 'descent') {
    const climber = f.staff.find(a => a.profile.id === r.id)
    if (f.pilot.travel.mode === 'ground' && climber)
      return 'On the ground · Waiting for ' + climber.profile.name.split(' ')[0] + ' to unclip'
    const height = Math.max(f.pilot.z, climber?.z ?? 0) - summit.z
    return '↓  Lower together    ↑  Climb    Release to hold · ' + Math.max(1, Math.ceil(height)) + ' m to go'
  }
  const action = rescueAction(f)
  if (action) return use + '  ' + action
}

export function liftHint(f: Flight, controller: boolean) {
  const r = rescueJob(f)?.rescue
  if (!r || f.carry || f.pilot.rappel || r.resting !== undefined) return
  const a = f.staff.find(person => person.profile.id === r.id)
  if (a && canLift(f, r, a)) return carryKey(controller) + '  Carry ' + a.profile.name.split(' ')[0]
}

// Committing to the wider clearing hands the landing ring over to that
// side. Keep North bank as the default when approaching from the valley.
export function southApproach(f: Flight, r?: Rescue) {
  return r?.call === 'cliff' && r.stage === 'search' && f.pilot.mode === 'seated' &&
    !f.parking.washedOut && distance(f, landing) < 48 ? landing.name : undefined
}

// Pilots can also leave the helicopter in the larger Box Canyon clearing.
// Point to the near portal first so the walk back never aims into the rapids.
function crossing(f: Flight, r: Rescue) {
  const p = f.pilot
  if (r.call !== 'cliff' || f.parking.washedOut || p.mode !== 'walking' || distance(p, footbridge) > 130) return
  if (r.stage === 'search' && p.y > northEnd.y + 2) return p.y > southEnd.y + 2 ? southEnd : northEnd
  if (r.stage === 'guide' && distance(f, landing) < 24 && p.y < southEnd.y - 2)
    return p.y < northEnd.y - 2 ? northEnd : southEnd
}

// Boarding range only answers whether a door is available right now.
// Out in the woods, guide the walk back to the nearer parked vehicle.
function returnByRoad(f: Flight, r: Rescue, person: Person) {
  if (f.carry || r.call === 'sar') return false
  const ride = pickupVehicle(f, person)
  if (ride) return ride === 'truck'
  return r.call === 'woods' && r.stage === 'guide' && !f.pilot.rappel &&
    (!f.rider || f.rider.truck) && distance(person, f.truck) < distance(person, f)
}

export function rescueGoal(f: Flight, r: Rescue, person: Person) {
  const p = f.pilot
  const guest = (label = person.profile.name.split(' ')[0]) =>
    ({ x: person.x, y: person.y, z: person.z, subject: person, label })
  if (f.carry?.winch) return { x: p.x, y: p.y, z: p.z, label: '' }
  if (f.carry && !f.rooms?.cut) {
    const winch = winchGoal(f)
    if (winch) return winch
  }
  if (r.call === 'mine' && (f.mine.inside || belowRidge(person)) && !r.admission) {
    if (!f.mine.inside) {
      if (inChimney(p)) return { x: p.x, y: p.y, z: p.z, label: '' }
      if (p.mode !== 'walking') return { ...chimneyHover, label: 'Chimney' }
      if (r.stage === 'guide' && !p.rappel && !f.autoHover)
        return { x: f.x, y: f.y, z: f.z, vehicle: true, label: 'Heli' }
      if (p.z >= chimney.z - .5) return { ...chimney, label: 'Chimney' }
      if (p.z >= upperPitch.z - 1.2 && p.y >= mineClimb.y) return { ...upperPitch, label: 'Climb' }
      return { ...mineClimb, label: 'Climb' }
    }
    if (!belowRidge(person) || f.carry || (distance(person, hookSpot) < 2 && !winchSite(f))) return wayOut(f)
    return mineTurn(f, person) ?? guest()
  }
  if (r.resting !== undefined && !f.carry) return guest()
  if (r.stage === 'search') {
    if (r.call === 'sar') {
      if (!r.found) return { x: f.x, y: f.y, z: f.z, vehicle: true, label: 'Heli' }
      if (twoWhistles(r) && !r.answered && distance(p, person) > 2) return { ...clearing(f, person), label: 'Clearing' }
      return guest()
    }
    if (r.call === 'medevac') return guest()
    if (r.call === 'pier' || r.call === 'cove') {
      const label = distance(p, person) < 8 ? person.profile.name.split(' ')[0] : r.call === 'pier' ? 'Pier' : 'Cabin'
      return guest(label)
    }
    if (r.call === 'woods') {
      if (distance(p, person) < 7) return guest()
      if (r.bearing !== undefined && r.answer && f.time - r.answer < 3.18)
        return {
          x: p.x + 30 * Math.cos(r.bearing),
          y: p.y + 30 * Math.sin(r.bearing),
          z: p.z,
          label: 'Whistle',
          bearing: true,
        }
      if (distance(p, lastSeen) > 2.5 && (!r.lastCall || (r.bearing === undefined && r.answer !== undefined)))
        return { ...lastSeen, subject: lastSeen, label: 'Pack' }
      return { x: p.x, y: p.y, z: p.z, label: '' }
    }
    return crossing(f, r) ?? guest('Ledge')
  }
  if (r.stage === 'rig' || r.stage === 'descent') return guest()
  if (!f.carry && (r.stage === 'guide' || r.stage === 'escort') && distance(p, person) > waitDistance(person))
    return guest('Wait')
  if (r.stage === 'ward' || r.stage === 'escort') {
    if (f.rooms?.name && f.rooms.cut?.lot === riverside.surgery.lot) return { ...treatmentCot, label: 'Treatment' }
    return { ...entrance, door: riverside.surgery.lot, label: 'Hospital' }
  }
  if (r.call === 'pier' && p.y < fishingPier.shore)
    return { x: pierX, y: fishingPier.shore + 1, z: 0, label: 'Shore' }
  if (returnByRoad(f, r, person)) return { x: f.truck.x, y: f.truck.y, z: f.truck.z, vehicle: true, label: 'SUV' }
  return crossing(f, r) ?? { x: f.x, y: f.y, z: f.z, vehicle: true, label: 'Heli' }
}

// Use the same landing check as the cockpit, even for an improvised
// pickup far from the job's original marker.
function hoistTask(f: Flight, r: Rescue, a: Person, name: string, pad: boolean) {
  const p = f.pilot
  if (!carryable(r, a) || !f.aircraft.rearSeats || f.grounded || f.rooms?.cut || f.cargo?.line || f.linePlatform) return
  if (p.rappel) {
    if (p.mode === 'approaching' || p.mode === 'entering' || p.rappel.fastening !== undefined)
      return 'Returning to the chopper'
    if (lineEnd(p.rappel) > p.rappel.floor) return 'Hoist back up · Hover lower to reach the ground'
    if (!winchSite(f)) return 'Make room in the rear cabin for ' + name
    if (p.travel.mode === 'rappel') return 'Rappel down · Bring ' + name + ' back to this line'
    if (r.call === 'woods' && r.stage === 'search' && distance(p, a) > 7) return
    return canLift(f, r, a) ? 'Carry ' + name + ' to the line for a hoist' : 'Reach ' + name + ' on foot for the hoist'
  }
  if (p.mode !== 'seated' || distance(f, a) > 24 || f.z <= a.z || (r.call === 'woods' && r.stage === 'search')) return
  if (f.riders.length >= passengerCapacity) return 'Make room in the rear cabin for ' + name
  if (!f.autoHover) return 'Land or use auto-hover for a hoist · ' + (pad ? hoverButton.label : 'H')
  if (!f.hoverAnchor) return 'Holding position for the hoist'
  const line = rig(f)
  if (!line) return 'Move a skid over clear ground beside ' + name
  if (lineEnd(line) > line.floor) return 'Hover lower · The line is ' + Math.ceil(lineEnd(line) - line.floor) + ' m short'
  if (!winchSite(f, line)) return
  return (pad ? 'Y / △' : 'E') + '  Rappel from the ' + (line.side > 0 ? 'right' : 'left') + ' skid · Hoist ' + name
}

export function rescueTask(f: Flight, r: Rescue, a: Person, clue?: string, pickup?: { from: string; side: number }, pad = false) {
  const p = f.pilot
  const first = a.profile.name.split(' ')[0]
  if (r.call === 'mine' && belowRidge(a)) {
    if (!f.mine.inside) {
      const target = chimneyTarget(f)
      if (p.rappel?.fastening !== undefined) return first + ' is still in the mine'
      if (p.travel.mode === 'rappel' && p.mode === 'walking') {
        if (target?.site === 'gallery' && target.gap) return 'Hoist back up · Hover lower to reach the gallery'
        if (p.travel.hauling > .5) return first + ' is still in the mine'
        if (target?.site === 'gallery') return 'Rappel straight into the upper workings'
      }
      if (p.mode !== 'walking') {
        if (target?.site === 'gallery') return target.gap
          ? 'Hover lower · The line must reach the gallery' : 'Rappel straight into the upper workings'
        if (target && f.z - chimney.floor > lineLength) return 'Hover lower for the rescue line to reach the gallery'
        if (target) return target.gap ? 'Hover lower to reach the rock' :
          target.site === 'rim' ? 'Rappel onto the rim · Keep auto-hover on' : 'Rappel to the rock and walk to the rim'
        if (distance(f, chimneyHover) < 6.5 && !f.grounded) return 'Engage auto-hover above the chimney'
        return 'Hover above the chimney in Box Canyon · Leave the chopper there for the hoist'
      }
      if (p.travel.mode === 'air' && inChimney(p)) return 'Chimney · Free fall'
      if (onChimney(p)) return p.travel.mode === 'climb' ? 'Climb to the rim or descend to the upper workings' :
        'Rappel down the chimney to the upper workings'
      if (r.stage === 'guide' && !p.rappel && !f.autoHover) return 'Bring the chopper back to the chimney for ' + first
      if (rappelEdge(p)) return 'Take the chimney rope to the upper workings'
      if (p.z >= chimney.z - .5) return 'Stop at the rim to rappel down the chimney'
      if (p.z >= upperPitch.z - 1.2 && p.y >= mineClimb.y) return 'Climb the second wall to the chimney'
      return 'Follow the cairns · Climb the wall above the east shelf'
    }
    if (!winchSite(f) && distance(a, hookSpot) < 2) return 'Climb out and bring the chopper over the chimney'
    if (p.y < 17 && p.x >= 1382) return 'Take the ladder down to the falls'
    if (p.x > 1404) return 'Follow the water back to the falls'
    if (distance(p, a) < 3) return 'Carry ' + first + ' back to the chimney'
    if (p.x >= 1360 && p.x < 1382 && (p.y < 14 || p.x >= 1373 && p.y < 18))
      return 'Old siding · The hollow is back by the chimney'
    if (p.x < 1369) return 'Follow the water downhill to the old mine'
    if (r.found) return 'Go back for ' + first
    return 'Cross the shallows · Find ' + first + ' by the falls'
  }
  if (r.call === 'sar' && r.stage === 'search' && !r.found) {
    const area = pickup?.from ?? 'Search area'
    if (p.mode !== 'seated') return 'Fly over the ' + area + ' to find ' + first
    if (nightSearch(f.day)) {
      if (r.torch !== undefined) return 'Watch for two flashes from ' + first
      if (!f.searchlight) return (pad ? 'D-pad ↓' : 'L') + '  Searchlight · Sweep the ' + area
      if (f.z > 105) return 'Descend below 105 m for a stronger beam'
      return area + ' · Sweep the circle at 60 m for two flashes'
    }
    if (f.z - a.z > 75) return 'Descend below 75 m to spot ' + first
    return area + ' · Search within ' + searchRadius + ' m · ' + (clue || 'Look for an orange cross')
  }
  // Let the two torch flashes finish before replacing the search prompt.
  const searchingAtNight = f.day?.shift?.alarm && r.stage === 'search' && p.mode === 'seated' &&
    (r.call === 'pier' || r.call === 'cove') && (r.torch === undefined || f.time - r.torch < 6)
  const hoist = !searchingAtNight && hoistTask(f, r, a, first, pad)
  if (hoist) return hoist
  if (r.resting !== undefined) return distance(p, a) > 1.75
    ? first + ' can’t walk · Go back to help' : 'Carry ' + first + (r.stage === 'escort' ? ' to Treatment' : ' to the rear cabin door')
  if (r.stage === 'guide' && (r.effort ?? 0) > 30) return 'Pause with ' + first + ' for a rest or carry them'
  if (r.stage === 'search') {
    const detail = clue ? clue + ' · ' : ''
    const condition = a.injury ? ' · ' + injuryLabel(a.injury) : ''
    if (f.day?.shift?.alarm && p.mode === 'seated' && !f.grounded &&
        (r.call === 'pier' || r.call === 'cove') && distance(f, a) < 150) {
      const pier = r.call === 'pier'
      if (r.torch !== undefined && f.time - r.torch >= 1.05 && f.time - r.torch < 6)
        return 'Kit · ' + (pier ? dialogue.incidental.kitPier : dialogue.incidental.kitCove).replace('{patient}', first)
      if (r.torch === undefined || f.time - r.torch < 1.05)
        return first + ' · ' + (pier ? dialogue.incidental.patientPier : dialogue.incidental.patientCove)
    }
    if (r.call === 'sar') {
      if (twoWhistles(r) && !r.answered) {
        if (p.mode !== 'walking') return 'Land in the clearing or hoist Lou out'
        if (distance(p, a) > 83) return 'Return to the clearing in the ' + (pickup?.from ?? 'woods')
        if (distance(p, a) > 2) return 'Whistle once · Listen for two notes from Lou'
      }
      if (p.mode === 'walking') return 'Lead or carry ' + first + ' back to the helicopter' + condition
      return first + ' located · Land nearby or use the hoist'
    }
    if (r.call === 'medevac') {
      if (pickup && (p.mode !== 'walking' || distance(p, a) > 30))
        return pickup.from + ' · ' + first + ' on the ' + (pickup.side > 0 ? 'east' : 'west') + ' side' + condition
      return detail + 'Help ' + first + ' to the vehicle' + condition
    }
    if (r.call === 'pier') {
      if (p.mode !== 'walking' || distance(p, a) > 100) return 'Canyon camp · ' + first + ' is on the pier' + condition
      if (distance(p, a) > 18) return 'Take the trail north past the tents to the fishing pier'
      if (distance(p, a) < 3 && a.injury) return injuryLabel(a.injury) + ' · Lead ' + first + ' ashore'
      return detail + 'Look for ' + first + (a.injury?.kind === 'head' ? ' resting' : ' waving') + ' at the end of the pier'
    }
    if (r.call === 'cove') {
      if (p.mode !== 'walking' || distance(p, a) > 55) return 'Land at South cove · ' + first + condition
      if (distance(p, a) < 3 && a.injury) return injuryLabel(a.injury) + ' · Walk slowly with ' + first
      return detail + 'Follow the path to ' + first + ' by the cabin'
    }
    if (r.call === 'woods') {
      if (distance(p, lastSeen) > 115 || p.mode !== 'walking')
        return 'Search northeast of the logging camp for ' + first
      if (distance(p, a) < 7) return detail + 'Go over to ' + first
      if (r.lastCall) return 'Listen for ' + first + '’s whistle · Call again as you move'
      return 'Look for ' + first + '’s pack at the tree line and whistle for a reply'
    }
    if (crossing(f, r)) return 'Follow the path over the suspension bridge to the north face'
    if (southApproach(f, r))
      return f.grounded ? 'Walk over the suspension bridge or fly across to the north face' :
        'Box Canyon · Room to land here. You’ll cross the bridge twice.'
    if (p.mode === 'seated' && r.id === 'tom' && distance(f, shelf) < 310 && !f.parking.washedOut)
      return 'North bank for a short carry · Box Canyon for a wide landing'
    if (p.mode === 'seated' && r.id === 'robin' && clue && f.day?.morning.season?.keepsakes?.glasses)
      return clue + ' · Land on North bank below the rock face'
    if (p.mode !== 'walking' || distance(p, shelf) > 45)
      return 'Land below the north face, across the river from Box Canyon'
    if (p.z < shelf.z - 0.25) return (detail || 'Follow the path · ') + 'Climb the center crack to ' + first + ', 12 m up'
    return 'Go over to ' + first + ' and rig both ropes'
  }
  if ((r.stage === 'guide' || r.stage === 'escort') && distance(p, a) > waitDistance(a))
    return 'Wait for ' + first + ' to catch up'
  if (r.stage === 'escort') return distance(p, entrance) < 2.7
    ? 'Wait for ' + first + ' at the entrance' : 'Walk ' + first + ' to the hospital entrance'
  if (r.stage === 'ward') {
    if (insideTreatment(f, a)) return 'Check ' + first + ' in with Sal'
    if (f.rooms?.name === 'Treatment') return 'Wait here for ' + first + ' to reach Treatment'
    return 'Meet Sal in Treatment · Last door on the left'
  }
  if (r.stage === 'rig') return 'Clip into both ropes with ' + first
  if (r.stage === 'descent') return p.travel.mode === 'ground'
    ? 'Wait for ' + first + ' to land' : 'Lower ' + first + ' to the foot of the wall'
  if (r.stage === 'guide') {
    if (r.call === 'pier' && p.y < fishingPier.shore) return 'Lead ' + first + ' back along the pier to shore'
    if (crossing(f, r)) return 'Walk ' + first + ' over the bridge and follow the path to the clearing'
    const truck = returnByRoad(f, r, a)
    const vehicle = truck ? f.truck : f
    if (distance(vehicle, a) > 8 || Math.abs(vehicle.z - a.z) > 0.28)
      return (a.injury?.kind === 'head' ? 'Walk slowly with ' : 'Lead ') + first + ' back to the ' + (truck ? 'SUV' : 'helicopter')
    const side = !truck && p.mode === 'walking' && rearReach(f, true)
    if (side && atSlider(f, side)) return slider(f, side).open
      ? 'Leave the step clear for ' + first
      : 'Open the rear door for ' + first
  }
}

// A whistle gets a delayed reply. Give the same bearing and relative
// strength in text for players with the sound off, never a GPS fix.
function callBack(f: Flight, r: Rescue, a: Person) {
  if (r.lastCall === undefined || r.answer !== undefined || f.time - r.lastCall < 0.94) return
  r.answer = f.time
  const p = f.pilot
  const d = distance(p, a)
  if (d > 83) {
    notify(f.day!, f.time, twoWhistles(r) ? 'No reply · Try nearer the clearing' : 'No reply · Try nearer the trees northeast of camp')
    return
  }
  const directions = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast']
  const step = Math.round((Math.atan2(a.y - p.y, a.x - p.x) * 4) / Math.PI)
  const bearing = directions[(step + 8) % 8]
  r.bearing = (step * Math.PI) / 4
  r.answered = true
  const reply = d > 42 ? 'A faint whistle' : d > 17 || twoWhistles(r) ? 'Two whistles' : 'Close by'
  notify(f.day!, f.time, reply + ' · ' + bearing)
}

export function helpHiker(f: Flight, input: Controls, dt: number, use: boolean, lineUp: LineUp) {
  const job = rescueJob(f)
  const r = job?.rescue
  if (!r || !job) return false
  if (input.inspecting && f.pilot.travel.mode === 'ground' && !f.carry?.move &&
      r.stage !== 'rig' && r.stage !== 'descent') return false
  if (f.carry || riderFor(f, r.id)?.assisted) return handleCarry(f, job, input, use, dt, lineUp)
  const a = f.staff.find((person) => person.profile.id === r.id)
  if (!a) return false
  if (r.stage === 'rig' || r.stage === 'descent') return guideDescent(f, r, a, input, dt)
  // Standing at the seam without a helicopter, the action button
  // climbs out. The dedicated carry input can always pick the guest up.
  if (use && !input.carry && f.mine.inside && chimneyFoot(f.pilot) && !winchSite(f)) return false
  if ((input.carry || (use && (r.resting !== undefined || f.pilot.rappel))) && canLift(f, r, a)) {
    if (r.stage === 'search') rememberMeeting(f, a.profile.id)
    lift(f, job, a)
    return true
  }
  if (!use && !input.whistle) return false
  const action = rescueAction(f)
  if (!action || (!use && action !== 'Whistle')) return false
  focusJob(f.day!, f.day!.jobs.indexOf(job))
  if (r.stage === 'ward') {
    r.stage = 'treated'
    return true
  }
  if (action === 'Whistle') {
    r.lastCall = f.time
    r.answer = r.bearing = undefined
    notify(f.day!, f.time, 'Listening…')
    return true
  }
  rememberMeeting(f, a.profile.id)
  a.trip = undefined
  a.tread = undefined
  a.floor = (x, y) => support(x, y, f.parking)
  stand(a)
  if (r.call === 'cliff') beginDescent(f, r, a)
  else {
    r.stage = 'guide'
    if (r.id === 'willa' && f.day?.shift) return true
    const pace = a.injury?.kind === 'head' ? 'Walk slowly and stay close' : 'Walk back together'
    notify(f.day!, f.time, a.profile.name.split(' ')[0] + (r.call === 'medevac' ? ' is ready · ' : ' found · ') + pace)
  }
  return true
}

// Rejoin after a short jump or a wide step out of the cabin only when
// every footfall between the two people has solid, unobstructed ground.
function canFollow(f: Flight, a: Person, end: Mark, p: Mark) {
  const gap = distance(end, p)
  if (gap > 8 || Math.abs(end.z - p.z) > 1.6) return false
  const steps = Math.ceil(gap / 0.15)
  let z = end.z
  for (let i = 1; i <= steps; i++) {
    const level = footing(f, end.x + ((p.x - end.x) * i) / steps, end.y + ((p.y - end.y) * i) / steps, z, a)
    if (level === undefined) return false
    z = level
  }
  return Math.abs(z - p.z) < 0.27
}

function rememberSteps(f: Flight, r: Rescue, a: Person) {
  const p = f.pilot
  const path = r.trail
  const end = path.at(-1) ?? a
  if (p.mode !== 'walking' || p.travel.mode !== 'ground' || distance(end, p) <= 0.36) return
  if (
    path.length < 480 &&
    ((distance(end, p) < 0.55 && Math.abs(p.z - end.z) < 0.24) || canFollow(f, a, end, p))
  )
    path.push({ x: p.x, y: p.y, z: p.z })
  else if (distance(a, p) < 3 && canFollow(f, a, a, p)) path.splice(0, path.length, { x: p.x, y: p.y, z: p.z })
}

// Two clear footprints on a bend can still be joined by a chord through
// a trunk. Spend this stride along its tangent, on the side the pilot
// took. Don't choose a side for a head-on collision.
function trunkTangent(a: Person, x: number, y: number) {
  for (const tree of nearbyTrees(x, y)) {
    if ((x - tree.x) ** 2 + (y - tree.y) ** 2 >= trunkClearance ** 2) continue
    const u = a.x - tree.x,
      v = a.y - tree.y
    const turn = u * (y - a.y) - v * (x - a.x)
    if (Math.abs(turn) < 0.5 * trunkClearance * Math.hypot(x - a.x, y - a.y)) return
    return Math.atan2(v, u) + (Math.sign(turn) * Math.PI) / 2
  }
}

// When the pilot stops at the helicopter, leave the view over their
// shoulder clear. Only step off the trail if there is level ground on
// the open side of the aircraft and a safe way back to the pilot.
function besidePilot(f: Flight, a: Person, gap: number) {
  const p = f.pilot
  if (!f.grounded || p.mode !== 'walking' || p.travel.mode !== 'ground' || p.idle < .35 ||
      p.turn || gap > 1.48 || gap < .86 || distance(f, p) > 6 || Math.abs(f.z - p.z) > .24) return
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  const along = (a.x - p.x) * c + (a.y - p.y) * s
  const across = (a.y - p.y) * c - (a.x - p.x) * s
  if (along > -.55 || Math.abs(across) > .85) return
  const side = Math.sign((p.y - f.y) * c - (p.x - f.x) * s) || 1
  if (across * side < -.38) return
  const mark = { x: p.x - .7 * c - side * .94 * s, y: p.y - .7 * s + side * .94 * c, z: p.z }
  if (canFollow(f, a, a, mark) && canFollow(f, a, mark, p)) return mark
}

// Remember the actual walk around trunks, over the suspension bridge
// and between vehicles. A guest cannot follow a leap over a ravine.
function paceBehind(f: Flight, r: Rescue, a: Person, dt: number) {
  const p = f.pilot
  const path = r.trail
  rememberSteps(f, r, a)
  while (path.length && distance(a, path[0]) < 0.08) path.shift()
  const gap = distance(a, p)
  const rest = a.injury && r.stage === 'guide' ? besidePilot(f, a, gap) : undefined
  if (rest && path.length > 1) path.splice(0, path.length, { x: p.x, y: p.y, z: p.z })
  const target = rest ?? path[0]
  const previous = a.speed,
    yaw = a.yaw
  const remaining = rest ? distance(a, rest) : gap - 1.21
  let heading = target && remaining > .01 ? Math.atan2(target.y - a.y, target.x - a.x) : undefined
  const facing = heading === undefined ? 0 : Math.max(0, Math.cos(heading - yaw))
  let speed = target
    ? Math.min(paceLimit(a.injury), rest ? .9 : 4.89, Math.max(0, remaining * 2.09), distance(a, target) / dt) *
      facing
    : 0
  speed = Math.min(previous + dt * 4.4, Math.max(previous - dt * 7.1, speed))
  let dx = Math.cos(heading ?? yaw),
    dy = Math.sin(heading ?? yaw)
  let x = a.x + dx * dt * speed,
    y = a.y + dy * dt * speed
  let z = speed > 0 ? footing(f, x, y, a.z, a) : undefined
  if (z === undefined && speed > 0 && heading !== undefined) {
    const tangent = trunkTangent(a, x, y)
    if (tangent !== undefined) {
      heading = tangent
      dx = Math.cos(tangent)
      dy = Math.sin(tangent)
      x = a.x + dx * dt * speed
      y = a.y + dy * dt * speed
      z = footing(f, x, y, a.z, a)
    }
  }
  if (z === undefined || Math.abs(z - a.z) > 0.32 || gap < 0.84) speed = 0
  else Object.assign(a, { x, y, z })
  a.vx = speed * dx
  a.vy = speed * dy
  a.speed = speed
  const aim = steer(a, heading, dt)
  if (heading !== undefined && speed <= 0.03)
    a.yaw += Math.max(
      -dt * 4,
      Math.min(dt * 4, Math.atan2(Math.sin(heading - a.yaw), Math.cos(heading - a.yaw))),
    )
  balance(a, previous, yaw, aim, dt)
  stride(a, dt)
}

export function updateRescue(f: Flight, job: Booking, person: Person, dt: number) {
  const r = job.rescue!
  if (r.call === 'sar' && r.stage === 'search' && !r.found) {
    const night = nightSearch(f.day)
    if (night && r.torch === undefined && inBeam(f, person)) r.torch = f.time
    // A pass counts once both flashes finish. Other searches still
    // allow the pilot to recognise the patient from the ground.
    const sighted = night ? r.torch !== undefined && f.time - r.torch >= 1.33 :
      f.pilot.mode === 'seated' && !f.grounded && f.z > person.z && f.z - person.z <= 75 && distance(f, person) < 26
    if (sighted || (!needsSweep(r) && f.pilot.mode === 'walking' && distance(f.pilot, person) < 6 && Math.abs(f.pilot.z - person.z) < 2)) {
      r.found = true
      notify(f.day!, f.time, twoWhistles(r) ? 'Two flashes · Land in the clearing or use the hoist' :
        person.profile.name.split(' ')[0] + ' located · Land nearby or use the hoist')
    }
  }
  if (r.call === 'mine' && r.stage === 'search' && !r.found && f.mine.inside &&
      Math.abs(f.pilot.z - person.z) < 1 && distance(f.pilot, person) < 4) {
    r.found = true
    const name = person.profile.name.split(' ')[0]
    notify(f.day!, f.time, name + ' · ' + (winchSite(f) ?
      dialogue.incidental.patientRide : dialogue.incidental.patientChimney))
  }
  const ride = riderFor(f, r.id)
  if (r.call === 'woods' && r.id === 'willa' && (r.stage === 'search' || r.stage === 'guide'))
    leadCalf(f, person, r.stage === 'guide' && !ride, dt)
  if (ride) {
    if (ride.mode === 'riding' || ride.mode === 'boarding') {
      r.trail.length = 0
      r.stage = 'pickup'
      r.effort = 0
    } else if (ride.mode === 'walking') rememberSteps(f, r, person)
  } else if (r.stage === 'search' && job.overnight && f.day?.shift?.alarm && (r.call === 'pier' || r.call === 'cove')) {
    // Finish both flashes even on a moving pass. Holding the beam still
    // must not turn a person's reply into a repeating beacon.
    if (!inBeam(f, person)) delete r.inLight
    else if (!r.inLight) {
      r.inLight = true
      if (r.torch === undefined || f.time - r.torch > 5) r.torch = f.time
    }
  } else if (r.stage === 'search' && (r.call === 'woods' || twoWhistles(r))) callBack(f, r, person)
  else if (r.stage === 'guide' || r.stage === 'escort') {
    if (r.resting !== undefined) return
    paceBehind(f, r, person, dt)
    // A sustained limp or dizzy walk is tiring. A pause together between
    // stretches gives the patient their breath back. Count real ground won.
    if (r.stage === 'guide' && (person.injury?.kind === 'leg' || person.injury?.kind === 'head')) {
      const rest = person.speed < 1 && f.pilot.speed < .2 && distance(f.pilot, person) < 1.85
      r.effort = Math.max(0, (r.effort ?? 0) + (rest ? -22 : person.speed) * dt)
      if (r.effort >= 42) {
        stand(person)
        r.resting = f.time
        r.trail.length = 0
        notify(f.day!, f.time, person.profile.name.split(' ')[0] + ' can’t walk any further · Go back and carry them')
        return
      }
    }
    if (r.stage === 'escort' && distance(person, entrance) < 2.7 && (person.y - entrance.y) * riverside.surgery.direction > -0.6) {
      r.trail.length = 0
      r.stage = 'ward'
      admit(f, r, person)
      notify(f.day!, f.time, 'Sal is in Treatment · Last door on the left')
    }
  }
}
