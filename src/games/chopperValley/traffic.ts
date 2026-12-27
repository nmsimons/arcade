import { approachLane, tunnel, tunnelLight, warehouse } from './blackwood.ts'
import { villageRoad, zebra, usingZebra } from './townPaving.ts'
import { onStreet } from './roadSurface.ts'
import { trafficWait, visit, visitDuration } from './boarding.ts'
import { chassis, createDrive, drive, resistance, steeringLock, type RoadKind } from './driving.ts'
import { bridge, ground, lanes, track, turnouts } from './valley.ts'
import { eastReturn, trunkLaneOffset, westReturn } from './roadSurvey.ts'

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
function shuttle(
  points: number[][],
  offset: number | ((x:number) => number),
  start: number[][] = [],
  end: number[][] = [],
  approach?: typeof approachLane,
) {
  const sides = points.map(([x, y], i) => {
    if (approach && y >= 534)
      return [
        [approach(y, false), y],
        [approach(y, true), y],
      ]
    const [a, b] = points[Math.max(0, i - 1)],
      [u, v] = points[Math.min(points.length - 1, i + 1)]
    const scale = (typeof offset==='function'?offset(x):offset) / Math.hypot(u - a, v - b)
    return [
      [x + (b - v) * scale, y + (u - a) * scale],
      [x - (b - v) * scale, y - (u - a) * scale],
    ]
  })
  return circuit([...sides.map((p) => p[0]), ...end, ...sides.reverse().map((p) => p[1]), ...start])
}
// A return loop under the far side of the ridge keeps the same drivers,
// wheel motion and queue spacing throughout a trip outside the valley.
const trunk = shuttle(
  Array.from({ length: 194 }, (_, i) => [track(i * 6 - 450), i * 6 - 450]),
  trunkLaneOffset,
  turnouts[0],
  [
    [30, 714],
    [23, 721],
    [23, 733],
    [32, 739],
    [41, 733],
    [41, 721],
    [34, 714],
  ],
  approachLane,
)
// Use the same station numbers on both lanes of the apron. A driver
// passing a stopped box truck can join the common queue further ahead.
const through = trunk.map(([x, y]) => (y > 532 && y < 600 && x > tunnel.x ? [tunnel.x + 1.6, y] : [x, y]))
const west = shuttle(
  [...lanes[3].filter(([x]) => x < 0), ...lanes[9].slice(1), ...lanes[10].slice(1).filter(([x]) => x > -604)],
  1.18,
  // Close the traffic test circuit without painting a roundabout
  // across the middle of a through route on the playable map.
  westReturn,
  turnouts[1],
)
// The east road goes all the way from the fields to the campsite. Town
// shares its centreline, both directions and a single queue at the crossing.
const east = shuttle(
  [...lanes[11].filter(([x]) => x >= 113), ...villageRoad.slice(1), ...lanes[12].slice(1).filter(([x])=>x<581)],
  // Start separating before the gravel fan, so a long rear overhang
  // clears an oncoming driver when the front wheels unwind.
  x=>1.52+Math.max(0,(132-x)*.022,(x-562)*.004),
  eastReturn,
  turnouts[2],
)
export const trafficLanes = {trunk, west, east}
type DrivePlan = {
  headlights?: boolean
  lane: keyof typeof trafficLanes
  start: number
  speed: number
  kind: Exclude<RoadKind, 'pickup'>
  freight?: boolean
}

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
const corners = new Map([trunk, through, west, east].map((path) => [path, cornerSpeeds(path)]))
export type Vehicle = ReturnType<typeof createDrive> & {
  freight: boolean
  received: boolean
  trip: DrivePlan
  kind: DrivePlan['kind']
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
  riders?: { truck?: boolean; mode: string; side: number }[]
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
// Only explicitly scheduled trips put vehicles on the road.
export function createTraffic(trips: readonly DrivePlan[] = []) {
  const traffic: Vehicle[] = trips.map((trip) => {
    const {kind} = trip
    return {
    trip,
    freight: !!trip.freight,
    received: false,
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
      kind === 'bus' ? 9 : kind === 'timber' ? 7 : kind === 'ambulance' ? 5.8 : 4,
    height:
      trip.freight
        ? 3.18
        : kind === 'bus'
          ? 3.25
          : kind === 'timber' || kind === 'ambulance'
            ? 2.65
            : 1.65,
    }
  })
  updateTraffic({ time: 0, traffic, x: 0, y: 0, z: 0 }, 0)
  return traffic
}
// Direct placement for the initial survey and time seeks.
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
  return f.traffic.some((car) => {
    if (Math.abs(car.z - truck.z) >= 2 || car.speed <= 0) return false
    const room = doorClearance(car, roadPath(car), truck, side)
    return room < car.speed ** 2 / (2 * serviceBrake(car.kind)) + car.speed * 0.22
  })
}

