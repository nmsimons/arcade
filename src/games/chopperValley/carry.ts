import { needsSweep } from './backcountry.ts'
import { atWinch, loadDelay, reboard, runWinch, winchHint, winchSite, type RescueWinch } from './rescueWinch.ts'
import { hookSpot, mineFloor } from './mine.ts'
import { besideCot, escortInside, inTreatment, treatmentCot } from './admission.ts'
import { atStep, handleMark, passengerCapacity, readyForPassenger, rearReach, rearSeat, releaseSeat, riderFor, slider, takeSeat } from './boarding.ts'
import { focusJob, notify, type Booking } from './daybook.ts'
import type { Controls, Flight } from './flight.ts'
import { footbridge } from './footbridge.ts'
import { stand } from './footwork.ts'
import type { Rescue } from './rescue.ts'
import { footing, support } from './traversal.ts'

type Person = Flight['staff'][number]
type Mark = { x: number; y: number; yaw: number }
type Place = Mark & { z: number }
type Move = { target: Mark; time: number } & (
  | { kind: 'lift' | 'down'; ground: Place; seated: boolean }
  | { kind: 'load' | 'out'; side: number }
  | { kind: 'cot' }
)
export type Carry = { person: Person; move?: Move; winch?: RescueWinch }

export const carryDuration = { lift: 1.78, down: 1.64, load: 2.04, out: 2.04, cot: 1.82 }
export const liftingGap = .82
export const carryKey = (controller: boolean) => controller ? 'RT / R2' : 'G'
const first = (a: Person) => a.profile.name.split(' ')[0]

// The rescue collar fits anyone the pilot can carry, including a
// patient already being led or set down at a different pickup point.
export function carryable(r: Rescue, a: Person) {
  return !!a.injury && !needsSweep(r) && (r.stage === 'search' || r.stage === 'guide' || r.stage === 'escort' || r.stage === 'pickup')
}

export function canLift(f: Flight, r: Rescue, a: Person) {
  const p = f.pilot
  const rider = riderFor(f, a.profile.id)
  const approaching = rider?.person === a && (rider.mode === 'coming' || rider.mode === 'waiting')
  const needsRopes = r.stage === 'search' && r.call === 'cliff' && !p.rappel
  if (!carryable(r, a) || needsRopes || (rider && !approaching) ||
      (!rider && (f.riders.length >= passengerCapacity || f.rider?.truck)) || f.carry || f.sliders.handle || f.conversation ||
      f.rooms?.cut || p.mode !== 'walking' || p.travel.mode !== 'ground' || p.ballast || (p.rappel && !winchSite(f)) ||
      f.kit.place === 'hands' || f.kit.transfer || f.hose.place !== 'pump' || f.hose.transfer) return false
  const gap = Math.hypot(a.x - p.x, a.y - p.y)
  if (gap > 1.75 || Math.abs(p.z - a.z) > .32) return false
  // Reaching over a rail or through a wall must not teleport the patient.
  let z = p.z
  const steps = Math.ceil(gap / .14)
  for (let i = 1; i <= steps; i++) {
    const h = footing(f, p.x + (a.x - p.x) * i / steps, p.y + (a.y - p.y) * i / steps, z, a)
    if (h === undefined || h < 0) return false
    z = h
  }
  return Math.abs(z - a.z) < .15
}

export function lift(f: Flight, job: Booking, a: Person) {
  const r = job.rescue!, p = f.pilot
  // Along the bridge only the centre line has room to swing the legs
  // around. Approach from the same end as the player.
  const bridge = !f.region && Math.abs(a.x - footbridge.x) < footbridge.w &&
    Math.abs(a.y - footbridge.y) < footbridge.half + 1.5
  const angle = bridge ? (a.y < p.y ? -1 : 1) * Math.PI / 2 : Math.atan2(a.y - p.y, a.x - p.x)
  // Approaching a seated patient from the feet needs another half step
  // of room until the knees have come round to the side.
  const seated = r.resting !== undefined
  const gap = liftingGap + (seated ? .47 * Math.min(1, Math.max(0, -1.72 * Math.cos(angle - a.yaw))) : 0)
  const target = { x: bridge ? footbridge.x : a.x - gap * Math.cos(angle), y: a.y - gap * Math.sin(angle), yaw: angle }
  const { x, y, z, yaw } = a
  // Taking over one approach must leave the other passenger in place.
  const approaching = riderFor(f, a.profile.id)
  if (approaching) releaseSeat(f, approaching)
  a.trip = a.tread = undefined
  a.floor = f.mine.inside ? mineFloor : (u, v) => support(u, v, f.parking)
  stand(a)
  f.staff.splice(f.staff.indexOf(a), 1)
  f.carry = {
    person: a,
    move: { kind: 'lift', ground: { x, y, z, yaw }, seated, target, time: 0 },
  }
  if (r.stage !== 'escort') r.stage = 'guide'
  r.trail.length = 0
  focusJob(f.day!, f.day!.jobs.indexOf(job))
  f.day!.until = f.time
  p.feedback = ''
}

