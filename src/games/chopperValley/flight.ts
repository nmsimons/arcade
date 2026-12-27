import { oldWorkings } from './mine.ts'
import { stepHeadlamp } from './mineDoor.ts'
import { aircraftContact, beforeGridMove } from './powerContacts.ts'
import { basis, utilityShip } from './aircraft.ts'
import { suv } from './motorPool.ts'
import { overCargo, slingTrim, type Cargo } from './tether.ts'
import { engine, groundPower, updateFuel } from './engine.ts'
import { contactBreak, recordDamage, type Damage } from './daybook.ts'
import { fuelHose, stepHose } from './hose.ts'
import { createParking, updateParking } from './parking.ts'
import { ease } from './gait.ts'
import { createStaff, updateStaff } from './staff.ts'
import { freeCrane } from './millStation.ts'
import { landingLane } from './footTraffic.ts'
import { updatePepper } from './pepper.ts'
import { stepBall, type Ball } from './ball.ts'
import { boardingDog } from './dogRide.ts'
import { pickup, insideTruck } from './pickup.ts'
import { medicalBag, payload } from './supplies.ts'
import { rearDoors } from './boarding.ts'
import type { Passenger } from './passenger.ts'
import { createWildlife, updateWildlife, cattleHeight } from './wildlife.ts'
import { pilot, updatePilot, type FootInput } from './pilot.ts'
import { followLine } from './rappel.ts'
import { stepAircraftLines } from './aircraftLines.ts'
import { createTraffic, updateTraffic } from './traffic.ts'
import { west, inTown, pads, boundary, ground, nearbyTrees, terrainHeight, obstruction } from './valley.ts'
import { freightPad } from './blackwood.ts'
import { lakePad, waterLevel } from './lake.ts'
import { east, landing, mouth } from './canyon.ts'

export const ceilingStart = 150
// Vertical speed at contact, in metres per second. The HUD uses the same
// limits for the descent cue as the skids use for a dry landing.
export const bounceRate = 1.8
export const hardLandingRate = 7.2
export const softLandingLimits = { speed: 1, tilt: 0.14, descent: 1 }
export const dt = 1 / 60
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const approach = (a: number, b: number, rate: number) => a + clamp(b - a, -rate * dt, rate * dt)
export type Controls = {
  power?: boolean
  inspecting?: boolean
  toggleHover?: boolean
  toggleLight?: boolean
  releaseCargo?: boolean
  // E (and saved E presses) can also board. X and Y stay independent.
  interact?: boolean
  action?: boolean
  reply?: boolean
  actionHeld?: boolean
  camera?: boolean
  closeLens?: boolean
  chart?: boolean
  carry?: boolean
  whistle?: boolean
  callPepper?: boolean
  vehicle?: boolean
  walk?: FootInput
  lever: number
  collectiveTarget?: number
  forward: number
  right: number
  pedal: number
}
export const neutral = () => ({ lever: 0, forward: 0, right: 0, pedal: 0 })
const massRatio = (passengers: number) => 1 + passengers * 0.075
export const hoverLever = (passengers: number) => 0.54 * massRatio(passengers)
// Walking contacts and the renderer read the same truck after a drive.
function roadFleet(training: boolean) {
  const truck = pickup()
  return { truck, parking: createParking(training ? undefined : truck, training) }
}
export const initialFlight = (region?: import('./region.ts').Survey, start = 0, cold = false, date = 0) => ({
  region,
  aircraft: region?.aircraft ?? utilityShip,
  dreaming: false,
  mine: oldWorkings(),
  fullMoon: false,
  day: undefined as import('./daybook.ts').Day | undefined,
  workout: undefined as { kind: 'pull-ups' | 'dips'; start: number } | undefined,
  practiceMill: undefined as import('./lumber.ts').Mill | undefined,
  conversation: undefined as import('./conversation.ts').Conversation | undefined,
  memories: undefined as import('./conversation.ts').Memories | undefined,
  training: !!region?.training,
  ground: region?.ground ?? ground,
  terrain: region?.terrainHeight ?? terrainHeight,
  engine: engine(cold),
  hose: fuelHose(),
  cargo: null as Cargo | null,
  stagedCargo: null as Cargo | null,
  dog: undefined as import('./stanley.ts').Dog | undefined,
  pepper: undefined as import('./pepper.ts').Pepper | undefined,
  ball: undefined as Ball | undefined,
  // A few seconds at the tailgate on the optional last drive.
  homecoming: undefined as number | undefined,
  x: (region?.pads ?? pads)[start].x,
  y: (region?.pads ?? pads)[start].y,
  z: (region?.pads ?? pads)[start].z,
  vx: 0,
  vy: 0,
  vz: 0,
  yaw: !region && (pads[start] === freightPad || pads[start] === lakePad || pads[start] === landing) ? Math.PI / 2 : -Math.PI / 2,
  yawRate: 0,
  uncompensatedPower: 0,
  pitch: 0,
  roll: 0,
  pitchRate: 0,
  rollRate: 0,
  discPitch: 0,
  discRoll: 0,
  lever: cold ? 0 : 0.32,
  rpm: cold ? 0 : 1,
  // Park the blades clear of the boom in each initial view.
  phase: cold ? (region?.aircraft ?? utilityShip).restAngle : 0,
  time: 0,
  grounded: true,
  unattended: 0,
  autoHover: false,
  lineLens: undefined as import('./lineWork.ts').LineLens | undefined,
  linePlatform: 0,
  linePlatformOut: false,
  searchlight: false,
  steadyTime: 0,
  hoverHintUntil: 0,
  hoverAnchor: null as { x: number; y: number } | null,
  cushion: 1,
  traffic: region?.training ? [] : createTraffic(),
  pilot: pilot(region?.ground),
  ...roadFleet(!!region?.training),
  rooms: region?.rooms?.(),
  riders: [] as Passenger[],
  // Single-passenger rehearsals still use the lead passenger directly.
  get rider(): Passenger | null { return this.riders[0] ?? null },
  set rider(person: Passenger | null) { this.riders = person ? [person] : [] },
  carry: null as import('./carry.ts').Carry | null,
  sliders: rearDoors(),
  staff: region ? [] : createStaff(date),
  kit: medicalBag((region?.pads ?? pads)[start]),
  wildlife: createWildlife(region?.pastures, date),
  stopped: '',
  impact: null as Impact | null,
  rotorScrape: false,
  crash: null as Crash | null,
  fall: null as { start: number; side: number; slope: number } | null,
  wet: 0,
  touchdown: 0,
  landingRate: 0,
  landingSpeed: 0,
  landingTilt: 0,
  softLanding: false,
  bouncing: false,
})
export type Flight = ReturnType<typeof initialFlight>
export { basis, type Point } from './aircraft.ts'
export const clearance = (f: Flight) => f.z - f.ground(f.x, f.y)
const samples = Array.from({ length: 8 }, (_, i) => [
  3.8 * Math.cos((i * Math.PI) / 4),
  3.8 * Math.sin((i * Math.PI) / 4),
])
function groundEffect(f: Flight) {
  if (clearance(f) > 16) return 0
  let near = 0
  for (const [dx, dy] of samples) {
    const gap = f.z - f.ground(f.x + dx, f.y + dy)
    if (gap >= -0.1) near += Math.max(0, 1 - gap / 9) ** 2
  }
  return near / samples.length
}
export const rotorRadius = utilityShip.rotor
const rotorRim = Array.from({ length: 24 }, (_, i) => {
  const a = (i * Math.PI) / 12
  return [Math.cos(a), Math.sin(a)]
})
const maxTilt = 0.5
export const cruiseSpeed = 35
// At the level-flight trim, horizontal acceleration is g tan(tilt).
// Balance that with drag at cruise instead of clamping velocity.
const cruiseDrag = (9.81 * Math.tan(maxTilt)) / cruiseSpeed
const powerLimit = 0.8
const rotorPower = (lever: number) => lever - 0.64 * Math.max(0, lever - powerLimit)
const antiTorqueLag = 0.08 // seconds

