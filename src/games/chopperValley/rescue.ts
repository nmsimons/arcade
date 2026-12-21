import type { Flight, Controls } from './flight.ts'
import type { Booking } from './daybook.ts'
import { notify } from './daybook.ts'
import { entrance, insideTreatment, admit } from './admission.ts'
import { summit } from './summit.ts'
import { landing } from './canyon.ts'
import { footbridge } from './footbridge.ts'
import { footing, support, trunkClearance } from './traversal.ts'
import { nearbyTrees } from './valley.ts'
import { balance, stand, steer, stride } from './footwork.ts'
import { beginDescent, guideDescent } from './rescueRope.ts'
import { nearTruck } from './pickup.ts'
import { bagAction } from './supplies.ts'

type Person = Flight['staff'][number]
type XY = { x: number; y: number }
type Mark = XY & { z: number }
export type Call = 'woods' | 'cliff'
export type Rescue = {
  call: Call
  id: string
  stage: 'search' | 'rig' | 'descent' | 'guide' | 'pickup' | 'escort' | 'ward' | 'treated'
  trail: Mark[]
  admission?: Mark
  lastCall?: number
  answer?: number
  bearing?: number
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
export const northBank = { name: 'North bank', x: summit.x, y: summit.y + 9, z: summit.z }
const northEnd = { x: footbridge.x, y: footbridge.y - footbridge.half, z: footbridge.h, label: 'Bridge' }
const southEnd = { ...northEnd, y: footbridge.y + footbridge.half }

export function rescueStart(call: Call, day: number) {
  if (call === 'cliff') return shelf
  const [x, y] = clearings[Math.floor((day - 1) / 12) % clearings.length]
  return { x, y, z: support(x, y) }
}

function rescueJob(f: Flight) {
  return f.day?.jobs.find((j) => j.rescue && !j.paid)
}

export function rescueAction(f: Flight) {
  const p = f.pilot
  if (
    !f.day ||
    f.rider ||
    p.mode !== 'walking' ||
    p.travel.mode !== 'ground' ||
    p.ballast ||
    p.rappel ||
    f.kit.place === 'hands' ||
    f.kit.transfer ||
    f.hose.place !== 'pump' ||
    f.hose.transfer
  )
    return
  const r = rescueJob(f)?.rescue
  if (!r || (r.stage !== 'search' && r.stage !== 'ward')) return
  const a = f.staff.find((person) => person.profile.id === r.id)
  if (!a) return
  if (r.stage === 'ward') return insideTreatment(f, a) ? 'Hand over to Sal' : undefined
  if (f.rooms?.cut) return
  if (distance(p, a) < (r.call === 'cliff' ? 1.92 : 1.63) && Math.abs(p.z - a.z) < 0.36)
    return r.call === 'woods' ? 'Lead Lou back' : 'Rig ropes with Robin'
  if (
    r.call === 'woods' &&
    distance(p, lastSeen) < 138 &&
    distance(p, f) > 4 &&
    !nearTruck(f) &&
    !bagAction(f) &&
    (r.lastCall === undefined || f.time - r.lastCall > 3.2)
  )
    return 'Whistle'
}

export function rescueHint(f: Flight, controller: boolean) {
  const r = rescueJob(f)?.rescue
  if (!r) return
  if (r.stage === 'rig') return 'Clipping into the ropes'
  if (r.stage === 'descent') return '↓  Lower together    ↑  Climb    Release to hold'
  const action = rescueAction(f)
  if (action) return (!controller ? 'E' : action === 'Whistle' ? 'RT' : 'A / ×') + '  ' + action
}

// Pilots can also leave the helicopter in the larger Box Canyon clearing.
// Point to the near portal first so the walk back never aims into the rapids.
function crossing(f: Flight, r: Rescue) {
  const p = f.pilot
  if (r.call !== 'cliff' || p.mode !== 'walking' || distance(p, footbridge) > 130) return
  if (r.stage === 'search' && p.y > northEnd.y + 2) return p.y > southEnd.y + 2 ? southEnd : northEnd
  if (r.stage === 'guide' && distance(f, landing) < 24 && p.y < southEnd.y - 2)
    return p.y < northEnd.y - 2 ? northEnd : southEnd
}

export function rescueGoal(f: Flight, r: Rescue, person: Person) {
  const p = f.pilot
  const guest = (label = person.profile.name.split(' ')[0]) =>
    ({ x: person.x, y: person.y, z: person.z, height: person.trip?.motion === 'rest' ? 0.75 : 1.9, label })
  if (r.stage === 'search') {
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
      if (distance(p, lastSeen) > 16 && (!r.lastCall || (r.bearing === undefined && r.answer !== undefined)))
        return { ...lastSeen, height: 0.55, label: 'Pack' }
      return { x: p.x, y: p.y, z: p.z, label: '' }
    }
    return crossing(f, r) ?? { ...shelf, label: 'Ledge' }
  }
  if (r.stage === 'rig' || r.stage === 'descent') return guest()
  if (r.stage === 'ward' || r.stage === 'escort') return { ...entrance, label: 'Hospital' }
  if (r.stage === 'guide' && distance(p, person) > 11)
    return guest('Wait')
  return crossing(f, r) ?? { x: f.x, y: f.y, z: f.z, height: 3.4, label: 'Heli' }
}

