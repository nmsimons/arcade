import { zebra, usingZebra } from './townPaving.ts'
import { onStreet } from './roadSurface.ts'
import { trafficWait, visit, visitDuration } from './boarding.ts'
import { chassis, createDrive, drive, resistance, steeringLock, type RoadKind } from './driving.ts'
import { bridge, creek, ground, lanes, track, turnouts } from './valley.ts'

// Half-metre stations let drivers measure braking distances, look ahead
// through corners and keep a gap to the next vehicle along their lane.
function circuit(points: number[][]) {
  for (let i = 0; i < 3; i++) {
    points = points.flatMap(([x, y], j) => {
      const [u, v] = points[(j + 1) % points.length]
      return [
        [x * 0.75 + u * 0.25, y * 0.75 + v * 0.25],
        [x * 0.25 + u * 0.75, y * 0.25 + v * 0.75],
      ]
    })
  }
  const path: number[][] = []
  let distance = 0
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i],
      [u, v] = points[(i + 1) % points.length]
    const length = Math.hypot(u - x, v - y)
    while (distance < length) {
      path.push([x + ((u - x) * distance) / length, y + ((v - y) * distance) / length])
      distance += 0.5
    }
    distance -= length
  }
  return path
}
function shuttle(points: number[][], offset: number, start: number[][] = [], end: number[][] = []) {
  const sides = points.map(([x, y], i) => {
    const [a, b] = points[Math.max(0, i - 1)],
      [u, v] = points[Math.min(points.length - 1, i + 1)]
    const scale = offset / Math.hypot(u - a, v - b)
    return [
      [x + (b - v) * scale, y + (u - a) * scale],
      [x - (b - v) * scale, y - (u - a) * scale],
    ]
  })
  return circuit([...sides.map((p) => p[0]), ...end, ...sides.reverse().map((p) => p[1]), ...start])
}
// Two continuous lanes around the block. The bus takes the tighter
// inside line, with room for its rear axle to cut across each corner.
function townLane(x0: number, x1: number, y0: number, y1: number, reverse: boolean) {
  const points = [
    [x0, y0],
    [x0 + 8, y0],
    [x1 - 10, y0],
    [x1, y0],
    [x1, y0 + 11],
    [x1, y1 - (reverse ? 14 : 8)],
    [x1, y1],
    [x1 - (reverse ? 14 : 8), y1],
    [x0 + (reverse ? 14 : 8), y1],
    [x0, y1],
    [x0, y1 - (reverse ? 14 : 8)],
    [x0, y0 + 8],
  ]
  return circuit(reverse ? points.reverse() : points)
}
const town = townLane(283.44, 408.56, 122.52, 161.6, false)
const outbound = townLane(279.15, 412.85, 118.44, 166.1, true)
const trunk = shuttle(
  Array.from({ length: 151 }, (_, i) => [track(i * 6 - 450), i * 6 - 450]),
  1.35,
  turnouts[0],
  turnouts[1],
)
const west = shuttle(
  [...lanes[3].filter(([x]) => x < 0), ...lanes[9].slice(1), ...lanes[10].slice(1).filter(([x]) => x > -604)],
  1.18,
  turnouts[2],
  turnouts[3],
)
const east = shuttle(
  lanes[11].filter(([x]) => x >= 109 && x <= 249),
  1.35,
  turnouts[4],
  turnouts[5],
)
const launches = (start: number, end: number) =>
  shuttle(
    Array.from({ length: 1 + Math.floor((end - start) / 4) }, (_, i) => [
      start + i * 4,
      creek(start + i * 4),
    ]),
    2.5,
  )
const upper = launches(-683, -7),
  lower = launches(41, 612)