// At full forward cyclic, spend the available climb reserve on translation.
// Calibrate the thrust vector, leaving vertical velocity and altitude free.
// Below hover power the pilot can still lower the collective all the way.
function cruiseThrust(lever: number, hover: number) {
  if (lever <= hover) return lever / hover
  const reserve = (lever - hover) / (1 - hover)
  return 1 + reserve * (1 / Math.cos(maxTilt) - 1)
}

// Spend only the outward component of momentum at the rim. Preserve turns,
// tangential travel, and immediate control when flying back into the valley.
function contain(f: Flight) {
  const limit = f.region?.boundary ?? boundary
  if (Math.max(Math.abs(f.x), Math.abs(f.y)) < limit - 182) return
  f.vx = clamp(f.vx, -Math.max(0, f.x - (f.region ? -limit : west)), Math.max(0, (f.region ? limit : east) - f.x))
  f.vy = clamp(f.vy, -Math.max(0, limit + f.y), Math.max(0, limit - f.y))
  // Cushion the last stretch into rising rock before the rotor reaches it.
  const speed = Math.hypot(f.vx, f.vy)
  if (speed < 0.01) return
  const fraction = rockAhead(f, f.vx / speed, f.vy / speed, speed)
  f.vx *= fraction
  f.vy *= fraction
}

const discEdge = 5
const bladeRoom = 0.4
const edgingSpeed = 15
// The share of this speed left before the rock at the rim, from 1 in the
// clear to 0 with the rotor beside it.
function rockAhead(f: Flight, dx: number, dy: number, speed: number, room = -0.15) {
  // A cliff is rarely square to the nose. When edging up to one, count the
  // rock under either side of the rotor. Flying into it fast is still a crash.
  const edging = speed < edgingSpeed
  for (let reach = 8; reach < speed + 10; reach += 2) {
    const x = f.x + dx * reach, y = f.y + dy * reach
    if (f.terrain(x, y) > f.z - room || (edging &&
        (f.terrain(x - dy * discEdge, y + dx * discEdge) > f.z + bladeRoom ||
         f.terrain(x + dy * discEdge, y - dx * discEdge) > f.z + bladeRoom))) return Math.min(1, (reach - 8) / speed)
  }
  return 1
}

const facingSpeed = 6
const crestRoom = 5
// How much of a forward push the rim is holding back. The lift that push
// would have spent on speed goes into the climb instead, until the skids
// have room to pass over the crest.
function heldBack(f: Flight) {
  if (f.discPitch <= 0 || Math.max(Math.abs(f.x), Math.abs(f.y)) < (f.region?.boundary ?? boundary) - 182) return 0
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
  const pace = Math.max(facingSpeed, f.vx * c + f.vy * s)
  return 1 - rockAhead(f, c, s, pace, crestRoom)
}

// There's no more height to gain in the thin air under the ceiling.
const climbRoom = (f: Flight) => clamp(((f.region?.ceiling ?? ceilingStart) - f.z) / 6, 0, 1)

// Only warn when the ceiling rules out crossing here. A lower ridge
// in front of the nose may have nothing to do with the current leg.
export function rimWarning(f: Flight) {
  if (climbRoom(f) > 0.5 || f.grounded || f.autoHover || f.crash || f.pilot.mode !== 'seated' || f.engine.stage !== 'running' ||
      f.discPitch <= maxTilt * 0.3 || f.vz >= 1.5 || Math.hypot(f.vx, f.vy) >= 8 || heldBack(f) <= 0.6) return ''
  return 'Mountain too high to cross here · Turn back'
}

