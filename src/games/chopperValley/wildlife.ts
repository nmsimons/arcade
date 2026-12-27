import { cattle, creek, terrainHeight } from './valley.ts'
import { afterDark } from './daybook.ts'
import type { Flight } from './flight.ts'

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(x, hi))
const limit = (x: number, amount: number) => clamp(x, -amount, amount)
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
type Aircraft = { x: number; y: number; z: number; vx: number; vy: number; time: number }

// Leave a body length inside the rails. The south pen shares a corner
// with the muster pad, so keep its approach and the open gate clear.
const pens = [
  { west: -29.55, east: 3.95, north: 80.45, south: 113.95, trough: -27, water: 107 },
  { west: -15.55, east: 23.15, north: 461.45, south: 515.75, trough: -13, water: 511 },
]

// The northern pair ranges up to the switchbacks in midsummer. There
// are two birds to find even on an unbooked afternoon at Fox ridge.
const ridgePair = { x: 577, y: -568, z: 28, hawk: true }
const northern = { x: 377, y: -284, z: terrainHeight(377, -284) + 42, hawk: true }
const roosts = [
  ...[-614, -370, -155, -12, 109, 330, 580].map((x) => ({ x, y: creek(x), z: 4.2, hawk: false })),
  ...[
    [-326, -332],
    [-412, 278],
    [424, 422],
    [-163, -118],
    [33, 312],
  ].map(([x, y]) => ({ x, y, z: terrainHeight(x, y) + 42, hawk: true })),
]

export type Pasture = (typeof pens)[number] & { stock: { x: number; y: number; heading: number }[] }
type Trace = { x: number; y: number; z: number }
export type CattlePose = {
  x: number; y: number; heading: number; coat: number; seed: number
  speed: number; turning: number; trot: number; stride: number; grazing: number; alert: number
}
type Calf = CattlePose & Trace & { trail: Trace[]; waiting?: true }

export function createWildlife(pastures?: Pasture[], date = 0) {
  const herds = (pastures ?? pens).map((pen, index) => ({
    pen,
    cows: (pastures?.[index].stock ?? cattle)
      .filter((b) => b.y > pen.north && b.y < pen.south)
      .map(({ x, y, heading }, i) => ({
        x,
        y,
        heading,
        coat: Math.abs(5 * i + Math.floor(pen.north)) % 6,
        goal: heading,
        speed: 0,
        turning: 0,
        trot: 0,
        stride: i * 0.37,
        alarm: 0,
        alert: 0,
        grazing: 1,
        walk: false,
        timer: 0.3 + ((i * 5.72 + Math.abs(y)) % 9),
        seed: i * 2.4 + y,
      })),
  }))
  const group = ({ x, y, z, hawk }: typeof northern, kestrels = false) => ({
    x,
    y,
    z,
    hawk,
    kestrels,
    birds: Array.from({ length: hawk ? 2 : 6 }, (_, i) => {
      const phase = i * (kestrels ? 1.28 : .16) + x
      const radius = (kestrels ? 21 : hawk ? 38 : 14) + 2 * Math.sin(i * 5)
      const c = Math.cos(phase),
        s = Math.sin(phase)
      return {
        phase,
        radius,
        x: x + radius * c,
        y: y + radius * s * 0.47,
        z: z + i * 0.27 + 0.56 * Math.sin(phase * 3 + i),
        yaw: Math.atan2(c * 0.47, -s),
        bank: -0.23,
        pitch: 0,
        beat: i * 9,
        alarm: 0,
        effort: 0,
        dx: 0,
        dy: 0,
        dz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        awayX: 0,
        awayY: 0,
      }
    }),
  })
  const flocks = pastures ? [] : roosts.map(roost => group(roost))
  if (!pastures) flocks.push(date >= 22 && date <= 36 ? group(ridgePair, true) : group(northern))
  return { herds, flocks, calf: undefined as Calf | undefined }
}

type Wildlife = ReturnType<typeof createWildlife>
type Herd = Wildlife['herds'][number]
export type Cow = Herd['cows'][number]
export const strideLength = (trot: number) => 1.48 + 0.92 * trot