const routes = [
  { path: town, start: 11, speed: 7, kind: 'bus' },
  { path: town, start: 69, speed: 7, kind: 'sedan' },
  { path: town, start: 118, speed: 7, kind: 'ambulance' },
  { path: town, start: 205, speed: 7, kind: 'car' },
  { path: town, start: 262, speed: 7, kind: 'sedan' },
  { path: trunk, start: 47, speed: 9, kind: 'sedan' },
  { path: trunk, start: 406, speed: 9, kind: 'timber' },
  { path: trunk, start: 770, speed: 9, kind: 'car' },
  { path: trunk, start: 1155, speed: 9, kind: 'timber' },
  { path: trunk, start: 1420, speed: 9, kind: 'car' },
  { path: trunk, start: 1730, speed: 9, kind: 'sedan' },
  { path: west, start: 32, speed: 8, kind: 'ambulance' },
  { path: west, start: 326, speed: 8, kind: 'sedan' },
  { path: west, start: 803, speed: 8, kind: 'car' },
  { path: east, start: 38, speed: 10.5, kind: 'sedan' },
  { path: east, start: 227, speed: 10.5, kind: 'car' },
  { path: outbound, start: 29, speed: 6.6, kind: 'sedan' },
  { path: outbound, start: 123, speed: 8.2, kind: 'car' },
  { path: outbound, start: 195, speed: 7.5, kind: 'sedan' },
  { path: outbound, start: 281, speed: 7.9, kind: 'car' },
  { path: upper, start: 688, speed: 6, kind: 'launch' },
  { path: lower, start: 234, speed: 6, kind: 'launch' },
] as const
// Entries on a circuit are ordered by their initial distance along it.
const leaders = routes.map(({ path }, i) =>
  routes[i + 1]?.path === path ? i + 1 : routes.findIndex((route) => route.path === path),
)

// Estimate curvature across seven metres to suppress survey noise. A
// backward pass carries the braking requirement upstream of each corner.
function cornerSpeeds(path: number[][]) {
  const n = path.length
  const speeds = path.map(([x, y], i) => {
    const [a, b] = path[(i + n - 7) % n],
      [u, v] = path[(i + 7) % n]
    const cross = Math.abs((x - a) * (v - y) - (y - b) * (u - x))
    const radius =
      (Math.hypot(x - a, y - b) * Math.hypot(u - x, v - y) * Math.hypot(u - a, v - b)) /
      Math.max(0.0001, 2 * cross)
    return Math.min(144, 2.7 * radius)
  })
  // v² = u² + 2as, with samples half a metre apart. Include the seam.
  for (let i = 2 * n - 1; i >= 0; i--) speeds[i % n] = Math.min(speeds[i % n], speeds[(i + 1) % n] + 2.55)
  // A little spatial filtering keeps the foot off the brake between
  // neighbouring survey samples of the same bend.
  return speeds.map((v, i) =>
    Math.sqrt(
      (speeds[(i + n - 2) % n] +
        2 * speeds[(i + n - 1) % n] +
        3 * v +
        2 * speeds[(i + 1) % n] +
        speeds[(i + 2) % n]) /
        9,
    ),
  )
}
const corners = new Map([town, outbound, trunk, west, east].map((path) => [path, cornerSpeeds(path)]))
export type Vehicle = ReturnType<typeof createDrive> & {
  kind: (typeof routes)[number]['kind']
  z: number
  dirt: boolean
  slope: number
  lift: number
  recovery: number
  station: number
  pace: number
  door: number
  waiting: number
  signal: number
  length: number
  height: number
}
type World = {
  parking?: import('./parking.ts').Parking
  staff?: { crossing: boolean; along: number }[]
  truck?: { x: number; y: number; z: number; c: number; s: number; speed: number; side?: number }
  pilot?: { mode: string; x: number; y: number; z: number }
  time: number
  traffic: Vehicle[]
  x: number
  y: number
  z: number
  vz?: number
}
export function createTraffic() {
  const traffic: Vehicle[] = routes.map(({ kind }) => ({
    ...createDrive(),
    kind,
    z: 0,
    dirt: false,
    slope: 0,
    lift: 0,
    recovery: 0,
    station: 0,
    pace: 1,
    door: 0,
    waiting: 0,
    signal: 0,
    length:
      kind === 'bus' ? 9 : kind === 'timber' ? 7 : kind === 'launch' ? 4.6 : kind === 'ambulance' ? 5.8 : 4,
    height:
      kind === 'bus'
        ? 3.25
        : kind === 'timber' || kind === 'ambulance'
          ? 2.65
          : kind === 'launch'
            ? 2.18
            : 1.65,
  }))
  updateTraffic({ time: 0, traffic, x: 0, y: 0, z: 0 }, 0)
  return traffic
}
// Direct placement for the initial survey, time seeks and the river launches.
function place(car: Vehicle, path: number[][], station: number) {
  car.station = station % path.length
  const i = Math.floor(car.station),
    t = car.station - i
  const [x, y] = path[i],
    [u, v] = path[(i + 1) % path.length]
  const [a, b] = path[(i + path.length - 3) % path.length],
    [l, r] = path[(i + 3) % path.length]
  const scale = 1 / Math.hypot(l - a, r - b)
  car.x = x + (u - x) * t
  car.y = y + (v - y) * t
  car.c = (l - a) * scale
  car.s = (r - b) * scale
}