type Impact = {
  time: number
  unpoweredSince?: number
  x: number
  y: number
  z: number
  strength: number
  surface: 'leaves' | 'water' | 'dust' | 'metal'
}
type Crash = { x: number; y: number; z: number; reason: string; start: number; settled: number; side: number }

// Separate the blow from the consequence. A glancing hit spends only the
// incoming normal velocity. Keep the slide, and let the pilot pull away.
function impact(f: Flight, x: number, y: number, z: number, surface: Impact['surface'], speed: number, loss = '') {
  const strength = clamp(0.28 + speed / 10, 0.28, 1)
  if (!loss && f.impact && f.time - f.impact.time < 0.24 && strength <= f.impact.strength + 0.1) return
  f.impact = { x, y, z, surface, strength, time: f.time }
  f.softLanding = false
  const side = Math.sign((x - f.x) * Math.sin(f.yaw) - (y - f.y) * Math.cos(f.yaw)) || Math.sign(f.roll) || 1
  f.rollRate += side * strength * 1.8
  f.pitchRate -= strength * 0.85
  if (loss) {
    f.crash = { x: f.x, y: f.y, z: f.z, reason: loss, start: f.time, settled: 0, side }
    f.yawRate += side * 1.2
  }
}

function blockHeight(f: Flight, x: number, y: number, margin: number) {
  let fixed = f.region ? f.region.obstruction(x,y,margin) : obstruction(x, y, margin, f.parking)
  if (!f.region && insideTruck(f.truck,x,y,margin)) fixed = Math.max(fixed,f.truck.z+suv.roof)
  const load = f.cargo ?? f.stagedCargo
  if (load && overCargo(load, x, y, margin)) fixed = Math.max(fixed, load.z + 1.55)
  return f.z > 8 ? fixed : Math.max(fixed, cattleHeight(f.wildlife, x, y, margin))
}

type Strike = Exclude<Damage, 'Hard landing' | 'Water contact'>

function deflect(f: Flight, x: number, y: number, z: number, top: number, reason: Strike, foliage = false, overhead = false) {
  let dx = f.x - x,
    dy = f.y - y
  let distance = Math.hypot(dx, dy)
  // A rotor sample is on a circle. On a flat wall its radial direction
  // would steal along-wall speed. Probe the lip to find the wall normal.
  if (!foliage && reason === 'Rotor strike') {
    const solid = (u: number, v: number) => Number(Math.max(f.ground(u, v), blockHeight(f, u, v, 0.15)) > z)
    const a = solid(x - 0.45, y) - solid(x + 0.45, y),
      b = solid(x, y - 0.45) - solid(x, y + 0.45)
    if (a * dx + b * dy > 0) {
      dx = a
      dy = b
      distance = Math.hypot(dx, dy)
    }
  }
  if (distance < 0.01) {
    dx = -f.vx
    dy = -f.vy
    distance = Math.hypot(dx, dy)
    if (distance < 0.01) dx = distance = 1
  }
  const nx = dx / distance,
    ny = dy / distance
  const leaving = f.vx * nx + f.vy * ny
  const incoming = Math.max(0, -leaving)
  const down = Math.max(0, -f.vz)
  const above = top - z < 0.14 + down * dt && down > incoming * 0.5
  // A crossarm or diagonal brace has an underside. Resolve an upward
  // strike back down before the next step can carry the disc through it.
  const below = overhead && f.vz > incoming * .5
  const speed = below ? f.vz : above ? down : incoming
  // An unpowered ship can still glance off a lip and settle on safe
  // ground. If it keeps striking the slope, stop supplying fresh lift
  // through the separation impulse. A clear interval resets the clock.
  const unpowered = f.engine.stage === 'flameout'
  const since = unpowered && f.impact && f.time - f.impact.time < contactBreak
    ? f.impact.unpoweredSince ?? f.time : f.time
  const fatal = speed > (above || below ? 7.2 : foliage ? 15 : 12) || f.time - since >= contactBreak
  impact(f, x, y, z, foliage ? 'leaves' : 'metal', speed, fatal ? reason : '')
  if (unpowered && f.impact) f.impact.unpoweredSince = since
  if (f.day && !fatal) recordDamage(f.day, f.time, reason)
  // Small separations also resolve a stationary tip or skid caught when
  // rolling in place. Never teleport up onto a roof from below its eave.
  const shove = Math.max(0, (above || below ? 0.5 : 0.85 + 0.24 * incoming) - leaving)
  f.vx += nx * shove
  f.vy += ny * shove
  f.x += nx * 0.035
  f.y += ny * 0.035
  if (above) f.z += Math.min(0.25, top - z)
  if (below) {
    f.z -= f.vz * dt
    f.vz = -.7 - .25 * speed
  } else f.vz = Math.max(f.vz, above ? 0.7 + 0.25 * down : 0.32)
  f.grounded = false
}

// The wreck remains in the same world and under gravity until it comes to
// rest. A strike high in the trees gets a second impact at ground level.
function wreck(f: Flight, crash: Crash) {
  const age = f.time - crash.start
  f.lever = 0
  f.rpm = Math.max(0, f.rpm - dt * 0.61)
  f.phase += dt * 35 * f.rpm
  f.yawRate *= 0.965
  f.yaw += f.yawRate * dt
  const drag = crash.settled ? 0.88 : 0.985
  f.vx *= drag
  f.vy *= drag
  f.x += f.vx * dt
  f.y += f.vy * dt
  f.vz -= 10 * dt
  f.z += f.vz * dt
  const floor = f.ground(f.x, f.y)
  const water = floor <= waterLevel(f.x, f.y, f.region) + 0.01
  if (f.z <= floor) {
    if (!crash.settled) {
      crash.settled = f.time
      if (age > 0.2) impact(f, f.x, f.y, floor, water ? 'water' : 'dust', -f.vz)
      f.vz *= -0.18
    } else f.vz = 0
    f.z = floor
  }
  const rest = crash.settled ? f.time - crash.settled : 0
  const tilt = crash.settled ? (water ? 0.88 : 1.31) : 0.46
  f.rollRate += ((crash.side * tilt - f.roll) * 30 - f.rollRate * 7) * dt
  f.pitchRate += ((0.17 - f.pitch) * 24 - f.pitchRate * 6) * dt
  f.pitch += f.pitchRate * dt
  f.roll += f.rollRate * dt
  f.discPitch = f.pitch
  f.discRoll = f.roll
  if (water) f.z -= Math.min(0.93, rest * 0.61)
  else if (rest > 0) f.z -= Math.min(0.17, rest * 0.22)
  if (rest > 1.45 && age > 2.25 && f.pilot.mode === 'seated') f.stopped = crash.reason
}