// The front bumper commits on green or when too close to stop on
// amber. Once over the line the driver must clear the opposing approach.
function signalDistance(f: World, car: Vehicle, decel: number) {
  const inbound = car.s < 0
  const distance = (inbound ? car.y - tunnel.farStop : tunnel.stop - car.y) - car.length / 2
  if (distance < 0 || distance > 36) return Infinity
  const aspect = tunnelLight(f.time, f.traffic, inbound, f.truck)
  if (aspect === 'green' || (aspect === 'amber' && distance < car.speed ** 2 / (2 * decel))) return Infinity
  return Math.max(0, distance - 0.65)
}

function roadPath(car: Vehicle) {
  const path = trafficLanes[car.trip.lane]
  return path === trunk && !car.freight ? through : path
}

// Order can only change at the depot. Let through traffic pass a truck
// fully in the bay, then reserve space before the lanes come together.
function nextDriver(traffic: Vehicle[], i: number) {
  const car = traffic[i]
  const length = roadPath(car).length
  let best = length
  let leader = car
  for (let j = 0; j < traffic.length; j++) {
    if (j === i || traffic[j].trip.lane !== car.trip.lane) continue
    const other = traffic[j]
    const gap = (other.station - car.station + length) % length
    if (gap >= best) continue
    if (car.freight !== other.freight && other.y > 556 && other.y < 580 && other.s < 0) continue
    leader = other
    best = gap
  }
  return leader
}

function driver(f: World, i: number, kind: RoadKind, dt: number) {
  const car = f.traffic[i],
    path = roadPath(car),
    { speed } = car.trip,
    spec = chassis[kind]
  const heavy = kind === 'bus' || kind === 'timber'
  const decel = serviceBrake(kind)
  const leader = nextDriver(f.traffic, i)
  const gap = leader === car ? Infinity :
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
    path === east &&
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
  if (truck && f.riders?.length && Math.abs(truck.z - car.z) < 2) {
    for (const guest of f.riders) {
      if (guest?.truck && (guest.mode === 'boarding' || guest.mode === 'leaving'))
        pedestrian = Math.min(pedestrian, doorClearance(car, path, truck, guest.side))
    }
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
  const gate = car.y > 565 ? signalDistance(f, car, decel) : Infinity
  // A receiving stop uses the existing crew visit. Traffic waiting at
  // either signal must stay in the cab, even if a convoy is delayed.
  if (car.y < 520) car.received = false
  const unloading = car.freight && !car.received && car.s < 0 && car.y > warehouse.y - 1 && car.y < 600
  const bay = unloading ? Math.max(0, car.y - warehouse.y) : Infinity
  const space = Math.min(gate, bay, obstacle, available, pedestrian, gap + leader.speed ** 2 / (2 * decel))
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
    ((car.y < 530 && gap > 0.18) || (unloading && bay < 0.18)) &&
    available === Infinity &&
    pedestrian === Infinity &&
    Math.abs(car.y - bridge.y) > 28 &&
    Math.abs(car.slope) < 0.02
  car.waiting = (stop && clear && car.speed === 0) || visiting ? car.waiting + dt : 0
  if (unloading && car.waiting >= trafficWait + visitDuration) car.received = true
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
  // Smooth the target over one wheelbase. A wider average clips the
  // verge on the approach bends and cuts inside the turning head.
  if (kind === 'bus') {
    const [a, b] = path[(j + path.length - 11) % path.length]
    const [l, r] = path[(j + 11) % path.length]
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
  for (let i = 0; i < f.traffic.length; i++) {
    const car = f.traffic[i]
    const { start, kind, speed } = car.trip
    const path = roadPath(car)
    if (!dt) {
      place(car, path, (start + f.time * speed) * 2)
      car.speed = Math.min(speed, cornerLimit(car, path, kind))
      car.pace = car.speed / speed
    } else driver(f, i, kind, dt)

    // Signal only the turn into a terminal loop, never the gentle bend
    // along Main Street. Cancel on the way out of the turning head.
    if(path===east) {
      const ahead=path[(Math.floor(car.station)+Math.ceil(car.length+Math.max(0,car.speed)*3+8))%path.length]
      car.signal = (ahead[0]<112 && car.c<0) || (ahead[0]>583 && car.c>0) ? -1 : 0
    }
    if (car.freight) {
      const pullingIn = car.s < 0 && car.y > 579 && car.y < 608
      const pullingOut = car.s < 0 && car.received && car.y > 532 && car.y < 567
      car.signal = pullingIn ? 1 : pullingOut ? -1 : 0
    }
    car.slope = 0
    car.lift = 0
    car.dirt = false
    if ((path === trunk || path === through) && Math.abs(car.y - bridge.y) < 28) {
      const { rear, front } = chassis[kind]
      const back = ground(car.x - rear * car.c, car.y - rear * car.s)
      const nose = ground(car.x + front * car.c, car.y + front * car.s)
      car.slope = (nose - back) / (rear + front)
      car.z = ground(car.x, car.y) + 0.028
      car.lift = back + rear * car.slope + 0.028 - car.z
    } else {
      car.dirt = car.y < tunnel.end && !onStreet(car.x, car.y)
      car.z = car.y >= 532 && !car.dirt ? 0.034 : 0.025
    }
  }
}