// Leave room to turn and lift the muzzle even when the pickup is parked.
// Measure from the closest point on the bed, steps or bumpers, in metres.
const turningRoom = 1.55
type Truck = Flight['truck']
function truckGap(b: Pick<Cow, 'x' | 'y'>, d: Truck) {
  const x = b.x - d.x, y = b.y - d.y
  const u = x * d.c + y * d.s, v = y * d.c - x * d.s
  const a = Math.abs(u) - 2.25, h = Math.abs(v) - 1
  const along = Math.sign(u) * Math.max(0, a), side = Math.sign(v) * Math.max(0, h)
  const distance = Math.hypot(along, side)
  // An animal already inside the bed must leave through the nearest face.
  const nx = distance ? along / distance : a > h ? Math.sign(u) : 0
  const ny = distance ? side / distance : a > h ? 0 : Math.sign(v) || 1
  return {
    x: nx * d.c - ny * d.s,
    y: nx * d.s + ny * d.c,
    gap: (distance || Math.max(a, h)) - turningRoom,
  }
}

function nearPen(d: Truck, pen: Herd['pen']) {
  return d.x > pen.west - 10 && d.x < pen.east + 10 && d.y > pen.north - 10 && d.y < pen.south + 10
}

export function truckMeetsHerd(wildlife: Wildlife, d: Truck) {
  if (wildlife.calf && truckGap(wildlife.calf, d).gap < -.55) return true
  for (const { pen, cows } of wildlife.herds)
    if (nearPen(d, pen) && cows.some((b) => truckGap(b, d).gap < 0)) return true
  return false
}

// Keep to Willa's actual turns through the trees. The calf never needs
// a separate invitation and stays with Ray when Willa leaves by road or air.
export function leadCalf(f: Flight, willa: Trace, walking: boolean, dt: number) {
  const calf: Calf = f.wildlife.calf ??= {
    x: willa.x + .96, y: willa.y + .84, z: willa.z, heading: -2.42, coat: 3, seed: 9,
    speed: 0, turning: 0, trot: 0, stride: 0, grazing: 0, alert: .3, trail: [],
  }
  const path = calf.trail
  const end = path.at(-1) ?? calf
  if (walking && !calf.waiting && path.length < 96 && Math.hypot(willa.x - end.x, willa.y - end.y) > .13)
    path.push({ x: willa.x, y: willa.y, z: willa.z })
  const ray = walking && f.staff.find(a => a.profile.id === 'ray' && a.trip?.period === 'pickup' &&
    Math.hypot(a.x - calf.x, a.y - calf.y) < 3.2)
  if (ray && ray.trip) {
    ray.trip.facing = Math.atan2(calf.y - ray.y, calf.x - ray.x)
    ray.trip.motion = 'look'
    ray.trip.action = 'Watching the calf'
  }
  const parked = truckGap(calf, f.truck).gap < -.2 ||
    (f.grounded && Math.hypot(f.x - calf.x, f.y - calf.y) < 6)
  if (!walking || ray || parked) {
    if (walking) calf.waiting = true
    // Boarding can end the guide stage on this very tick.
    if (!walking) calf.speed = calf.trot = 0
    path.length = 0
  }
  const next = parked ? undefined : ray || path[0]
  const leader = ray || willa
  const gap = Math.hypot(calf.x - leader.x, calf.y - leader.y)
  const pace = next ? clamp(3.8 * (gap - (ray ? 1.18 : 1.42)), 0, ray ? 1.8 : 5.4) : 0
  calf.speed += limit(pace - calf.speed, dt * 10)
  calf.trot = clamp((calf.speed - 1) / 2.5, 0, 1)
  calf.grazing += limit((calf.waiting && !ray ? 1 : 0) - calf.grazing, dt)
  calf.alert = (.32 + .22 * Math.sin(f.time * 2.4)) * (1 - calf.grazing)
  if (!next || calf.speed < .001) return
  const dx = next.x - calf.x, dy = next.y - calf.y
  calf.heading += limit(angle(Math.atan2(dy, dx) - calf.heading), dt * 7)
  const d = Math.hypot(dx, dy)
  const step = Math.min(d, calf.speed * dt * Math.max(0, Math.cos(Math.atan2(dy, dx) - calf.heading)))
  const k = d ? step / d : 1
  calf.x += k * dx
  calf.y += k * dy
  calf.z += k * (next.z - calf.z)
  calf.stride = (calf.stride + step / (.7 * strideLength(calf.trot))) % 1
  if (step === d) path.shift()
}