function contacts(f: Flight) {
  const scraping = f.rotorScrape
  f.rotorScrape = false
  if (!f.region && f.z > 14 && Math.max(Math.abs(f.x), Math.abs(f.y)) < 122) return
  const rotate = basis(f.yaw, f.pitch, f.roll)
  const { tail: hub, rotor } = f.aircraft
  const [tx, ty, tz] = rotate(hub - 0.09, 0, 0.6)
  const tail = f.z + 0.6 + tz
  const tailTop = Math.max(f.ground(f.x + tx, f.y + ty), blockHeight(f, f.x + tx, f.y + ty, 0.25) || -Infinity)
  if (tail < tailTop) return deflect(f, f.x + tx, f.y + ty, tail, tailTop, 'Tail strike')
  const disc = basis(f.yaw, f.discPitch, f.discRoll)
  const [nx, ny, nz] = disc(0, 0, 1)
  const [mx, my, mz] = rotate(0, 0, 1.65)
  const rotorHeight = (x: number, y: number) => f.z + 1.45 + mz - ((x - mx) * nx + (y - my) * ny) / nz
  const surface = f.ground(f.x, f.y)
  // A slow tip scrape at touchdown must not kick the skids back into
  // the air every tick. Still check the cabin, people and actual footing.
  const settling = !f.bouncing && !f.wet && f.vz <= 0 && f.vz >= -bounceRate &&
    f.z <= surface + .25 && Math.hypot(f.vx, f.vy) < softLandingLimits.speed
  function scrape(x: number, y: number, z: number, foliage: boolean) {
    if (!scraping && !f.rotorScrape) {
      impact(f, x, y, z, foliage ? 'leaves' : 'metal', 0)
      if (f.day) recordDamage(f.day, f.time, 'Rotor strike')
    }
    f.rotorScrape = true
  }
  for (const t of (f.region?.nearbyTrees ?? nearbyTrees)(f.x, f.y)) {
    const x = t.x - f.x,
      y = t.y - f.y,
      top = t.z + t.h
    if (Math.abs(x) > 10 || Math.abs(y) > 10) continue
    if (Math.hypot(x - tx, y - ty) < 1.3 && tail < top) return deflect(f, t.x, t.y, tail, top, 'Tail strike', true)
    if (Math.hypot(x, y) < 1.6 && f.z < top) return deflect(f, t.x, t.y, f.z, top, 'Tree contact', true)
    const height = rotorHeight(x, y)
    if (Math.hypot(x - mx, y - my) < rotor + 1 && height < top) {
      if (!settling) return deflect(f, t.x, t.y, height, top, 'Rotor strike', true)
      scrape(t.x, t.y, height, true)
    }
  }
  for (const [rx, ry] of rotorRim) {
    const x = mx + rx * rotor,
      y = my + ry * rotor
    const height = rotorHeight(x, y)
    const top = Math.max(f.ground(f.x + x, f.y + y), blockHeight(f, f.x + x, f.y + y, 0.15) || -Infinity)
    if (height < top) {
      if (!settling) return deflect(f, f.x + x, f.y + y, height, top, 'Rotor strike')
      scrape(f.x + x, f.y + y, height, false)
      break
    }
  }
  if (f.z < 4)
    for (const car of f.traffic) {
      const dx = f.x - car.x,
        dy = f.y - car.y,
        top = car.z + car.height
      if (Math.abs(dx) > 7 || Math.abs(dy) > 7 || f.z >= top) continue
      const l = clamp(dx * car.c + dy * car.s, -car.length * 0.5, car.length * 0.5)
      const r = clamp(-dx * car.s + dy * car.c, -1, 1)
      const x = car.x + car.c * l - car.s * r,
        y = car.y + car.s * l + car.c * r
      if ((f.x - x) ** 2 + (f.y - y) ** 2 < 1.3 ** 2) return deflect(f, x, y, f.z, top, 'Vehicle strike')
    }
  const obstacle = blockHeight(f, f.x, f.y, 1.25)
  if (obstacle && f.z < obstacle) return deflect(f, f.x, f.y, f.z, obstacle, 'Obstacle strike')
  // A blocked escape, an injured hiker or a late arrival can still be
  // under a skid. Arrest the descent while the pilot has power. Keep
  // horizontal control so they can choose a different landing spot.
  if (!f.grounded) for (const a of f.staff) {
    if (f.z >= a.z + 2.12 || f.z < a.z - 1 || a.trip?.inside || a.trip?.driving ||
        !landingLane(f, a.x, a.y, true)) continue
    if (f.engine.stage === 'flameout') return deflect(f, a.x, a.y, f.z, a.z + 2.12, 'Obstacle strike')
    f.z = Math.min(a.z + 2.12, f.z - Math.min(0, f.vz) * dt + 1.5 * dt)
    f.vz = Math.max(0, f.vz)
    if (f.pilot.mode === 'seated') {
      f.pilot.feedback = 'Person below · Move clear'
      f.pilot.clock = .75
    }
    return
  }
  const contact = skidContact(f, surface, rotate)
  if (contact !== undefined) land(f, surface, contact)
}