export function rescueTask(f: Flight, r: Rescue, a: Person) {
  const p = f.pilot
  if (r.stage === 'search') {
    if (r.call === 'woods') {
      if (distance(p, lastSeen) > 115 || p.mode !== 'walking')
        return 'Search northeast of the logging camp for Lou'
      if (distance(p, a) < 7) return 'Orange jacket · Go over to Lou'
      if (r.lastCall) return 'Listen for Lou’s whistle · Call again as you move'
      return 'Look for Lou’s pack at the tree line and whistle for a reply'
    }
    if (crossing(f, r)) return 'Follow the path over the suspension bridge to the north face'
    if (p.mode === 'seated' && f.grounded && distance(f, landing) < 24)
      return 'Walk over the suspension bridge or fly across to the north face'
    if (p.mode !== 'walking' || distance(p, shelf) > 45)
      return 'Land below the north face, across the river from Box Canyon'
    if (p.z < shelf.z - 0.25) return 'Follow the path · Climb the centre crack to Robin, 12 m up'
    return 'Go over to Robin and rig both ropes'
  }
  if (r.stage === 'escort') return 'Walk Robin to the hospital entrance'
  if (r.stage === 'ward')
    return insideTreatment(f, a) ? 'Check Robin in with Sal' : 'Meet Sal in Treatment · Last door on the left'
  if (r.stage === 'rig' || r.stage === 'descent') return 'Lower Robin to the foot of the wall'
  if (r.stage === 'guide') {
    if (distance(p, a) > 9) return 'Wait for ' + a.profile.name.split(' ')[0] + ' to catch up'
    if (crossing(f, r)) return 'Walk Robin over the bridge and follow the path to the clearing'
    if (distance(f, a) > 8 || Math.abs(f.z - a.z) > 0.28)
      return 'Lead ' + a.profile.name.split(' ')[0] + ' back to the helicopter'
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
    notify(f.day!, f.time, 'No reply · Try nearer the trees northeast of camp')
    return
  }
  const directions = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast']
  const step = Math.round((Math.atan2(a.y - p.y, a.x - p.x) * 4) / Math.PI)
  const bearing = directions[(step + 8) % 8]
  r.bearing = (step * Math.PI) / 4
  notify(f.day!, f.time, (d > 42 ? 'A faint whistle' : d > 17 ? 'Two whistles' : 'Close by') + ' · ' + bearing)
}

export function helpHiker(f: Flight, input: Controls, dt: number) {
  const job = rescueJob(f)
  const r = job?.rescue
  if (!r || f.rider || r.stage === 'guide' || r.stage === 'pickup') return false
  const a = f.staff.find((person) => person.profile.id === r.id)
  if (!a) return false
  if (r.stage === 'rig' || r.stage === 'descent') return guideDescent(f, r, a, input, dt)
  if (!input.interact && !input.whistle) return false
  const action = rescueAction(f)
  if (!action || (!input.interact && action !== 'Whistle')) return false
  f.day!.selected = f.day!.jobs.indexOf(job!)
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
  a.trip = undefined
  a.tread = undefined
  a.floor = (x, y) => support(x, y, f.parking)
  stand(a)
  if (r.call === 'cliff') beginDescent(f, r, a)
  else {
    r.stage = 'guide'
    notify(f.day!, f.time, 'Lou found · Walk back together')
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

// Remember the actual walk around trunks, over the suspension bridge
// and between vehicles. A guest cannot follow a leap over a ravine.
function paceBehind(f: Flight, r: Rescue, a: Person, dt: number) {
  const p = f.pilot
  const path = r.trail
  rememberSteps(f, r, a)
  while (path.length && distance(a, path[0]) < 0.08) path.shift()
  const target = path[0]
  const previous = a.speed,
    yaw = a.yaw
  const gap = distance(a, p)
  let heading = target && gap > 1.22 ? Math.atan2(target.y - a.y, target.x - a.x) : undefined
  const facing = heading === undefined ? 0 : Math.max(0, Math.cos(heading - yaw))
  let speed = target
    ? Math.min(r.call === 'woods' ? 4.89 : 2.53, Math.max(0, (gap - 1.21) * 2.09), distance(a, target) / dt) *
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
  if (f.rider?.person === person) {
    if (f.rider.mode === 'riding' || f.rider.mode === 'boarding') {
      r.trail.length = 0
      r.stage = 'pickup'
    } else if (f.rider.mode === 'walking') rememberSteps(f, r, person)
  } else if (r.stage === 'search' && r.call === 'woods') callBack(f, r, person)
  else if (r.stage === 'guide' || r.stage === 'escort') {
    paceBehind(f, r, person, dt)
    if (r.stage === 'escort' && distance(person, entrance) < 2.7 && person.y > entrance.y - 0.6) {
      r.trail.length = 0
      r.stage = 'ward'
      admit(f, r, person)
      notify(f.day!, f.time, 'Sal is in Treatment · Last door on the left')
    }
  }
}