// A cow can roll along a fence, never through it. Round the ends of the
// trough and leave the pair drinking there room to raise their heads.
function contain(b: Cow, pen: Herd['pen']) {
  b.x = clamp(b.x, pen.west, pen.east)
  b.y = clamp(b.y, pen.north, pen.south)
  const dx = limit(b.x - pen.trough, 2) + pen.trough - b.x,
    dy = pen.water - b.y
  const d2 = dx * dx + dy * dy
  if (d2 < 1.76 ** 2 && d2 > 0) {
    const k = 1.76 / Math.sqrt(d2) - 1
    b.x -= dx * k
    b.y -= dy * k
  }
  if (pen === pens[1] && b.x > 2 && b.y > 493) {
    if (b.x - 2 < b.y - 493) b.x = 2
    else b.y = 493
  }
}

// Apply the same clearance to a stride and to a push from a neighbour.
// If a rail or trough blocks the correction, keep the last clear footing.
function moveCow(b: Cow, pen: Herd['pen'], truck: Truck | undefined, dx: number, dy: number) {
  const oldX = b.x, oldY = b.y
  b.x += dx
  b.y += dy
  contain(b, pen)
  if (!truck) return
  const { x, y, gap } = truckGap(b, truck)
  if (gap >= 0) return
  b.x += x * (0.005 - gap)
  b.y += y * (0.005 - gap)
  contain(b, pen)
  if (truckGap(b, truck).gap < 0) {
    b.x = oldX
    b.y = oldY
  }
}