// Return the height that supports the mast and both skid runners at
// this attitude. A clear approach or a strike leaves the ship airborne.
function skidContact(f: Flight, surface: number, rotate: ReturnType<typeof basis>, settling = false) {
  const { skid } = f.aircraft
  let high = surface,
    low = surface,
    contact = surface,
    hx = f.x,
    hy = f.y
  for (const side of [-0.94, 0.94])
    for (const end of [-skid, skid]) {
      const [x, y, z] = rotate(end, side, -1.45)
      const floor = f.ground(f.x + x, f.y + y)
      const block = blockHeight(f, f.x + x, f.y + y, 0.18)
      if (block && f.z + 1.45 + z < block) {
        deflect(f, f.x + x, f.y + y, f.z + 1.45 + z, block, 'Obstacle strike')
        return
      }
      if (floor > high) {
        high = floor
        hx = f.x + x
        hy = f.y + y
      }
      low = Math.min(low, floor)
      contact = Math.max(contact, floor - (1.45 + z))
    }
  if (!settling && (f.z > contact + 1e-8 || ((f.wet || f.bouncing) && f.vz > 0 && f.z >= high))) {
    f.grounded = false
    if (f.z > waterLevel(f.x, f.y, f.region) + 0.55) f.wet = 0
    return
  }
  const slope = (!f.region && f.x >= mouth || f.terrain(f.x, f.y) > 0) && high - low > 0.38
  const roof = !f.region && surface > 1 && surface < 6 && !f.terrain(f.x, f.y) && !inTown(f.x, f.y)
  if (slope || roof || high - low > 0.65 || contact - f.z > 0.55) {
    deflect(f, hx, hy, f.z, contact, 'Edge strike')
    return
  }
  return contact
}

function land(f: Flight, surface: number, contact: number) {
  const down = -f.vz
  const speed = Math.hypot(f.vx, f.vy)
  if (surface <= waterLevel(f.x, f.y, f.region) + 0.01) {
    const firstContact = !f.wet
    if (firstContact) f.wet = f.time
    const loss = down > 6 || f.time - f.wet > 1.65
    impact(f, f.x, f.y, surface, 'water', down, loss ? 'Water landing' : '')
    if (f.day && !loss) recordDamage(f.day, f.time, 'Water contact', !firstContact)
    f.z = surface
    f.vz = Math.max(0.25, down * 0.38)
    f.vx *= 0.86
    f.vy *= 0.86
    f.grounded = false
    return
  }
  if (!f.grounded) {
    const gentle = speed < softLandingLimits.speed && Math.hypot(f.pitch, f.roll) < softLandingLimits.tilt &&
      down < softLandingLimits.descent
    f.touchdown = f.time
    f.landingRate = Math.max(f.bouncing ? f.landingRate : 0, down)
    f.landingSpeed = Math.max(f.bouncing ? f.landingSpeed : 0, speed)
    f.landingTilt = Math.max(f.bouncing ? f.landingTilt : 0, Math.hypot(f.pitch, f.roll))
    f.softLanding = !f.bouncing && !f.rotorScrape && gentle
  }
  const tipped = Math.hypot(f.pitch, f.roll) > 0.29
  // With nobody correcting the roll, catching the low skid can pivot
  // the aircraft over it. Use the actual contact angle, even on a roof.
  if (f.unattended && Math.abs(f.roll) > 0.31) {
    f.z = surface
    impact(f, f.x, f.y, contact, 'dust', Math.hypot(speed, down), 'Skid rollover')
    return
  }
  if (down > bounceRate || (!f.grounded && (speed > 5 || tipped))) {
    // Keep the low skid on the surface and kick the high one back towards
    // level. Releasing the cyclic lets the aircraft settle on both runners.
    f.z = contact
    const loss = down > hardLandingRate || speed > 16
    impact(f, f.x, f.y, surface, 'dust', Math.max(down, speed * 0.5), loss ? 'Hard landing' : '')
    if (f.day && !loss) recordDamage(f.day, f.time, 'Hard landing', f.bouncing)
    if (tipped) {
      f.rollRate -= 3 * f.roll
      f.pitchRate -= 3 * f.pitch
    }
    f.bouncing = true
    f.vz = Math.max(0.6, down * 0.34)
    f.vx *= 0.74
    f.vy *= 0.74
    return
  }
  // Levelling moves the tips. Settle on the highest support in the
  // final footprint so the uphill skid cannot cancel the next tick of lift.
  const rest = f.pitch || f.roll ? skidContact(f, surface, basis(f.yaw, 0, 0), true) : contact
  if (rest === undefined) return
  f.z = rest
  f.vz = 0
  f.bouncing = false
  f.grounded = true
  f.vx = approach(f.vx, 0, 5)
  f.vy = approach(f.vy, 0, 5)
  f.yawRate = f.pitchRate = f.rollRate = f.pitch = f.roll = 0
}

function advanceAircraft(f: Flight, before: ReturnType<typeof beforeGridMove>) {
  contain(f)
  f.x += f.vx * dt
  f.y += f.vy * dt
  f.z += f.vz * dt
  const hit = before && aircraftContact(f, before)
  if (hit?.live) {
    impact(f, ...hit.point, 'metal', 10, 'Power line strike')
  } else if (hit) {
    deflect(f, ...hit.point, hit.point[2] + .1, hit.part, false, hit.overhead)
  } else contacts(f)
  if (f.grounded || f.bouncing || f.wet || f.crash) f.autoHover = false
  if (!f.autoHover || f.vz || f.yawRate) f.hoverAnchor = null
  // The powered return still owns the pilot line while lowering a
  // pair after hover loss. Release it only once both are on the ground.
  const winch = f.carry?.winch
  if (!winch || winch.phase === 'approach') {
    if (f.pilot.rappel) followLine(f)
    if (!f.autoHover && f.mine.hoist) delete f.mine.hoist
  }
}