// Project onto the local lane only. A global nearest point could send a
// driver down the opposite carriageway at the mouth of a turning head.
function locate(car: Vehicle, path: number[][]) {
  const n = path.length
  let best = Infinity,
    at = car.station
  for (let i = Math.floor(car.station) - 1; i <= Math.floor(car.station) + 2; i++) {
    const [x, y] = path[(i + n) % n],
      [u, v] = path[(i + n + 1) % n]
    const dx = car.x - x,
      dy = car.y - y
    const t = Math.min(1, Math.max(0, (dx * (u - x) + dy * (v - y)) / ((u - x) ** 2 + (v - y) ** 2)))
    const error = (dx - (u - x) * t) ** 2 + (dy - (v - y) * t) ** 2
    if (error < best) {
      best = error
      at = i + t
    }
  }
  car.station = (at + n) % n
}

function cornerLimit(car: Vehicle, path: number[][], kind: RoadKind) {
  const speeds = corners.get(path)!
  const p = car.station + car.speed * 0.64
  const i = Math.floor(p)
  const limit =
    speeds[i % speeds.length] + (p - i) * (speeds[(i + 1) % speeds.length] - speeds[i % speeds.length])
  return limit * (kind === 'bus' || kind === 'timber' ? 0.86 : kind === 'ambulance' ? 0.93 : 1)
}

// Find the first intersection with the rotor clearance circle, measured
// along the lane. This also sees a landing around a blind bend.
function roadblock(f: World, car: Vehicle, path: number[][]) {
  // Give a descending aircraft a second of anticipation. A level pass
  // well above a roof should never leave a queue behind it.
  const approach = Math.min(0, Math.max(-5, f.vz ?? 0))
  if (f.z + approach >= car.z + car.height + 1.65 || Math.abs(f.x - car.x) > 45 || Math.abs(f.y - car.y) > 45)
    return Infinity
  const radius = 6.4
  let dx = car.x - f.x,
    dy = car.y - f.y
  if (dx * dx + dy * dy < radius * radius && dx * car.c + dy * car.s <= 0) return 0
  const start = Math.floor(car.station)
  let prev = car.station
  for (let i = start + 3; i <= start + 78; i += 3) {
    const [x, y] = path[i % path.length]
    const u = x - f.x,
      v = y - f.y
    if (u * u + v * v <= radius * radius) {
      const a = u - dx,
        b = v - dy,
        dot = dx * a + dy * b
      if (dot < 0) {
        const len = a * a + b * b
        const discriminant = dot * dot - len * (dx * dx + dy * dy - radius * radius)
        const fraction = (-dot - Math.sqrt(Math.max(0, discriminant))) / len
        return Math.max(0, (prev - car.station + Math.max(0, fraction) * (i - prev) - car.length) * 0.5)
      }
    }
    dx = u
    dy = v
    prev = i
  }
  return Infinity
}

