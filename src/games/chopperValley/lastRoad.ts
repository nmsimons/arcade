import { tunnel } from './blackwood.ts'
import { rideInTruck } from './dogRide.ts'
import { attention, dogAt } from './dogMotion.ts'
import { homeLot, movedIn, yard } from './home.ts'
import { ballRadius } from './ball.ts'
import { stand } from './footwork.ts'
import { ease } from './gait.ts'
import { suv } from './motorPool.ts'
import { pickup } from './pickup.ts'
import { roadStops } from './roadStops.ts'
import { streetGround } from './valley.ts'
import type { WorkingFlight } from './workingDay.ts'

// A farewell drive from Town green. The save stays at the phone call,
// so a detour, accident or reload can't change an answer or a receipt.
export function leaveTown(f: WorkingFlight) {
  const { x, y } = roadStops['Town green']
  const z = streetGround(x, y)
  f.truck = Object.assign(pickup(), { x, y, z, c: -1, s: 0, blend: 1, ready: true, headlights: true })
  Object.assign(f.pilot, { x, y, z, yaw: Math.PI, mode: 'driving', feedback: '' })
  if (f.pepper) rideInTruck(f, f.pepper)
  f.day.dusk = f.time
  f.day.until = 0
  return f
}

export function lastStop(f: WorkingFlight) {
  const winter = f.day.shift?.winter
  if (!winter || f.pilot.mode !== 'driving') return
  if (winter.choice === 'north')
    return { x: tunnel.x, y: tunnel.end, z: 0, pad: 'South muster', label: 'Blackwood Tunnel',
      hint: 'Blackwood Tunnel · Highway north' }
  return movedIn(f.day)
    ? { ...yard, pad: 'South muster', label: 'Turnoff Cabin', hint: 'Home · The red mailbox' }
    : { ...roadStops.Riverside, pad: 'Riverside', label: 'Riverside', hint: 'Kit left the porch light on.' }
}

export function reachedLastStop(f: WorkingFlight) {
  const end = lastStop(f)
  return end && Math.hypot(f.truck.x - end.x, f.truck.y - end.y) < 9
}

// Cut from the drive to the parked SUV. Use the normal tailgate grip,
// door hinges and Pepper's gaze. Neither the truck nor the ball here
// changes the saved positions for the morning.
export function atTailgate(f: WorkingFlight) {
  const lot = homeLot(f.day)
  const x = lot.x + 1, y = lot.y - (movedIn(f.day) ? 14 : 8.5), z = lot.z
  f.homecoming = 0
  f.day.dusk = Math.min(f.time - 74, f.day.dusk ?? f.time)
  f.truck = Object.assign(pickup(), { x, y, z, c: 1, s: 0 })
  const mark = { x: x - 3.084, y: y - .225, yaw: 0 }
  Object.assign(f.pilot, mark, { z, mode: 'walking', focus: 1, bed: undefined })
  stand(f.pilot)
  f.truck.cargoHandle = { ...mark, elapsed: 0, time: 0 }
  if (f.pepper) Object.assign(f.pepper, dogAt(x - 3.84, y + .67, z, -.68), { awake: true, ride: undefined })
  if (f.ball) Object.assign(f.ball, {
    x: x - 1.9, y: f.pilot.feet[0].y, z: z + suv.loadHeight + ballRadius, place: 'ground', bounces: 0, spin: 0,
  })
}

export const homecomingSeconds = 5.8

export function openTailgate(f: WorkingFlight, dt: number) {
  const d = f.truck, b = f.ball, dog = f.pepper
  const t = f.homecoming = (f.homecoming ?? 0) + dt
  f.time += dt
  if (d.cargoHandle) {
    d.cargoHandle.time = Math.max(0, t - .78)
    if (d.cargoHandle.time >= .96) {
      d.cargoHandle = null
      d.cargoOpen = true
    }
  }
  if (b) {
    // A short roll across the deck, then two diminishing bounces.
    const roll = Math.max(0, t - 1.43)
    const falling = Math.max(0, roll - .32)
    const hit = Math.sqrt(2 * suv.loadHeight / 9.81)
    const first = hit * 2 * .43, second = first * .43
    b.bounces = falling < hit ? 0 : falling < hit + first ? 1 : 2
    b.place = falling > 0 && falling < hit + first + second ? 'flying' : 'ground'
    const elapsed = falling - hit - (b.bounces === 2 ? first : 0)
    const height = b.bounces ? 4.905 * elapsed * ((b.bounces === 1 ? first : second) - elapsed) :
      suv.loadHeight - 4.905 * falling * falling
    const run = Math.min(1, roll / 1.53)
    const travel = .891 * (1 - (1 - run) ** 1.46)
    b.x = d.x - 1.9 - travel
    b.z = d.z + ballRadius + Math.max(0, height)
    b.spin = -travel / ballRadius
  }
  if (dog && b) {
    const look = ease((t - 3.42) / .58)
    const target = look > .5 ? f.pilot : b
    attention(dog, dt, Math.atan2(target.y - dog.y, target.x - dog.x) - dog.yaw,
      .18 + .82 * ease((t - 1.7) / .16), .23 - .94 * ease((t - 1.8) / .34) + 1.71 * look)
  }
  return t >= homecomingSeconds
}