// Use ground speed so a pilot holding station into wind can engage.
// Allow the small bank needed to counter the valley's 4 m/s wind.
function hoverCorrection(f: Flight) {
  if (f.engine.stage === 'flameout') return 'Engine off'
  if (!f.engine.fuel) return 'Fuel empty'
  if (f.grounded || f.wet || f.bouncing || f.crash || f.pilot.mode !== 'seated') return 'Establish a hover'
  if (Math.hypot(f.vx, f.vy) > 1) return 'Reduce drift to 1 m/s'
  if (Math.abs(f.vz) > 0.6) return f.vz > 0 ? 'Ease the climb' : 'Slow the descent'
  if (Math.abs(f.yawRate) > Math.PI / 18) return 'Steady the heading'
  if (Math.max(Math.hypot(f.pitch, f.roll), Math.hypot(f.discPitch, f.discRoll)) > Math.PI / 18)
    return 'Level the helicopter'
  if (Math.hypot(f.pitchRate, f.rollRate) > Math.PI / 12) return 'Steady the cyclic'
  return ''
}

const settleTime = 0.35
export function hoverBlocker(f: Flight) {
  if (f.autoHover) return ''
  return hoverCorrection(f) || (f.steadyTime < settleTime ? 'Hold a steady hover' : '')
}

// Trim the last small drift before capturing the hover point.
function autoHover(f: Flight, passengers: number, wind: number, before: ReturnType<typeof beforeGridMove>) {
  const speed = Math.hypot(f.vx, f.vy)
  const c = Math.cos(f.yaw),
    s = Math.sin(f.yaw)
  if (!f.hoverAnchor && !speed && !f.vz && !f.yawRate) f.hoverAnchor = { x: f.x, y: f.y }
  let leanX, leanY
  if (f.hoverAnchor) {
    // Rotor wash and gusts push the ship off station. Feed position
    // error and drift back into the cyclic, with room to swing through.
    const t = f.time
    const gust = (1 + Math.abs(wind) * 0.075) * ease(clearance(f) / 0.65)
    const ax = 2.45 * (f.hoverAnchor.x - f.x) - 1.72 * f.vx
    const ay = 2.45 * (f.hoverAnchor.y - f.y) - 1.72 * f.vy
    f.vx += (ax + gust * (0.34 * Math.sin(t * 1.28) + 0.12 * Math.cos(t * 2.61))) * dt
    f.vy += (ay + gust * (0.29 * Math.cos(t * 1.09) + 0.13 * Math.sin(t * 2.17))) * dt
    leanX = (ax - wind * 0.09 * gust) / 13
    leanY = ay / 13
  } else {
    const tilt = Math.min(0.105, 0.42 / Math.max(1, speed))
    leanX = -f.vx * tilt
    leanY = -f.vy * tilt
    const remaining = speed > 0 ? Math.max(0, 1 - (5 * dt) / speed) : 0
    f.vx *= remaining
    f.vy *= remaining
  }
  f.discPitch = approach(f.discPitch, leanX * c + leanY * s, 2.4)
  f.discRoll = approach(f.discRoll, leanY * c - leanX * s, 2.4)
  f.pitch += (f.discPitch - f.pitch) * (1 - Math.exp(-dt * 6))
  f.roll += (f.discRoll - f.roll) * (1 - Math.exp(-dt * 6))
  f.pitchRate = f.rollRate = f.uncompensatedPower = 0
  f.yawRate = approach(f.yawRate, 0, 3)
  f.yaw += f.yawRate * dt
  f.vz = approach(f.vz, 0, 6)
  f.cushion = groundEffect(f)
  f.lever = (hoverLever(payload(f, passengers)) + slingTrim(f)) / (1 + 0.062 * f.cushion)
  f.rpm += (1 - f.rpm) * dt * 2.4
  f.phase += dt * 35 * f.rpm
  advanceAircraft(f, before)
}

// Only arm on the ground at flight RPM. Once a skid lifts, keep the
// same drifting controls until the pilot returns or the engine quits.
function looseControls(f: Flight, wind: number): Controls {
  f.unattended += dt
  const breeze = Math.min(1, Math.abs(wind) / 4)
  const gust = Math.sin(f.time * 1.37 + f.x * 0.12) + 0.5 * Math.cos(f.time * 2.4 + f.y * 0.2)
  const drift = (f.unattended - 4.5) * (1 + 0.35 * breeze)
  if (drift <= 0) return neutral()
  const loose = ease(drift / 6)
  const side = Math.cos(f.time - f.unattended) < 0 ? -1 : 1
  const pedal = side * loose * (0.8 + gust * 0.12)
  // Skid friction resists yaw until weight starts coming off the gear.
  if (f.grounded) f.yaw += dt * pedal * Math.max(0, f.lever - 0.32) * 2.8
  const surge = Math.sin(Math.max(0, drift - 5) * 1.7)
  return {
    collectiveTarget: loose * (0.53 + 0.2 * surge + (0.045 + breeze * 0.035) * gust),
    lever: 0,
    pedal,
    right: side * loose * (0.86 + 0.13 * gust),
    forward: loose * 0.31 * gust,
  }
}

// The same lever moves the blades at ground idle and at flight power.
function nextCollective(lever: number, input: Controls) {
  if (input.collectiveTarget === undefined) return clamp(lever + 0.4 * input.lever * dt, 0, 1)
  return input.collectiveTarget === 0 ? 0 : approach(lever, input.collectiveTarget, 2.4)
}