function updateHerd({ cows, pen }: Herd, f: Aircraft, dt: number, truck?: Truck) {
  const warning = truck ? Math.min(5, Math.hypot(truck.speed, truck.slide) * 0.65) : 0
  const near =
    f.z < 24 && f.x > pen.west - 30 && f.x < pen.east + 30 && f.y > pen.north - 30 && f.y < pen.south + 30
  for (let i = 0; i < cows.length; i++) {
    const b = cows[i]
    const edge = truck && truckGap(b, truck)
    const dx = b.x - f.x,
      dy = b.y - f.y
    const range = near ? Math.sqrt(dx * dx + dy * dy + (1.25 * f.z) ** 2) : 100
    const danger = 14 + ((i * 7) % 5)
    const startled = range < danger || (edge && edge.gap < warning)
    if (startled) {
      if (b.alarm <= 0) b.timer = 2 + (i % 3)
      b.alarm = 0.9 + 0.11 * (i % 6)
      // Commit to a side of the pass instead of immediately doubling
      // back as the rotor crosses overhead.
      if (edge && range >= danger) b.goal = Math.atan2(edge.y, edge.x) + 0.22 * Math.sin(b.seed)
      else if (dx * dx + dy * dy > 1) b.goal = Math.atan2(dy, dx) + 0.22 * Math.sin(b.seed)
    } else b.alarm = Math.max(0, b.alarm - dt)
    const fleeing = b.alarm > 0
    if (fleeing) b.walk = false
    else if ((b.timer -= dt) <= 0) {
      b.walk = !b.walk
      b.timer = (b.walk ? 2.2 : 6) + (b.walk ? 1 : 3) * (1 + Math.sin(b.seed + f.time))
      b.goal = b.heading + 1.15 * Math.sin(b.seed * 3 + f.time)
    }
    const watch = fleeing || range < danger + 6
    b.alert += limit(Number(watch) - b.alert, dt * (watch ? 5 : 0.85))
    b.grazing += limit(Number(!watch && !b.walk) - b.grazing, dt * (watch ? 5 : 1.2))
    if (!fleeing && !b.walk && b.speed === 0) {
      b.turning = 0
      continue
    }

    // Steer before hitting a rail. Look farther ahead at a trot and
    // lean away from neighbours rather than all aiming at the same gap.
    const reach = 2 + b.speed * 0.72
    let u = Math.cos(b.goal),
      v = Math.sin(b.goal)
    if (edge && edge.gap < 2) {
      u += (2 - edge.gap) * edge.x
      v += (2 - edge.gap) * edge.y
    }
    const east = pen === pens[1] && b.y > 493 - reach ? 2 : pen.east
    const south = pen === pens[1] && b.x > 2 - reach ? 493 : pen.south
    u += (2 * (Math.max(0, reach - (b.x - pen.west)) - Math.max(0, reach - (east - b.x)))) / reach
    v += (2 * (Math.max(0, reach - (b.y - pen.north)) - Math.max(0, reach - (south - b.y)))) / reach
    const wx = b.x - pen.trough - limit(b.x - pen.trough, 2),
      wy = b.y - pen.water
    const water = wx * wx + wy * wy
    if (water < 4.7 ** 2) {
      const k = ((4.7 - Math.sqrt(water)) / Math.max(1, water)) * 1.6
      u += wx * k
      v += wy * k
    }
    for (const a of cows) {
      const x = b.x - a.x,
        y = b.y - a.y,
        d = x * x + y * y
      if (d >= 3.7 ** 2 || d === 0) continue
      const k = ((3.7 - Math.sqrt(d)) / d) * 1.55
      u += x * k
      v += y * k
    }
    const turn = angle(Math.atan2(v, u) - b.heading)
    const yaw = limit(turn, (fleeing ? 3.45 : 1.15) * dt)
    b.heading += yaw
    b.turning += (Math.abs(yaw) / dt - b.turning) * dt * 8
    const pace = fleeing ? 4.9 + 0.45 * Math.sin(b.seed) : b.walk ? 0.86 : 0
    const target = pace * clamp(1.25 - Math.abs(turn) * 0.78, 0.08, 1)
    b.speed += limit(target - b.speed, (fleeing ? 6.8 : 2.5) * dt)
    moveCow(b, pen, truck, Math.cos(b.heading) * b.speed * dt, Math.sin(b.heading) * b.speed * dt)
    b.trot = clamp((b.speed - 1) / 3, 0, 1)
    b.stride += (b.speed * dt + Math.abs(yaw) * 0.42) / strideLength(b.trot)
  }
  // Resolve close pairs once, including animals stopped by a fence.
  for (let i = 1; i < cows.length; i++) {
    const b = cows[i]
    for (let j = 0; j < i; j++) {
      const a = cows[j],
        dx = b.x - a.x,
        dy = b.y - a.y
      const d = dx * dx + dy * dy
      if (d >= 2.08 ** 2 || d === 0) continue
      const k = (2.08 / Math.sqrt(d) - 1) * 0.5
      moveCow(a, pen, truck, -dx * k, -dy * k)
      moveCow(b, pen, truck, dx * k, dy * k)
    }
  }
}