function doorSide(f: Flight) {
  const side = readyForPassenger(f) ? rearReach(f, true) : 0
  return f.carry && (rearSeat(f, side) || atStep(f, side) || f.riders.some(r => r.slide)) ? 0 : side
}

export function carryHint(f: Flight, r: Rescue, action: string, key: string) {
  const { person, move, winch } = f.carry!
  const name = first(person)
  if (winch) return winchHint(f, winch, name, action === 'E' ? 'Q' : 'B / ○')
  if (move) {
    switch (move.kind) {
      case 'lift': return 'Lifting ' + name
      case 'down': return 'Setting ' + name + ' down'
      case 'load': return 'Helping ' + name + ' aboard'
      case 'out': return 'Lifting ' + name + ' out'
      case 'cot': return 'Helping ' + name + ' onto the cot'
    }
  }
  if (r.stage === 'escort' && inTreatment(f)) return action + '  Hand over to Sal'
  if (f.rooms?.cut) return 'Carrying ' + name
  if (atWinch(f)) return action + '  Hoist ' + name + '    ' + key + '  Set down'
  const load = doorSide(f) ? action + '  Load ' + name + '    ' : ''
  return load + key + '  Set ' + name + ' down'
}

// The seated patient needs a clear patch for hips, back and both boots.
// Check the whole set-down, including the path from the pilot's hands.
function setDown(f: Flight, yaw: number) {
  const p = f.pilot
  if (f.rooms?.cut) return
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const x = p.x + liftingGap * c, y = p.y + liftingGap * s
  const z = footing(f, x, y, p.z)
  if (z === undefined || z < 0 || Math.abs(z - p.z) > .14) return
  for (const u of [.24, .48, liftingGap, 1, 1.25, 1.5, 1.74]) {
    for (const v of [-.21, 0, .21]) {
      const h = footing(f, p.x + u * c - v * s, p.y + u * s + v * c, p.z)
      if (h === undefined || h < 0 || Math.abs(h - z) > .12) return
    }
  }
  return { x, y, z, yaw }
}

function message(f: Flight, text: string) {
  f.pilot.feedback = text
  f.pilot.messageUntil = f.time + 1.5
}

function seat(f: Flight, person: Person, side: number) {
  takeSeat(f, { person, mode: 'riding', assisted: true, side, path: [], clock: 0, ground: 0, wait: 0 })
  f.carry = null
}

// Only one owner at a time: walking staff, pilot's arms, or a rear seat.
// A transfer keeps its endpoints and clock in the save, never a mesh.
function finish(f: Flight, r: Rescue, a: Person, move: Move) {
  r.effort = 0
  r.resting = undefined
  r.trail.length = 0
  if (move.kind === 'lift' || move.kind === 'out') {
    if (move.kind === 'out') r.stage = 'guide'
    f.carry!.move = undefined
    return
  }
  if (move.kind === 'load') {
    seat(f, a, move.side)
    r.stage = 'pickup'
    message(f, first(a) + ' aboard')
    return
  }
  f.carry = null
  f.staff.push(a)
  if (move.kind === 'cot') {
    const { x, y, z, yaw } = treatmentCot
    Object.assign(a, { x, y, z, yaw })
    r.stage = 'treated'
    r.admission = { x, y, z, carried: true }
    escortInside(a, r.admission)
  } else if (move.kind === 'down') {
    a.floor = f.mine.inside ? mineFloor : (u, v) => support(u, v, f.parking)
    Object.assign(a, move.ground)
    r.resting = f.time - 1
  }
  stand(a)
}

export type LineUp = (f: Flight, target: Mark, dt: number) => boolean

