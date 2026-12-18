import {
  createCivilianBody,
  stepCivilianVehicles,
  civilianSettled,
  civilianCover,
  vehicleWorld,
} from '../civilianVehicles.ts'
import type { CivilianVehicle, ContactVehicle } from '../civilianVehicles'
import type { Operation, Route } from './operation'
import { angleDelta, clamp, distance } from '../navigation.ts'
import { level, eastGate } from './region.ts'
import type { Region, Structure } from './region'
import type { Vector2 } from '../types'

export const tankMass = 12
type Pose = Vector2 & { angle: number }
type BusAt = (route: Route, travel: number) => Pose
type Mobile = { body: CivilianVehicle; model: Structure; index: number }
export function trafficBody(b: Structure, i: number) {
  const rail = ['diesel', 'hopper', 'tanker', 'boxcar'].includes(b.kind)
  const car = createCivilianBody({
    ...b,
    blockId: b.kind,
    tone: i,
    direction: 'north',
    kind: b.kind === 'ambulance' || b.kind === 'mobile' ? 'truck' : 'car',
    condition: b.kind === 'wreck' ? 'burned' : b.kind === 'ambulance' ? 'aid' : 'abandoned',
  })
  car.angle += b.angle ?? 0
  if (rail) {
    car.mass = b.kind === 'diesel' ? 45 : 25
    car.inertia = Infinity
  }
  return car
}

function trafficWorld(region: Region, gateOpen: () => boolean) {
  const { width, height } = level
  const shore = region.banks[0]
  const walls = [
    ...region.blocks,
    ...region.banks,
    eastGate,
    { x: -100, y: 0, width: 100, height },
    { x: 0, y: -100, width, height: 100 },
    { x: 0, y: height, width, height: 100 },
  ]
  // The shore blocks ordinary vehicles. The two coaches board by the ramp.
  return vehicleWorld(
    walls,
    (p) => region.sample(p).roughness,
    (car, wall) =>
      wall === eastGate
        ? gateOpen()
        : wall === shore && car.prop.kind === 'bus' && Math.abs(car.pos.y - level.sites.terminal[1]) < 44,
  )
}

export function createTraffic(region: Region, progress: Operation['progress'], at: BusAt) {
  const models: Mobile[] = region.vehicles.map((model, index) => ({ model, index, body: trafficBody(model, index) }))
  const buses = [0, level.convoy.spacing]
    .map((gap, index) => {
      const p = at(progress.route ?? 'central', progress.convoy - gap)
      const car = createCivilianBody({
        x: p.x - 31,
        y: p.y - 12,
        width: 62,
        height: 24,
        blockId: 'convoy',
        kind: 'bus',
        direction: 'east',
        tone: 0,
        condition: 'aid',
      })
      car.angle = p.angle
      return { ...car, gap, index }
    })
    .filter((bus) => progress.busHealth[bus.index] > 0)
  const trains = level.railway.sidings.map(({ x, y, stock }) =>
    models
      .filter((m) => m.model.x === x - 15 && m.model.y >= y && m.model.y < y + stock.length * 116)
      .map((m) => m.body),
  )
  const cars = [...models.map((m) => m.body), ...buses]
  return { models, buses, trains, cars, world: trafficWorld(region, () => progress.route === 'east') }
}
export type Traffic = ReturnType<typeof createTraffic>

// Parked coaches coast on impact. Once dispatched the drivers steer back to
// the route, with bounded catch-up speed so an obstruction cannot teleport them.
function driveBus(bus: CivilianVehicle, target: Pose, dt: number) {
  const error = angleDelta(target.angle, bus.angle)
  bus.spin += (clamp(error * 13, -4, 4) - bus.spin) * Math.min(1, dt * 17)
  const d = distance(bus.pos, target)
  const scale = Math.min(13, 245 / Math.max(1, d))
  const gain = Math.min(1, dt * 22)
  bus.vel.x += ((target.x - bus.pos.x) * scale - bus.vel.x) * gain
  bus.vel.y += ((target.y - bus.pos.y) * scale - bus.vel.y) * gain
}

// Coupled stock shares longitudinal momentum. Brake travel is bounded so a
// side impact cannot knock a wagon into a neighboring siding or off its rails.
function constrainRails(train: CivilianVehicle[]) {
  let mass = 0,
    momentum = 0,
    shift = 0
  for (const car of train) {
    mass += car.mass
    momentum += car.mass * car.vel.y
    shift += (car.pos.y - car.prop.y - car.length / 2) * car.mass
  }
  const delta = clamp(shift / mass, -16, 16)
  for (const car of train) {
    car.pos.x = car.prop.x + car.width / 2
    car.pos.y = car.prop.y + car.length / 2 + delta
    car.vel.x = 0
    car.vel.y = Math.abs(delta) >= 16 || Math.abs(momentum / mass) < 0.06 ? 0 : momentum / mass
    car.spin = 0
    car.angle = -Math.PI / 2
  }
}

export function stepTraffic(s: Operation, dt: number, at: BusAt) {
  const { cars, buses, world, trains } = s.traffic
  const p = s.progress
  if (p.route)
    for (const bus of buses) {
      const target = at(p.route, p.convoy - bus.gap)
      // Leave room for a jeep waiting in the middle of the loading ramp.
      const j = s.jeep.pos
      if (target.x > 8540 && target.y === level.sites.terminal[1] && Math.abs(j.y - target.y) < 26) {
        const blend = clamp((155 - Math.abs(j.x - target.x)) / 78, 0, 1)
        target.y += (j.y > target.y ? -1 : 1) * 26 * blend
      }
      driveBus(bus, target, dt)
    }
  const actors: ContactVehicle[] = [
    {
      pos: s.jeep.pos,
      vel: s.jeep.vel,
      radius: 12,
      mass: 1,
      onContact: (car, speed) => {
        if (speed > 36 && s.bump <= 0) {
          s.bump = 0.34
          s.impactMaterial = 'metal'
          s.impactStrength = clamp(speed / 125, 0.22, 1)
          s.cues.push('bump')
          car.hit = 0.2
        }
      },
    },
  ]
  for (const t of s.tanks) if (t.state === 'active') actors.push({ pos: t.pos, vel: t.vel, radius: 23, mass: tankMass })
  // Dormant parking rows never pay for pairwise tests across the region.
  // Wake neighbors too so a shunt can propagate along the row.
  const active = cars.filter(
    (car) =>
      !civilianSettled(car) ||
      actors.some((a) => Math.abs(a.pos.x - car.pos.x) < 100 && Math.abs(a.pos.y - car.pos.y) < 100),
  )
  if (!active.length) return
  const nearby = cars.filter((car) =>
    active.some((a) => Math.abs(a.pos.x - car.pos.x) < 140 && Math.abs(a.pos.y - car.pos.y) < 140),
  )
  stepCivilianVehicles(nearby, world, dt, actors)
  for (const train of trains) constrainRails(train)
}
export function trafficCover(s: Operation, target: { pos: Vector2 } = s.jeep) {
  const p = target.pos
  return s.civilianVehicles
    .filter((car) => car !== target && Math.abs(car.pos.x - p.x) < 720 && Math.abs(car.pos.y - p.y) < 720)
    .map(civilianCover)
}