// Fixed-step, reduced rotor model. The stick deflects the disc ahead of the
// fuselage. The mast moment then brings the body around with damped inertia.
export function step(f: Flight, input: Controls, wind = 0, passengers = 0) {
  if (f.stopped) return
  f.time += dt
  if (f.fall) {
    // Keep the impact pose independent of input while the dream closes.
    if (f.time - f.fall.start > 2.25) f.stopped = 'Long fall'
    return
  }
  if (!f.region) {
    if (!f.day && !f.crash && freeCrane(f, input, dt)) input = neutral()
    updateTraffic(f, dt)
    if (f.parking.mask) updateParking(f, dt)
    updateStaff(f, dt)
  }
  updateWildlife(f, dt)
  if (f.crash) {
    wreck(f, f.crash)
    if (f.pilot.mode !== 'seated') {
      updatePilot(f, input, dt, passengers)
      stepHose(f, dt)
      f.rooms?.update(f, dt)
    }
    return
  }
  if (f.bouncing && (clearance(f) > 1.5 || f.time - f.touchdown > 2.5)) f.bouncing = false
  const outside = f.pilot.mode !== 'seated'
  if (input.toggleLight) {
    if (!outside) f.searchlight = !f.searchlight
    if (f.pilot.mode === 'driving') f.truck.headlights = !f.truck.headlights
  }
  if (!outside && input.toggleHover && !f.grounded && !f.bouncing && !f.wet) {
    if (hoverBlocker(f)) {
      // A rejected request never interrupts manual flight or arms a later capture.
      f.hoverHintUntil = f.time + 1.6
    } else {
      f.autoHover = !f.autoHover
      f.hoverAnchor = null
      f.hoverHintUntil = f.steadyTime = 0
      f.pilot.feedback = ''
      // Require a separate door press and hand back the trimmed collective.
      input = neutral()
    }
  }
  updatePilot(f, input, dt, passengers)
  if (!f.region) stepHeadlamp(f, dt)
  if (f.fall) return
  f.rooms?.update(f, dt)
  if (f.ball) stepBall(f, f.ball, dt)
  if (f.pepper) updatePepper(f, dt)
  // Keep the skids down if a hot pickup resumes mid-boarding.
  if (f.grounded && f.pilot.mode === 'seated' && boardingDog(f, 'aircraft'))
    input = { ...input, lever: 0, collectiveTarget: 0 }
  stepHose(f, dt)
  updateFuel(f, dt)
  const returning = f.pilot.mode === 'entering' && !f.pilot.rappel
  if (f.pilot.mode === 'seated' || returning || f.engine.stage !== 'running' || f.autoHover) f.unattended = 0
  // Check the actual lever position on the tick the governor is requested.
  if (f.engine.stage === 'idle')
    f.lever = !outside && f.pilot.mode === 'seated' ? nextCollective(f.lever, input) : 0
  if (groundPower(f, !outside && !!input.power, dt)) return
  const before = beforeGridMove(f)
  if (f.autoHover) {
    autoHover(f, passengers, wind, before)
    stepAircraftLines(f, dt, wind)
    return
  }
  if (f.pilot.mode !== 'seated' && !returning && (f.grounded || f.unattended) && f.engine.stage === 'running') {
    input = looseControls(f, wind)
  } else if (outside || f.pilot.mode !== 'seated') {
    input = neutral()
    if (returning) input.collectiveTarget = 0
    // With nobody holding the collective it eases down. Keep flying
    // the aircraft with its current momentum, wind and rotor forces.
    if (!f.grounded && f.pilot.mode !== 'seated') input.lever = -0.25
  }
  const previousPower = rotorPower(f.lever)
  f.lever = nextCollective(f.lever, input)
  const lever = f.lever
  const governedRpm = 1 - 0.16 * Math.max(0, lever - powerLimit)
  const unpowered = f.engine.stage === 'flameout'
  if (unpowered) {
    // Descending with the blades unloaded keeps the rotor turning.
    // Pulling collective trades that stored energy for a short flare.
    const inflow = clamp(-f.vz / 7, 0, 1)
    const drive = (1.02 - f.rpm) * inflow * (1 - lever) ** 4 * 1.8
    f.rpm = clamp(f.rpm + dt * (drive - 0.045 * (1 - inflow) - 0.19 * lever ** 1.25), 0, 1.02)
  } else f.rpm += (governedRpm - f.rpm) * dt * 2.4
  f.phase += dt * 35 * f.rpm
  // Let the disc tip on the pad. The skids constrain body rotation until
  // there is enough clearance for the lower skid to follow the disc.
  const free = f.grounded ? 0 : clamp(clearance(f), 0, 1)
  const authority = 0.3 + 0.7 * free
  const norm = Math.max(1, Math.hypot(input.forward, input.right))
  const tilt = (maxTilt * authority) / norm
  f.discPitch += (input.forward * tilt - f.discPitch) * dt * 7
  f.discRoll += (input.right * tilt - f.discRoll) * dt * 7
  f.pitchRate += ((f.discPitch * free - f.pitch) * 29 - f.pitchRate * 8) * dt
  f.rollRate += ((f.discRoll * free - f.roll) * 36 - f.rollRate * 9) * dt
  f.pitch += f.pitchRate * dt
  f.roll += f.rollRate * dt
  const load = payload(f, passengers)
  const mass = massRatio(load)
  const u = f.vx - wind,
    v = f.vy
  const airspeed = Math.hypot(u, v)
  f.cushion += (groundEffect(f) - f.cushion) * dt * 4
  const efficiency = 1 + 0.062 * f.cushion + (0.07 * airspeed ** 2) / (100 + airspeed ** 2)
  // Fall off smoothly at the upper edge of the practice airspace.
  const ceiling = 1 - 0.54 * clamp((f.z - (f.region?.ceiling ?? ceilingStart)) / 22, 0, 1)
  const power = rotorPower(lever)
  const hover = hoverLever(load)
  const held = heldBack(f) * climbRoom(f)
  const forward = (1 - held) * (Math.max(0, f.discPitch) / maxTilt) ** 2
  const lift = (power / hover) * f.rpm ** 2 * efficiency
  const cruise = cruiseThrust(lever, hover) * (f.rpm / governedRpm) ** 2
  const thrust = 9.81 * (lift + forward * (cruise - lift)) * ceiling
  const [nx, ny, nz] = basis(f.yaw, f.discPitch, f.discRoll)(0, 0, 1)
  // Preserve precise low-speed banked manoeuvres. A deliberate forward
  // push can still pitch into a dive straight from hover. At speed the
  // disc carries that response through turns as well.
  const travel = ease((airspeed - 7) / 5)
  const push = ease((input.forward - 2 * Math.abs(input.right) - 0.5) * 2)
  const flying = (1 - held) * free * (travel + (1 - travel) * push)
  // At full pitch the last of the climb reserve goes into translation.
  // Only full collective trims level. Ease off the cyclic at high power
  // to recover lift without overriding the existing descent velocity.
  const reserve = clamp((lever - powerLimit) / (1 - powerLimit), 0, 1)
  const dive = 1 - (1 - forward) ** (3 - 1.5 * reserve * reserve)
  const trim = lever * Math.cos(f.discRoll) * (unpowered ? f.rpm ** 2 : 1)
  // Full forward flight normally consumes all surplus lift. Retain the
  // loaded hover margin at full power to balance the tether reaction.
  const loadedTrim = unpowered ? trim : trim + (slingTrim(f) / hover) * reserve
  const support = lift * nz * (1 - dive) + loadedTrim * dive
  // Pressed against the rim the nose stays down. Keep the whole rotor
  // lifting there so hover power holds height instead of scraping the rock.
  const upright = nz * thrust
  const az = upright + flying * (9.81 * support * ceiling - upright) + held * (9.81 * lift * ceiling - upright)
  // Tail compensation trails changes in rotor power, then balances it at
  // any collective. Never feed pilot yaw or banked turns into the trim.
  f.uncompensatedPower = f.grounded
    ? 0
    : (f.uncompensatedPower + (power - previousPower)) / (1 + dt / antiTorqueLag)
  const torque = f.uncompensatedPower * 1.6
  const tail = input.pedal * 4.2 * (unpowered ? f.rpm ** 2 : 1)
  // Translational damping is strongest around the hover. At cruise, let
  // momentum carry the helicopter through a turn.
  // Keep the same terminal speed for both cabin weights at full forward cyclic.
  let drag = (0.09 + 0.009 * airspeed + 0.26 / (1 + (airspeed / 5) ** 2)) / (mass + (1 - mass) * forward)
  if (!f.grounded) {
    // The spinning disc still steers with the collective down. Airflow
    // through it builds in descent. Fade this lateral effect out smoothly
    // by hover power, leaving vertical lift and engine torque alone.
    const unloaded = Math.max(0, 1 - lever / hover)
    const inflow = clamp(-f.vz / 6, 0, 1)
    const autorotation = (9.81 * (0.35 + 0.15 * inflow) * f.rpm ** 2 * unloaded ** 2 * ceiling) / mass
    const steering = thrust + autorotation
    // Follow the part of the ground track's turn caused by lateral rotor
    // thrust. The tail leads in reverse. Fade out for precise hover slides,
    // and leave the actual momentum entirely to the forces below.
    const along = f.vx * Math.cos(f.yaw) + f.vy * Math.sin(f.yaw)
    // Keep the original approach, reverse and lateral response. Only
    // unload drag as sustained forward flight builds beyond 12 m/s.
    if (along > 12 && forward > 0) {
      const t = clamp((along - 12) / 8, 0, 1)
      const fastDrag = cruiseDrag * (airspeed / cruiseSpeed) ** 2
      drag += forward * t * t * (3 - 2 * t) * (fastDrag - drag)
    }
    const t = clamp((Math.abs(along) - 2) / 6, 0, 1)
    const coordination = t * t * (3 - 2 * t)
    const speedSq = f.vx * f.vx + f.vy * f.vy
    const bankRate = (steering * Math.sin(f.discRoll) * along) / Math.max(4, speedSq)
    // Keep opposite banks balanced at speed and leave room to counter
    // even the tightest turn with the pedals, including with a full cabin.
    const turn = clamp(bankRate * coordination, -0.7, 0.7)
    const residualTorque = torque * (1 - 0.9 * coordination)
    f.yawRate += ((tail - residualTorque) / mass + 3.85 * (turn - f.yawRate)) * dt
    f.yaw += f.yawRate * dt
    f.vx += (nx * steering + (Math.sin(f.yaw) * tail * 0.16) / mass - u * drag) * dt
    f.vy += (ny * steering - (Math.cos(f.yaw) * tail * 0.16) / mass - v * drag) * dt
  }
  // Damp the last of a climb or descent as airflow builds in cruise.
  const damping = 1 - flying * (1 - lever ** 3)
  const verticalDrag = 0.58 + 0.065 * Math.abs(f.vz) + 0.8 * forward * Math.min(1, airspeed / 12) * damping
  const verticalAcceleration = az - 9.81 - f.vz * verticalDrag
  f.vz += verticalAcceleration * dt
  advanceAircraft(f, before)
  // Passing briefly through zero climb at the top of an arc isn't a hover.
  f.steadyTime = !hoverCorrection(f) && Math.abs(verticalAcceleration) <= 1.5
    ? Math.min(settleTime, f.steadyTime + dt)
    : 0
  if (f.grounded || f.steadyTime >= settleTime || f.pilot.mode !== 'seated') f.hoverHintUntil = 0
  stepAircraftLines(f, dt, wind)
}
