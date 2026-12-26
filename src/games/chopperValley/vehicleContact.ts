import { overCargo } from './tether.ts'
import { boundary, east, west, bridge, ground, nearbyTrees, obstruction } from './valley.ts'
import { underPortal } from './blackwood.ts'
import { upstream, dam } from './lake.ts'
import { cattleHeight } from './wildlife.ts'
import type { Flight } from './flight.ts'
import type { Parked } from './parking.ts'
import type { Vehicle } from './traffic.ts'
import type { pickup } from './pickup.ts'

type Truck = ReturnType<typeof pickup>
type Body = Pick<Truck, 'x' | 'y' | 's' | 'c' | 'speed' | 'slide' | 'spin' | 'pitchRate' | 'rollRate'>
const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v))

// Fixed scenery is shared by the driving and skid sweeps. Other road
// vehicles exchange impulses separately at their oriented hulls. A null
// flight checks permanent obstructions only when restoring a parked truck.
export function vehicleBlocker(f: Flight | null, x: number, y: number, z: number, onBank?: boolean) {
  const floor = underPortal(x, y) ? 0 : ground(x, y)
  // Bumpers reach the break of the bank before the leading axle.
  const bank = onBank !== undefined && (onBank || floor < 0 || (upstream(x) && floor <= dam.pool + 1))
  if (x < west + 1 || x > east - 1 || Math.abs(y) > boundary - 1 || Math.abs(floor - z) > (bank ? .91 : .36) ||
      (!bank && (floor < 0 || (upstream(x) && floor <= dam.pool))))
    return 'terrain'
  const load = f?.cargo ?? f?.stagedCargo
  if (load && load.z < z + 1.85 && overCargo(load, x, y, 0.32)) return 'scenery'
  // Both height queries use zero for empty space, even below the bank.
  const sill = Math.max(0, z + .19)
  if (obstruction(x, y, 0.32, null, f?.parking.upgrades) > sill || (f && cattleHeight(f.wildlife, x, y, 0.36) > sill))
    return 'scenery'
  if (
    Math.abs(y - bridge.y) < bridge.length / 2 + 0.55 &&
    Math.abs(x - bridge.x) > bridge.width / 2 - 0.4 &&
    Math.abs(x - bridge.x) < bridge.width / 2 + 0.35
  )
    return 'scenery'
  if (f) {
    const dx = x - f.x,
      dy = y - f.y,
      c = Math.cos(f.yaw),
      s = Math.sin(f.yaw)
    const along = dx * c + dy * s
    if (f.z - z < 2.1 && along > -7.5 && along < 3.25 && Math.abs(dy * c - dx * s) < (along < -2.3 ? 1 : 1.64)) return 'helicopter'
  }
  for (const t of nearbyTrees(x, y)) if ((x - t.x) ** 2 + (y - t.y) ** 2 < 0.76 ** 2) return 'scenery'
}

export function free(f: Flight, x: number, y: number, z: number) {
  return !vehicleBlocker(f, x, y, z)
}

function extent(body: Body, x: number, y: number, l: number, w: number) {
  return l * Math.abs(x * body.c + y * body.s) + w * Math.abs(x * body.s - y * body.c)
}

// Four separating axes of the two oriented bodies. A parking probe must
// not deliver an impulse to either vehicle.
export function overlap(d: Truck | Parked | Vehicle, car: Vehicle | Parked) {
  if (Math.abs(d.z - car.z) > 1.6) return
  const dx = car.x - d.x,
    dy = car.y - d.y
  const half = 'length' in d ? d.length * 0.5 : 2.16
  const width = 'width' in d ? d.width : 'kind' in d ? (half > 4 ? 1.14 : half > 2 ? 1.03 : 0.9) : 0.95
  const l = car.length * 0.5,
    w = 'width' in car ? car.width : l > 4 ? 1.14 : l > 2 ? 1.03 : 0.9
  if (dx * dx + dy * dy > (l + half + 1) ** 2) return
  let gap = Infinity,
    nx = 0,
    ny = 0
  function axis(x: number, y: number) {
    const distance = dx * x + dy * y
    const overlap = extent(d, x, y, half, width) + extent(car, x, y, l, w) - Math.abs(distance)
    if (overlap < gap) {
      gap = overlap
      const sign = distance < 0 ? -1 : 1
      nx = sign * x
      ny = sign * y
    }
    return overlap > 0
  }
  if (!axis(d.c, d.s) || !axis(-d.s, d.c) || !axis(car.c, car.s) || !axis(-car.s, car.c)) return
  return { dx, dy, half, width, l, w, nx, ny, gap }
}

// The midpoint of the overlapping faces gives a central hit no torque
// and a corner hit leverage.
export function contact(d: Truck | Parked | Vehicle, car: Vehicle | Parked) {
  const hit = overlap(d, car)
  if (!hit) return
  const { dx, dy, half, width, l, w, nx, ny, gap } = hit
  const a = extent(d, -ny, nx, half, width),
    b = extent(car, -ny, nx, l, w)
  const offset = dy * nx - dx * ny
  const centre = (Math.max(-a, offset - b) + Math.min(a, offset + b)) * 0.5
  // Mass relative to the pickup. The tall coach and loaded log truck
  // resist both acceleration and yaw much more than a saloon.
  const weightOf = (body: Truck | Parked | Vehicle) =>
    'mass' in body
      ? body.mass
      : !('kind' in body)
        ? 1
        : body.kind === 'bus'
          ? 5.6
          : body.kind === 'timber'
            ? 8
            : body.kind === 'ambulance'
              ? 1.85
              : 0.77
  const mass = weightOf(car),
    weight = weightOf(d)
  function patch(body: Body, arm: number, weight: number, inertia: number) {
    const fx = nx * body.c + ny * body.s,
      fy = ny * body.c - nx * body.s
    const velocity = fx * body.speed + fy * body.slide - arm * body.spin
    return {
      velocity,
      inverse: (1 + (arm * arm) / inertia) / weight,
      apply(impulse: number, held = false) {
        const kick = impulse / weight
        if (!held) {
          body.speed += kick * fx
          body.slide += kick * fy
          body.spin = clamp(body.spin - (kick * arm) / inertia, 1.9)
        }
        body.pitchRate += clamp(kick * fx * 0.157, 1.55)
        body.rollRate += clamp(kick * fy * 0.17, 1.43)
      },
    }
  }
  const truck = patch(d, centre, weight, 'length' in d ? (half * half + width * width) * 0.37 : 2.1)
  const other = patch(car, centre - offset, mass, (l * l + w * w) * 0.37)
  const closing = truck.velocity - other.velocity
  const bounce = clamp(Math.max(0, closing - 1) * 0.15, 2.25)
  const impulse = (closing + bounce) / (truck.inverse + other.inverse)
  // A braked tyre resists a nudge, but once sliding it cannot supply
  // another breakaway impulse every tick. Base grip on the velocity
  // change the hit would give the parked body, including its mass.
  const held = 'index' in car && !car.speed && !car.spin && !car.slide && impulse < 1.4 * mass
  if (closing > 0) {
    const kick = held ? (closing + bounce) / truck.inverse : impulse
    truck.apply(-kick)
    other.apply(kick, held)
    if (closing > 1.2 && 'kind' in car) car.recovery = 0.42
    if (closing > 1.2 && 'kind' in d) d.recovery = 0.42
  }
  return { nx, ny, gap, split: held ? 1 : mass / (weight + mass), closing }
}