// Test the road the driver will actually occupy, including the bend
// beyond the bonnet. The adjacent lane must remain open on the bridge.
function laneClearance(
  car: Vehicle,
  path: number[][],
  x: number,
  y: number,
  truck?: World['truck'],
  halfLength = 2.16,
  halfWidth = 0.95,
) {
  const u = x - car.x,
    v = y - car.y
  if (u * u + v * v > 36 * 36) return Infinity
  const width = car.kind === 'bus' || car.kind === 'timber' ? 1.22 : 1.08
  const start = Math.floor(car.station)
  for (let j = start + 1; j <= start + 64; j++) {
    const point = path[j % path.length]
    const dx = point[0] - x,
      dy = point[1] - y
    if (truck) {
      // Distance from the swept lane centre to the oriented pickup body.
      const along = Math.max(0, Math.abs(dx * truck.c + dy * truck.s) - halfLength)
      const across = Math.max(0, Math.abs(dx * truck.s - dy * truck.c) - halfWidth)
      if (along * along + across * across > width * width) continue
    } else if (dx * dx + dy * dy > (width + 0.65) ** 2) continue
    return Math.max(0, (j - car.station - car.length) * 0.5 - 0.75)
  }
  return Infinity
}

// Reserve only the swinging door and the person beside it. The pilot's
// camera target stays at the centre of the cab until well into the exit.
function doorClearance(car: Vehicle, path: number[][], truck: NonNullable<World['truck']>, side: number) {
  return laneClearance(
    car,
    path,
    truck.x - 1.55 * side * truck.s,
    truck.y + 1.55 * side * truck.c,
    truck,
    0.95,
    0.56,
  )
}

const serviceBrake = (kind: RoadKind) => (kind === 'bus' || kind === 'timber' ? 2.35 : 3.15)

// A driver too close to stop comfortably has priority over the door.
export function passingTraffic(f: World, side: number) {
  const truck = f.truck
  if (!truck) return false
  return f.traffic.some((car, i) => {
    if (car.kind === 'launch' || Math.abs(car.z - truck.z) >= 2 || car.speed <= 0) return false
    const room = doorClearance(car, routes[i].path, truck, side)
    return room < car.speed ** 2 / (2 * serviceBrake(car.kind)) + car.speed * 0.22
  })
}

