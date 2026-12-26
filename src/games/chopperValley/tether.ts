import { beforeSlingMove, slingContact } from './powerContacts.ts'
import { cord, feed, integrate, type Cord } from './cord.ts'
import { activeCall, notify } from './daybook.ts'
import type { Flight } from './flight.ts'
import type { Mission } from './story/schema.ts'
import { waterLevel } from './lake.ts'
import { insideTruck } from './pickup.ts'
import { nearbyTrees, obstruction } from './valley.ts'

type Spot = { x: number; y: number; z: number; name?: string }
export const eyeHeight = 2.25
export const hookHeight = 0.55
export const tetherLength = 10
export const dropRadius = 5
export const rigRadius = 4
export const rigFloor = 5
const loadRatio = 0.18 // generator mass relative to the empty aircraft
const range = (a: Pick<Spot, 'x' | 'y'>, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y)

export function generator(from: Spot, to: Spot, lift?: Mission['lift']) {
  return {
    ...(lift && { lift }),
    from, to, x: from.x, y: from.y, z: from.z,
    vx: 0, vy: 0, vz: 0,
    line: null as Cord | null,
    grounded: true, lifted: false, delivered: false,
  }
}
export type Cargo = ReturnType<typeof generator> & { crewLine?: Cord }
export const cargoName = (q: Cargo) => q.lift === 'deck' ? 'Decking' : 'Generator'
const cargoDescription = (q: Cargo) => q.lift === 'deck' ? 'blue-banded timber' :
  q.lift === 'return' ? 'red-tagged generator' : 'yellow generator'

export function overCargo(q: Cargo, x: number, y: number, margin: number) {
  return Math.abs(x - q.x) < 1.2 + margin && Math.abs(y - q.y) < 0.8 + margin
}

export function atGenerator(f: Flight) {
  const q = f.cargo, p = f.pilot
  return !!q && !!p.rappel && !riggingBlocker(f, q) && !q.line && q.grounded && !q.delivered && p.mode === 'walking' &&
    p.travel.mode === 'ground' && Math.abs(p.z - q.z) < 0.4 && overCargo(q, p.x, p.y, 1.1) &&
    f.kit.place !== 'hands' && !f.kit.transfer && f.hose.place === 'pump' && !f.hose.transfer
}

function riggingBlocker(f: Flight, q: Cargo) {
  if (range(f.hoverAnchor ?? f, q) > rigRadius || f.z - q.z < rigFloor || f.z - q.z > 10.5)
    return 'Hover 5–10 m over the ' + cargoName(q).toLowerCase()
  if (!f.autoHover || !f.hoverAnchor) return 'Engage auto-hover over the ' + cargoName(q).toLowerCase()
  return ''
}

export function attachTether(f: Flight) {
  const q = f.cargo, p = f.pilot
  if (!q || !p.rappel || !atGenerator(f)) return false
  q.line = p.rappel.tether ?? newLine(f)
  p.rappel.tether = undefined
  p.feedback = ''
  return true
}

function newLine(f: Flight) {
  const top = f.z + hookHeight
  return cord({ x: f.x, y: f.y, top }, top, tetherLength)
}

// The pilot line and the cargo hook have different anchors. Pay out the
// empty hook alongside the pilot. Until clipped it has no effect on lift.
function lowerHook(f: Flight, q: Cargo, dt: number, wind: number) {
  const r = f.pilot.rappel
  if (!r || riggingBlocker(f, q)) return
  const line = (r.tether ??= newLine(f))
  const top = f.z + hookHeight
  const length = Math.min(tetherLength, top - q.z - 0.25, 0.2 + line.age * 4.8)
  feed(line, [f.x, f.y, top], length)
  integrate(line, undefined, dt, (a) => {
    const cover = overCargo(q, a[0], a[1], 0.05) ? 1.65 : 0
    a[2] = Math.max(a[2], q.z + cover + 0.1)
  }, wind)
}

export function releaseTether(f: Flight) {
  const q = f.cargo
  if (!q?.line || f.pilot.mode !== 'seated') return
  q.line = null
  if (q.grounded) finishDrop(f, q)
}

function recover(f: Flight, q: Cargo, reason: string) {
  Object.assign(q, generator(q.from, q.to, q.lift))
  if (f.day) notify(f.day, f.time, reason + ' · ' + cargoName(q) + ' returned to ' + (q.from.name ?? 'Mill yard'))
}

export function inDropZone(q: Cargo) {
  return range(q, q.to) <= dropRadius
}