function updateFlock(group: Wildlife['flocks'][number], f: Aircraft, dt: number) {
  const { hawk, birds, x, y, z } = group
  const rate = group.kestrels ? .28 : hawk ? .126 : .42
  for (let i = 0; i < birds.length; i++) {
    const b = birds[i]
    const dx = b.x - f.x,
      dy = b.y - f.y,
      dz = b.z - f.z
    // Look ahead on fast approaches. Each bird chooses its own break
    // direction, then holds it while the aircraft passes.
    const ahead = clamp((dx * f.vx + dy * f.vy) / (1 + f.vx ** 2 + f.vy ** 2), 0, 0.25)
    const range = (dx - ahead * f.vx) ** 2 + (dy - ahead * f.vy) ** 2 + dz * dz
    if (range < (13 + i * 0.65) ** 2) {
      if (b.alarm < 0.45) {
        // Break across the flight path, out to the nearer side. At a
        // hover use the radial bearing instead, with a staggered fan.
        const cross = f.vx * dy - f.vy * dx
        const side = Math.sign(cross) || (i % 2 ? 1 : -1)
        const bearing =
          f.vx ** 2 + f.vy ** 2 > 16
            ? Math.atan2(f.vy, f.vx) + side * (1.16 + i * 0.12)
            : Math.atan2(dy, dx) + (i % 2 ? 1 : -1) * (0.3 + 0.07 * i)
        b.awayX = Math.cos(bearing)
        b.awayY = Math.sin(bearing)
      }
      b.alarm = 1.45 + 0.12 * i
    } else b.alarm = Math.max(0, b.alarm - dt)
    const effort = b.alarm > 0 ? 1 : 0
    b.effort += limit(effort - b.effort, dt * (effort ? 6 : 1.1))
    b.beat += dt * ((group.kestrels ? 16 : hawk ? 6.8 : 14.5) + b.effort * 7)
    // Hang briefly into the wind, then sweep back along the slope.
    const hover = group.kestrels ? Math.max(0, Math.cos(b.phase + i * 2)) ** 6 : 0
    b.phase += dt * rate * (1 - .78 * hover)
    const c = Math.cos(b.phase),
      s = Math.sin(b.phase)
    const u = x + b.radius * c,
      v = y + b.radius * s * 0.47
    const h = z + 0.56 * Math.sin(b.phase * 3 + i) + i * 0.27
    const speed = b.alarm ? 3.5 : 1.1
    const response = dt * speed
    b.vx += (limit((b.awayX * effort * 15 - b.dx) * speed, 12) - b.vx) * response
    b.vy += (limit((b.awayY * effort * 15 - b.dy) * speed, 12) - b.vy) * response
    b.vz += (limit(((6 + i * 0.82) * effort - b.dz) * speed, 5) - b.vz) * response
    b.dx += b.vx * dt
    b.dy += b.vy * dt
    b.dz = Math.max(0, b.dz + b.vz * dt)
    const vx = u + b.dx - b.x,
      vy = v + b.dy - b.y,
      vz = h + b.dz - b.z
    // Roll into the actual turn, then level the wings on the escape leg.
    const turnRate = limit(angle(Math.atan2(vy, vx) - b.yaw) / dt, 5)
    b.yaw += turnRate * dt
    b.bank += (limit(-turnRate * 0.33, 0.93) - b.bank) * dt * 8
    b.pitch += (limit(Math.atan2(vz, Math.hypot(vx, vy)), 0.68) - b.pitch) * dt * 6
    b.x = u + b.dx
    b.y = v + b.dy
    b.z = h + b.dz
  }
}

export function updateWildlife(f: Aircraft & Pick<Flight, 'wildlife' | 'truck' | 'region' | 'day' | 'staff'>, dt: number) {
  if (dt <= 0) return
  for (const herd of f.wildlife.herds)
    updateHerd(herd, f, dt, !f.region && nearPen(f.truck, herd.pen) ? f.truck : undefined)
  if (f.day && afterDark(f.day, f.time)) return
  for (const group of f.wildlife.flocks) {
    updateFlock(group, f, dt)
    if (!group.kestrels || Math.floor(6 * f.time) === Math.floor(6 * (f.time - dt))) continue
    for (const a of f.staff) {
      if ((a.profile.id !== 'ed' && a.profile.id !== 'lou') || a.trip?.motion !== 'watch' ||
          !a.trip.wait || Math.hypot(a.x - group.x, a.y - group.y) > 42) continue
      const b = group.birds[a.profile.id === 'ed' ? 0 : 1]
      a.trip.facing = Math.atan2(b.y - a.y, b.x - a.x)
    }
  }
}

export function cattleHeight(wildlife: Wildlife, x: number, y: number, margin: number) {
  const calf = wildlife.calf
  if (calf && Math.hypot(x - calf.x, y - calf.y) < .48 + margin) return calf.z + .96
  for (const { pen, cows } of wildlife.herds) {
    if (x < pen.west - 3 || x > pen.east + 3 || y < pen.north - 3 || y > pen.south + 3) continue
    for (const b of cows) {
      const dx = x - b.x,
        dy = y - b.y
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) continue
      const c = Math.cos(b.heading),
        s = Math.sin(b.heading)
      if (Math.abs(dx * c + dy * s) < 1 + margin && Math.abs(dy * c - dx * s) < 0.4 + margin) return 1.43
    }
  }
  return 0
}
