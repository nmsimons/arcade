import type { Flight } from './flight.ts'
import type { Journey } from './errands.ts'
import { ease } from './gait.ts'

// Dale's island runs parallel to Main Street. Cars can come off the
// workshop drive, pass either side of the island and leave to the east.
export const island = { x: 399.5, y: 128.5, w: 4.42, d: 0.61, h: 0.135 }
export const paving = { x: island.x, y: 129, w: 7, d: 4.9 }
export const pumpRoof = {
  x: island.x,
  front: island.y - 3.88,
  direction: 1,
  width: 10.16,
  depth: 7.76,
  back: 4.53,
  lip: 4.53,
  clearance: 3.83,
  postY: island.y,
  posts: [island.x - 3.17, island.x + 3.17],
}
export const pumps = [
  { x: island.x - 1.86, y: island.y, label: 'GAS', paint: 0xc63621 },
  { x: island.x + 1.86, y: island.y, label: 'DIESEL', paint: 0x167469 },
]
export type CustomerCar = 'market' | 'tools'
export const pumpFor = (id: CustomerCar) => pumps[id === 'market' ? 0 : 1]
// Line up the left rear filler with the holster. Leave a full door
// swing between the body and the kerb on the south side of the island.
export const standAtPump = (id: CustomerCar) => ({ x: pumpFor(id).x + 1.81, y: island.y + 2.74, c: 1, s: 0 })
export const fuelCap = { x: -1.43, y: -0.916, z: 0.814 }
export const air = { x: island.x - 3.91, y: island.y, w: 0.24, d: 0.21, h: 1.37 }
export const bin = { x: island.x + 3.91, y: island.y, w: 0.274, d: 0.274, h: 0.95 }
export const forecourtSolids = [
  ...[island, air, bin].map((b) => ({ ...b, deck: true })),
  ...pumps.map(({ x, y }) => ({ x, y, w: 0.445, d: 0.305, h: 1.99, deck: true })),
  ...pumpRoof.posts.map((x) => ({ x, y: island.y, w: 0.15, d: 0.15, h: pumpRoof.clearance, pillar: true })),
  {
    x: island.x,
    y: island.y,
    w: pumpRoof.width / 2,
    d: pumpRoof.depth / 2,
    h: pumpRoof.lip,
    canopy: true,
    driveThrough: true,
  },
]

// Allow a moment to seat the spout and another to withdraw it. The
// meter and the sound use the same start and cut-off.
export function delivery(j: Journey) {
  const seconds = Math.max(0, j.elapsed - 0.82)
  const fraction = Math.min(1, seconds / (j.duration - 1.64))
  return { seconds, fraction }
}

// The hose, right wrist and spinning number wheels follow the same
// stop clock. Walking between the two marks keeps the nozzle in hand.
export function fuelHandle(id: CustomerCar, a?: Flight['staff'][number]) {
  const p = pumpFor(id),
    j = a?.trip
  const stage = j?.path[j.next - 1].nozzle
  const dock = { x: p.x + 0.514, y: p.y + 0.294, z: 1.144, yaw: -Math.PI / 2 }
  const total = id === 'market' ? 28.2 : 41.6
  if (!a || !j || !stage || j.aside) {
    // The wheels stay on the sale as the driver puts the nozzle back,
    // gets in and pulls away.
    const done = j?.fuel === id && j.path.some((stop, i) => stop.nozzle === 'replace' && i < j.next - 1)
    return { ...dock, grip: 0, connected: 0, litres: done ? total : 0 }
  }
  const filling = stage === 'fill'
  const time = stage === 'lift' ? j.elapsed : j.wait
  const grip = filling ? 1 : ease((time - 0.22) / 0.5)
  const held = filling ? 1 : ease((time - 0.77) / 0.67)
  const connected = filling ? ease((j.elapsed - 0.14) / 0.63) * ease((j.wait - 0.14) / 0.63) : 0
  const car = standAtPump(id)
  const c = Math.cos(a.yaw),
    s = Math.sin(a.yaw)
  const blend = (rest: number, hand: number, cap: number) =>
    rest * (1 - held) + held * (hand * (1 - connected) + cap * connected)
  const flow = filling ? delivery(j).fraction : Number(stage === 'replace')
  return {
    x: blend(dock.x, a.x + 0.337 * c - 0.318 * s, car.x + fuelCap.x),
    y: blend(dock.y, a.y + 0.337 * s + 0.318 * c, car.y + fuelCap.y - 0.317),
    z: blend(dock.z, a.z + 1.105, fuelCap.z + 0.134) + 0.09 * Math.sin(held * Math.PI),
    yaw: Math.atan2(blend(-1, s, 1), blend(0, c, 0)),
    grip,
    connected,
    litres: total * flow,
  }
}
