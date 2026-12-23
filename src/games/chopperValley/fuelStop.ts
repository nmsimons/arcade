import { commute, roundTurns } from './commute.ts'
import { pause, street, type Point } from './errands.ts'
import { pumpFor, standAtPump, type CustomerCar } from './fillingStation.ts'
import { bays } from './motorPool.ts'
import type { Flight } from './flight.ts'
import { centre } from './townPaving.ts'

const bay = (id: CustomerCar) => bays.find((b) => b.id === id)!

export function stillAtPump(f: Flight, id: CustomerCar) {
  const car = f.parking.cars.find((c) => c.id === id),
    spot = standAtPump(id)
  return (
    car &&
    !car.speed &&
    !car.slide &&
    !car.spin &&
    Math.abs(car.s) < 0.01 &&
    Math.hypot(car.x - spot.x, car.y - spot.y) < 0.03
  )
}

// The forward left hinge opens out in front of the driver. This is
// the end of the step in drawVisit, just behind its sweep.
export function carStep({ x, y, c, s }: { x: number; y: number; c: number; s: number }) {
  return { x: x - 0.597 * c + 1.419 * s, y: y - 0.597 * s - 1.419 * c }
}

export function fuelPath(work: Point, id: CustomerCar) {
  const pump = pumpFor(id),
    south = Math.PI / 2
  const cab = (spot: ReturnType<typeof carStep>): Point => ({ ...street(spot.x, spot.y), cab: id })
  const shopDoor = { ...cab(carStep({ ...bay(id), s: 0 })), face: -south }
  const pumpDoor = { ...cab(carStep(standAtPump(id))), face: south }
  const walk = roundTurns(commute(work, shopDoor))
  const handle = street(pump.x + 0.321, pump.y + 0.884)
  const tank = street(pump.x + 0.694, pump.y + 1.23)
  return [
    { ...work, wait: 0.6 },
    ...walk.slice(1, -1),
    shopDoor,
    pumpDoor,
    { ...pause(handle, 'Taking the nozzle', 1.85, -south, 'work'), nozzle: 'lift' },
    {
      ...pause(tank, `Filling up with ${pump.label.toLowerCase()}`, id === 'market' ? 12 : 16, south, 'work'),
      nozzle: 'fill',
    },
    { ...pause(handle, 'Returning the nozzle', 1.85, -south, 'work'), nozzle: 'replace' },
    pumpDoor,
    shopDoor,
    ...walk.slice(0, -1).reverse(),
  ] satisfies Point[]
}

// Leave a parallel bay nose first, turn onto the eastbound lane and
// follow its surveyed bend. Return via the eastern exit, never by
// reversing back through the workshop drive.
export function fuelRoute(id: CustomerCar, outbound: boolean) {
  const shop = bay(id),
    stop = standAtPump(id)
  const start = outbound ? shop : stop
  const points = [{ x: start.x, y: start.y }]
  function add(x: number, y: number) {
    points.push({ x, y })
  }
  function turn(ax: number, ay: number, bx: number, by: number, x: number, y: number) {
    const a = points.at(-1)!
    for (let i = 1; i <= 48; i++) {
      const t = i / 48,
        u = 1 - t
      add(
        u ** 3 * a.x + 3 * u * u * t * ax + 3 * u * t * t * bx + t ** 3 * x,
        u ** 3 * a.y + 3 * u * u * t * ay + 3 * u * t * t * by + t ** 3 * y,
      )
    }
  }
  const lane = 1.47
  if (outbound) {
    const x = shop.x - 3.58,
      y = (shop.y + 121 + lane) / 2
    turn(x, shop.y, x - 3.2, y - 2.54, x - 3.2, y)
    turn(x - 3.2, y + 2.54, x - 0.83, 121 + lane, x + 1.74, 121 + lane)
    for (let u = shop.x; u <= 381; u++) add(u, centre(u) + lane)
    turn(387, centre(381) + lane + 0.13, 388, stop.y, 396, stop.y)
    add(stop.x, stop.y)
  } else {
    add(405, stop.y)
    turn(413.25, stop.y, 413.25, centre(405) - lane, 405, centre(405) - lane)
    for (let u = 404; u >= shop.x + 14; u--) add(u, centre(u) - lane)
    turn(shop.x + 7.1, 121 - lane, shop.x + 6.9, shop.y, shop.x, shop.y)
  }
  return points
}