function finishDrop(f: Flight, q: Cargo) {
  if (q.lifted && inDropZone(q) && Math.abs(q.z - q.to.z) < 0.3) {
    q.delivered = true
  } else if (range(q, q.to) > 10 && range(q, q.from) > 6) {
    recover(f, q, 'Missed the clearing')
  } else {
    q.lifted = false
    if (f.day) notify(f.day, f.time, 'Tether released · Rappel down to reattach')
  }
}

// Apply a unilateral distance constraint at the belly hook. Only the
// separating component of relative velocity loads the line. The transverse
// component survives a catch and drives the pendulum through the turn.
function tension(f: Flight, q: Cargo) {
  const dx = q.x - f.x, dy = q.y - f.y, dz = q.z + eyeHeight - f.z - hookHeight
  const length = Math.hypot(dx, dy, dz)
  if (length < tetherLength) return
  const x = dx / length, y = dy / length, z = dz / length
  q.x -= x * (length - tetherLength)
  q.y -= y * (length - tetherLength)
  q.z -= z * (length - tetherLength)
  const separating = (q.vx - f.vx) * x + (q.vy - f.vy) * y + (q.vz - f.vz) * z
  const ratio = f.autoHover || f.grounded ? 0 : loadRatio
  const impulse = Math.max(0, separating) / (1 + ratio)
  q.vx -= impulse * x
  q.vy -= impulse * y
  q.vz -= impulse * z
  f.vx += ratio * impulse * x
  f.vy += ratio * impulse * y
  f.vz += ratio * impulse * z
}

export const slingTrim = (f: Flight) => f.cargo?.line && !f.cargo.grounded ? 0.54 * loadRatio : 0

function cargoFloor(f: Flight, q: Cargo) {
  let floor = Math.max(f.ground(q.x, q.y), obstruction(q.x, q.y, 1, f.parking) || -Infinity)
  if (insideTruck(f.truck, q.x, q.y, 1)) floor = Math.max(floor, f.truck.z + 1.85)
  for (const tree of nearbyTrees(q.x, q.y))
    if (overCargo(q, tree.x, tree.y, 0.7)) floor = Math.max(floor, tree.z + tree.h)
  return floor
}

// The survey crew can reach the tagged load at camp, never a load
// dropped elsewhere. Keep the usual rappel available at the same hover.
export function crewReady(f: Flight) {
  const q = f.cargo
  if (!q || q.lift !== 'return' || q.line || q.delivered || !q.grounded || f.crash ||
      f.pilot.mode !== 'seated' || f.pilot.rappel || !f.day?.shift || f.day.morning.number !== 29 ||
      !f.autoHover || !f.hoverAnchor || f.z - q.z < 7 || f.z - q.z > 10.5 ||
      range(f.hoverAnchor, q) > 2 || range(f, q) > 2.5 || range(q, q.from) > .35 || activeCall(f.day)) return
  return f.staff.find(a => a.profile.id === 'eddie')?.trip
}

export function callGroundCrew(f: Flight) {
  const j = crewReady(f)
  if (!j || !j.wait || f.cargo!.crewLine) return
  f.cargo!.crewLine = newLine(f)
  j.next = 1
  j.wait = j.elapsed = 0
  j.action = 'Walking in to hook up the generator'
  notify(f.day!, f.time, 'Eddie · Hold it right there, Jay. Wait for my hand.')
}

function crewHook(f: Flight, q: Cargo, dt: number, wind: number) {
  const j = crewReady(f)
  const line = q.crewLine!
  if (!j || line.age > 14) {
    const trip = f.staff.find(a => a.profile.id === 'eddie')?.trip
    if (trip && trip.next < 3) {
      trip.next = 2
      trip.wait = 0
    }
    delete q.crewLine
    if (!f.crash && f.day && !activeCall(f.day)) notify(f.day, f.time, 'Eddie · Backing out. Give me another call when you’re steady.')
    return
  }
  const top = f.z + hookHeight
  const eye = q.z + eyeHeight
  const distance = Math.hypot(range(f, q), top - eye)
  const length = Math.min(distance, .2 + line.age * 3.6)
  feed(line, [f.x, f.y, top], length)
  // Eddie draws the loose hook to the eye, then walks out before
  // signaling. Only then does the load pull on the aircraft.
  const seated = j.next >= 2 && length >= distance
  const age = line.age
  integrate(line, seated ? { x: q.x, y: q.y, z: eye, length } : undefined, dt, undefined, wind)
  if (seated) line.age = age + dt
  if (j.next === 2 && seated && j.elapsed >= 1.3) j.wait = 0
  if (j.next !== 3) return
  j.motion = 'signal'
  j.action = 'Signaling all clear'
  q.line = line
  delete q.crewLine
  const day = f.day!
  day.shift!.eddie = { ...day.shift!.eddie, rigged: true }
  notify(day, f.time, 'Eddie · Hook’s on. I’m clear. Easy on the collective, just like old times.')
}