function driver(f: World, i: number, kind: RoadKind, dt: number) {
  const car = f.traffic[i],
    { path, speed } = routes[i],
    spec = chassis[kind]
  const heavy = kind === 'bus' || kind === 'timber'
  const decel = serviceBrake(kind)
  const leader = f.traffic[leaders[i]]
  const gap =
    (((leader.station - car.station + path.length) % path.length) - car.length - leader.length) * 0.5 - 2.5
  const obstacle = roadblock(f, car, path)
  const walker = f.pilot
  let pedestrian =
    walker?.mode === 'walking' && Math.abs(walker.z - car.z) < 2
      ? laneClearance(car, path, walker.x, walker.y)
      : Infinity
  // Reserve the full zebra while occupied. A crossing is a brief
  // yield, so a queue here never starts a boarding animation.
  if (
    (path === town || path === outbound) &&
    Math.abs(car.y - zebra.y) < 4 &&
    (zebra.x - car.x) * car.c > 0 &&
    f.staff?.some(usingZebra)
  )
    pedestrian = Math.min(
      pedestrian,
      Math.max(0, Math.abs(zebra.x - car.x) - car.length * 0.5 - zebra.halfWidth - 1),
    )
  const truck = f.truck
  if (
    truck?.side &&
    Math.abs(truck.z - car.z) < 2 &&
    (walker?.mode === 'toTruck' || walker?.mode === 'mounting' || walker?.mode === 'dismounting')
  ) {
    pedestrian = Math.min(pedestrian, doorClearance(car, path, truck, truck.side))
  }
  const pickup =
    truck && Math.abs(truck.z - car.z) < 2 ? laneClearance(car, path, truck.x, truck.y, truck) : Infinity
  let following = Infinity
  let available = pickup
  if (truck && pickup < Infinity) {
    // Match a moving pickup's pace. Only count its momentum if the
    // vehicles are travelling in the same direction.
    const along = truck.c * car.c + truck.s * car.s
    const speed = along > 0.75 ? Math.max(0, truck.speed * along) : 0
    following = Math.max(0, speed + (pickup - speed) * 0.8)
    available += (speed * speed) / (2 * decel)
  }
  // A shunted car can come to rest across either lane, at any angle.
  if (f.parking?.mask)
    for (const parked of f.parking.moved) {
      if (Math.abs(parked.x - car.x) > 40 || Math.abs(parked.y - car.y) > 40) continue
      available = Math.min(
        available,
        laneClearance(car, path, parked.x, parked.y, parked, parked.length * 0.5, parked.width),
      )
    }
  if (pedestrian === 0 || (available === 0 && walker?.mode !== 'driving')) {
    // A cut-in inside the last stopping margin still loads the front axle.
    car.pitchRate -= Math.min(1.2, car.speed * 0.14)
    car.speed = 0
  }
  const space = Math.min(obstacle, available, pedestrian, gap + leader.speed ** 2 / (2 * decel))
  const stop = space < 0.18
  const desired = stop
    ? 0
    : Math.min(
        speed,
        cornerLimit(car, path, kind),
        following,
        Math.sqrt(2 * decel * space),
        leader.speed + (gap - 1.1 * leader.speed) * 0.85,
      )
  // A brief yield never opens a door. Only let a crew member step out
  // during a prolonged stop on level ground clear of the bridge. Hold the
  // brakes for their whole round trip, including the walk with doors shut.
  const visiting = car.waiting >= trafficWait && car.waiting < trafficWait + visitDuration
  const clear =
    available === Infinity &&
    pedestrian === Infinity &&
    Math.abs(car.y - bridge.y) > 28 &&
    Math.abs(car.slope) < 0.02
  car.waiting = (stop && clear && car.speed === 0) || visiting ? car.waiting + dt : 0
  car.door = visit(car.waiting - trafficWait)?.open ?? 0

  // Pure pursuit from the rear axle. Small lookahead at low speeds gives
  // a long vehicle time to unwind its steering coming out of a hairpin.
  const p = car.station + 2 * ((kind === 'bus' ? 3.2 : 2.35) + Math.max(0, car.speed) * 0.4)
  const j = Math.floor(p),
    t = p - j
  const [x, y] = path[j % path.length],
    [u, v] = path[(j + 1) % path.length]
  let dx = x + (u - x) * t - car.x + spec.rear * car.c,
    dy = y + (v - y) * t - car.y + spec.rear * car.s
  // Round the target over 15 m on either side. Without this the
  // long front overhang swings into oncoming traffic at corner exit.
  if (kind === 'bus') {
    const [a, b] = path[(j + path.length - 30) % path.length]
    const [l, r] = path[(j + 30) % path.length]
    dx += (a + l - 2 * x) * 0.18
    dy += (b + r - 2 * y) * 0.18
  }
  const angle = Math.atan2(2 * (spec.front + spec.rear) * (car.c * dy - car.s * dx), dx * dx + dy * dy)
  const drag = resistance(car.speed)
  const effort = Math.min(heavy ? 2.05 : 2.8, (desired - car.speed) * 3.8) + drag
  const force = spec.power * (1 - (car.speed / spec.top) ** 2)
  // Match the stopping distance, easing in over the first two metres.
  // A sudden touchdown can demand more than normal service braking.
  const margin = space - car.speed ** 2 / (2 * decel)
  const braking =
    margin < 2 ? (car.speed ** 2 / (2 * Math.max(0.01, space)) - drag) * Math.min(1, 1 - margin / 2) : 0
  // At point-blank range a late touchdown can leave less than the
  // stopping distance. Hold at the hull instead of driving through it.
  if (obstacle === 0 && car.speed > 0) {
    const dx = f.x - car.x,
      dy = f.y - car.y
    const forward = dx * car.c + dy * car.s
    if (forward > 0 && forward < car.length * 0.5 + 1.75 && Math.abs(dx * car.s - dy * car.c) < 2.5)
      car.speed = 0
  }
  // Brake after a shove. The lane follower steers back from the actual
  // displaced pose, with reverse travel possible during recoil only.
  car.recovery = Math.max(0, car.recovery - dt)
  const recoil = car.recovery > 0 || car.speed < 0
  drive(
    car,
    kind,
    {
      steer: recoil ? 0 : angle / steeringLock(kind, car.speed),
      throttle: recoil ? 0 : Math.max(0, effort / Math.max(0.001, force)),
      brake: stop || visiting || recoil ? 1 : Math.max(0, -effort, braking) / spec.brakes,
    },
    dt,
  )
  car.pace = Math.max(0, car.speed) / speed
  locate(car, path)
}

