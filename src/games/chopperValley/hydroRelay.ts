import { openWalk } from './commute.ts'
import { stations } from './destinations.ts'
import { pause, trail, type Point } from './errands.ts'
import type { Flight } from './flight.ts'
import { bays } from './motorPool.ts'
import { liftedAt, pickDuration } from './supplies.ts'
import { clearBends, landingLane } from './footTraffic.ts'

// Ken turns to face the handles before bending. Allow a little longer
// at the truck to get both hands clear of the case before walking away.
export const relayLift = { start: .56, contact: liftedAt, duration: pickDuration }
export const relayLoad = { start: .46, contact: 1.05, duration: 1.46 }
export const hydroTruck = (f: Flight) => f.parking.cars.find(c => c.id === 'hydro')!

// The tailgate and driver's step are fixed stops. A collision can push
// the truck out of reach before Ken gets there.
export function truckAtBay(f: Flight) {
  const car = hydroTruck(f), bay = bays[car.index]
  return Math.hypot(car.x - bay.x, car.y - bay.y) < .1 && car.c < -.999 && !car.speed
}

// Give the carrier a walk around the person who just put the case down.
// Save the chosen bends on the two stops so a reload can't move the case
// or change the side Ken has already chosen.
export function collectRelay(f: Flight, ken: Flight['staff'][number], stops: Point[]) {
  const { pilot, truck, kit } = f
  const bay = stops[0]
  if (typeof f.day?.hydroDeparture !== 'number' || kit.freight !== 'relay' || !kit.delivered ||
      bay?.destination !== stations.hydroBay.name || stops[1]?.via !== 'hydro') return
  const bo = f.staff.find(a => a.profile.id === 'bo')
  const corners: Point[] = []
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6
    corners.push(trail(pilot.x + 1.22 * Math.cos(angle), pilot.y + 1.22 * Math.sin(angle)))
  }
  // The end posts can screen a case set right against the wall.
  corners.push(trail(-660.95, 55.7), trail(-655.05, 55.7))
  // A case left beside the SUV may require going around its bumper.
  if (Math.hypot(truck.x - kit.x, truck.y - kit.y) < 12) {
    for (const u of [-3.15, 0, 3.15]) for (const v of [-1.87, 1.87])
      corners.push(trail(truck.x + u * truck.c - v * truck.s, truck.y + u * truck.s + v * truck.c))
  }
  // Across the apron between the parked SUV and Bo's work at the wheel.
  corners.push(trail(-657.6, 61.42), trail(-655.09, 61.42), trail(-655.09, 62.58))
  // If the case is against a post or bumper, approach it sideways
  // using the same personal space as a handoff in a narrow doorway.
  let close = false
  function open(a: Point, b: Point) {
    // A pilot can finish the drop beside Ken. As in the stride check,
    // let him walk out of their space without coming any closer.
    const gap = Math.hypot(a.x - pilot.x, a.y - pilot.y)
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / .17)
    for (let i = 1; i <= n; i++) {
      const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n
      const near = close && Math.hypot(x - kit.x, y - kit.y) < 1.25
      if (Math.hypot(x - pilot.x, y - pilot.y) < Math.min(gap, near ? .715 : .965) ||
          (bo && Math.hypot(x - bo.x, y - bo.y) < .84) || landingLane(f, x, y)) return false
      const dx = x - truck.x, dy = y - truck.y
      if (Math.abs(dx * truck.c + dy * truck.s) < (near ? 2.52 : 2.97) &&
          Math.abs(dy * truck.c - dx * truck.s) < (near ? 1.31 : 1.7)) return false
    }
    return openWalk(a, b, f.parking)
  }
  const start = trail(ken.x, ken.y)
  const facing = Math.atan2(pilot.y - kit.y, pilot.x - kit.x)
  // Prefer a comfortable grip, but try the other side if a bumper
  // would force Ken to walk the full length of the SUV and back.
  const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
  const direct = distance(start, kit) + distance(kit, bay)
  let best: { pickup: Point; carry: Point[]; length: number } | undefined
  for (const offset of [-.74, .74, -.38, .38, 0, -1.18, 1.18, -1.57, 1.57, -.83, .83]) {
    close = Math.abs(offset) > .8
    const yaw = facing + offset
    const here = trail(kit.x - .59 * Math.cos(yaw), kit.y - .59 * Math.sin(yaw))
    if (Math.abs(here.z - kit.z) > .1) continue
    const approach = clearBends([start, here, ...corners], open)
    if (!approach) continue
    const carry = clearBends([here, bay, start, ...corners], open)
    if (!carry) continue
    const path = [start, ...approach, here, ...carry, bay]
    const length = path.reduce((d, p, i) => i ? d + distance(path[i - 1], p) : 0, 0)
    if (best && best.length <= length) continue
    const pickup = pause(here, 'Picking up the relay', relayLift.start + relayLift.duration, yaw, 'rest')
    pickup.relay = { action: 'lift', bends: approach }
    best = { pickup, carry, length }
    if (length < direct + 3) break
  }
  if (best) {
    bay.relay = { action: 'load', bends: best.carry }
    bay.wait = Math.max(bay.wait ?? 0, relayLoad.start + relayLoad.duration)
    stops.unshift(best.pickup)
    return
  }
  // The pilot may have parked across the tailgate itself. Don't fall
  // through to the original drive without a way to load the case.
  stops.splice(0, stops.length, pause(start, 'Waiting for a clear path', Infinity, ken.yaw, 'rest'))
}