export function stepCargo(f: Flight, dt: number, wind: number) {
  const q = f.cargo
  if (!q || q.delivered) return
  // Leave the wreck to fall independently of the load. Do not attempt
  // to rig a new line or complete a delivery during crash recovery.
  if (f.crash) q.line = null
  if (!q.line && q.grounded) {
    if (q.crewLine) crewHook(f, q, dt, wind)
    else if (!f.crash) lowerHook(f, q, dt, wind)
    return
  }
  const before = !f.region && beforeSlingMove(q, f.day)
  q.vz -= 9.81 * dt
  if (!q.grounded) {
    q.vx += (wind - q.vx) * 0.16 * dt
    q.vy -= q.vy * 0.16 * dt
    q.vz -= q.vz * 0.08 * dt
  }
  q.x += q.vx * dt
  q.y += q.vy * dt
  q.z += q.vz * dt
  if (q.line) tension(f, q)
  const floor = cargoFloor(f, q)
  q.grounded = q.z <= floor + 0.0001
  // A pole also occupies the ground survey. Preserve the incoming load
  // position for the precise strike before falling back to a hard drop.
  const hard = q.grounded && (floor - q.z > .35 || floor <= waterLevel(q.x, q.y) + .01 ||
    q.vz < -4 || Math.hypot(q.vx, q.vy) > 6)
  if (q.grounded && !hard) {
    q.z = floor
    q.vx = q.vy = q.vz = 0
  } else if (q.z > q.from.z + 0.3) q.lifted = true

  if (q.line && !hard) {
    feed(q.line, [f.x, f.y, f.z + hookHeight], tetherLength)
    integrate(q.line, { x: q.x, y: q.y, z: q.z + eyeHeight, length: tetherLength }, dt, (a) => {
      a[2] = Math.max(a[2], floor + 0.04, overCargo(q, a[0], a[1], 0.03) ? q.z + 1.55 : -Infinity)
    }, wind)
  }
  const hit = before && slingContact(q, before, eyeHeight)
  if (hit) {
    const [x, y, z] = hit.point
    f.impact = { x, y, z, surface: 'metal', strength: 1, time: f.time }
    return recover(f, q, hit.part + ' struck a ' + hit.kind)
  }
  if (hard) return recover(f, q, 'Load struck the ground or an obstacle')
  if (q.grounded && !q.line && !f.crash) finishDrop(f, q)
}

export function cargoHint(f: Flight, q: Cargo) {
  const p = f.pilot
  const load = cargoName(q).toLowerCase(), to = q.to.name ?? 'Logging camp'
  if (!q.line) {
    if (!q.grounded) return 'Tether released · Watch the landing'
    if (range(f, q) > 20) return 'Fly to the ' + cargoDescription(q) + ' at ' + (range(q, q.to) < 11 ? to : q.from.name ?? 'Mill yard')
    const reason = riggingBlocker(f, q)
    if (reason) return p.rappel ? 'Hoist back up · ' + reason : reason
    if (q.crewLine) return 'Hold your hover · Wait for Eddie’s all clear'
    if (crewReady(f)) return 'Eddie · Need a hand? I can take the hook.'
    if (!p.rappel && q.lift === 'return' && f.day?.morning.number === 29 && range(q, q.from) <= .35)
      return 'For Eddie’s help, center over the tag at 7–10 m or rappel down to rig it yourself'
    if (!p.rappel) return 'Rappel down beside the ' + load
    if (p.mode === 'entering' || p.mode === 'approaching') return 'Returning to the cabin'
    if (p.travel.mode === 'rappel') return 'Descend to the ground to rig the load'
    return atGenerator(f) ? 'Clip the belly tether to the ' + load : 'Walk up to the ' + cargoDescription(q)
  }
  if (p.mode !== 'seated') return 'Tether attached · Hoist back to the cabin'
  if (q.grounded && q.lifted && inDropZone(q)) return cargoName(q) + ' in place · Release the tether'
  if (q.grounded && f.autoHover) return 'Disengage auto-hover and raise collective slowly'
  if (q.grounded) return 'Take up slack · Lift the ' + load + ' clear'
  if (range(q, q.to) > 35) return 'Carry the ' + load + ' to ' + to + ' · Brake early'
  return inDropZone(q) ? 'Lower the ' + load + ' until it touches down' : 'Center the ' + load + ' in the marked circle'
}