export function updateTraffic(f: World, dt: number) {
  for (let i = 0; i < routes.length; i++) {
    const { path, start, kind, speed } = routes[i]
    const car = f.traffic[i]
    if (!dt) {
      place(car, path, (start + f.time * speed) * 2)
      car.speed = kind === 'launch' ? speed : Math.min(speed, cornerLimit(car, path, kind))
      car.pace = car.speed / speed
    } else if (kind === 'launch') {
      const dx = f.x - car.x,
        dy = f.y - car.y,
        ahead = dx * car.c + dy * car.s
      const pace =
        f.z < car.z + car.height + 3 && ahead > 0 && Math.abs(dx * car.s - dy * car.c) < 5
          ? Math.max(0, (ahead - car.length * 0.5 - 6) / 8)
          : 1
      car.pace = Math.min(1, pace, car.pace + dt * 0.66)
      car.speed = car.pace * speed
      place(car, path, car.station + car.speed * dt * 2)
    } else driver(f, i, kind, dt)

    // Signal a turn at an actual junction before decelerating, and
    // cancel once the rear axle clears it. No flashing on winding roads.
    if (path === town || path === outbound) {
      const i = Math.floor(car.station)
      const ahead = path[(i + Math.ceil(car.length + Math.max(0, car.speed) * 3 + 8)) % path.length]
      const along = (ahead[0] - car.x) * car.c + (ahead[1] - car.y) * car.s
      const across = (ahead[1] - car.y) * car.c - (ahead[0] - car.x) * car.s
      // Half-metre route samples can straddle the threshold on successive
      // ticks. Wait for a straighter line before cancelling the signal.
      const turning = Math.abs(across) > along * (car.signal ? 0.1 : 0.16) || Math.abs(car.steer) > 0.11
      car.signal = car.y < 145 && turning ? (path === town ? 1 : -1) : 0
    }
    car.slope = 0
    car.lift = 0
    car.dirt = false
    if (kind === 'launch') car.z = -1
    else if (path === trunk && Math.abs(car.y - bridge.y) < 28) {
      const { rear, front } = chassis[kind]
      const back = ground(car.x - rear * car.c, car.y - rear * car.s)
      const nose = ground(car.x + front * car.c, car.y + front * car.s)
      car.slope = (nose - back) / (rear + front)
      car.z = ground(car.x, car.y) + 0.028
      car.lift = back + rear * car.slope + 0.028 - car.z
    } else {
      const urban = path === town || path === outbound
      car.dirt = !urban && (path !== east || !onStreet(car.x, car.y))
      car.z = urban ? 0.065 : 0.025
    }
  }
}