export function handleCarry(f: Flight, job: Booking, input: Controls, use: boolean, dt: number, lineUp: LineUp) {
  const r = job.rescue!, p = f.pilot
  const side = use && doorSide(f)
  const unloading = !f.carry
  if (unloading) {
    const ride = riderFor(f, r.id)
    // The door is still open just after loading. Let X close it. Only
    // a new opening on this side asks the pilot to lift the patient out.
    if (!side || !ride?.assisted || ride.mode !== 'riding' || ride.side !== side ||
        ride.person.profile.id !== r.id || f.sliders.handle || slider(f, side).open) return false
    f.carry = { person: ride.person }
    releaseSeat(f, ride)
    focusJob(f.day!, f.day!.jobs.indexOf(job))
  }
  const carry = f.carry!, a = carry.person
  p.travel.held = !!input.walk?.jump
  p.travel.dropping = !!input.walk?.drop
  p.travel.buffer = 0
  p.travel.crouch *= Math.exp(-dt / .08)
  if (!carry.move && !carry.winch && !input.carry && (use || input.vehicle)) {
    const site = atWinch(f)
    if (site) {
      carry.winch = { site, phase: 'approach', time: 0, rig: 0, speed: 0 }
      p.feedback = ''
    }
  }
  if (carry.winch) {
    const h = carry.winch
    if (!runWinch(f, h, input, dt, lineUp)) return true
    // The same cross-body handoff and seat assignment as a ground load,
    // once the pilot has undone the rescue collar and supported the legs.
    const time = Math.max(0, h.time - loadDelay)
    carry.move = { kind: 'load', target: handleMark(f, h.site.side), side: h.site.side, time }
    if (time >= carryDuration.load) {
      finish(f, r, a, carry.move)
      reboard(f, h)
    }
    return true
  }
  if (!carry.move) {
    if (use && r.stage === 'escort' && inTreatment(f)) {
      const target = { ...besideCot(.756, -.27), yaw: treatmentCot.yaw + Math.PI - .22 }
      carry.move = { kind: 'cot', target, time: 0 }
    } else if (side && (unloading || !input.carry)) {
      const target = handleMark(f, side)
      const kind = unloading ? 'out' : 'load'
      carry.move = { kind, side, target, time: 0 }
      slider(f, side).open = true
    } else if (input.carry) {
      // At the foot of the chimney turn sideways so the seated
      // patient's legs stay clear of the climbing seam.
      const staging = f.mine.inside && Math.hypot(p.x - hookSpot.x, p.y - hookSpot.y) < 1.85
      const side = p.x > hookSpot.x ? 0 : Math.PI
      const ground = staging ?
        setDown(f, p.y < hookSpot.y - .52 ? Math.PI / 2 : side) ?? setDown(f, Math.PI / 2) :
        setDown(f, p.yaw)
      if (!ground) {
        message(f, f.rooms?.cut ? 'Use the cot in Treatment or step outside' : 'Find clear, level ground')
        return true
      }
      carry.move = { kind: 'down', target: { x: p.x, y: p.y, yaw: ground.yaw }, ground, seated: true, time: 0 }
    } else {
      if (input.vehicle || use) message(f, winchSite(f) ? 'Move closer to the rappel line' :
        f.mine.inside ? 'Set the patient down and bring the chopper over the chimney' : 'Use the rear cabin door')
      return false
    }
    p.feedback = ''
  }
  const m = carry.move
  if (m.time <= 0) {
    // Count down during the approach and up only once both feet are planted.
    if (!lineUp(f, m.target, dt) || ('side' in m && slider(f, m.side).phase < 1)) {
      m.time -= dt
      if (m.time < -4) {
        if (m.kind === 'out') seat(f, a, m.side)
        else if (m.kind === 'lift') {
          f.carry = null
          f.staff.push(a)
        } else carry.move = undefined
        message(f, 'Move closer on a clear side')
      }
      return true
    }
    m.time = 0
  }
  m.time += dt
  if (m.time >= carryDuration[m.kind]) finish(f, r, a, m)
  return true
}

export function carriedToHospital(f: Flight, r: Rescue) {
  if (r.stage === 'escort' || f.carry?.move) return
  r.stage = 'escort'
  notify(f.day!, f.time, 'Carry ' + first(f.carry!.person) + ' to Sal in Treatment')
}
