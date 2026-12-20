import { zebra, usingZebra, drivewayLevel, kerbTop } from './townPaving.ts'
import type { Flight } from './flight.ts'
import { footwork, stand, balance, stride } from './footwork.ts'

export type Outfit = 'crew' | 'medic' | 'ranch' | 'local' | 'hiker'
// x, y, base, facing, jacket, route length, run outbound, clothing
const workers: [number, number, number, number, number, number, number?, Outfit?][] = [
  [363, 111, 0.006, 0, 0x26bbae, 4, 0, 'medic'],
  [385, 127, drivewayLevel, 0, 0xffbd41, 8, 0, 'local'],
  [321, 111, 0.006, 0, 0x248676, 12, 1, 'local'],
  [314, 127, kerbTop, 1.9, 0xa14928, 0, 0, 'local'],
  [349, 135, 0, 0, 0xf0bb32, 0],
  [397, 127, drivewayLevel, 0, 0x597e99, 6, 0, 'local'],
  [-669, 47, 0, 0, 0xff8b2a, 0],
  [18, -493, 0, 0, 0xeda412, 4],
  [30, 507, 0, 0, 0xf49833, 4, 0, 'ranch'],
  [625, 70, 0, 2, 0x46a3bd, 0, 0, 'local'],
  [-8.8, -2.4, 0.005, 0.22, 0xff7327, 0],
  [9.5, 0.4, 0, Math.PI / 2, 0xffc82b, 5, 1],
  [-19, -61, 0, 0, 0xda4b1f, 6, 1],
  [-8, -83, 0, 2, 0xe3ae30, 0],
  [-86, 43, 0, 0, 0x3db4af, 8, 1, 'medic'],
  [-99, 46, 0, -1, 0xe15039, 0, 0, 'medic'],
  [102, 23, 0, Math.PI / 2, 0xffb923, 5],
  [11, 104, 0, 0, 0xd75429, 0, 0, 'ranch'],
  [-165, -117, 42, 1.4, 0xff7d1e, 0, 0, 'hiker'],
  [50, -32, 0, 2, 0xe67935, 0, 0, 'local'],
  [-53, 57, 0, 0, 0x57a7ad, 7, 0, 'local'],
  [42, 100, 0, 0.2, 0xf78c22, 5, 0, 'ranch'],
  [626.6, -26, 0.22, Math.PI / 2, 0xe6642b, 0],
  [629.3, 1, 0.22, -Math.PI / 2, 0x337887, 5],
  [-740, -32, 27.42, Math.PI / 2, 0xffbb31, 4],
  [348.5, 85.4, 16, 0, 0x27ac98, 0, 0, 'medic'],
  [zebra.x, zebra.y, kerbTop, Math.PI / 2, 0xff7132, 12.8, 0, 'hiker'],
]

function crossingHeight(_x: number, y: number): number {
  return Math.abs(y - zebra.y) > 4.36 ? kerbTop : 0.068
}

// Check both directions at the kerb. A driver already inside braking
// distance goes through before the pedestrian claims the crossing.
function canCross(f: Flight) {
  for (const car of f.traffic) {
    if (Math.abs(car.y - zebra.y) > 4.5) continue
    const dx = zebra.x - car.x,
      end = car.length / 2 + zebra.halfWidth + 0.55
    if (Math.abs(dx) < end || (dx * car.c > 0 && Math.abs(dx) < end + car.speed ** 2 / 4.4 + 1.6))
      return false
  }
  const d = f.truck
  if (Math.abs(d.y - zebra.y) > 5.7) return true
  const dx = zebra.x - d.x
  return Math.abs(dx) > 4 && (dx * d.c * d.speed <= 0 || Math.abs(dx) > 5 + d.speed ** 2 / 10)
}

// Routes are straight strips. Keep foot placements in world space
// so a crossing or a parked truck can interrupt a stride at any point.
export function createStaff() {
  return workers.map(([x, y, z, yaw, jacket, route, hurry, outfit = 'crew'], index) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const crossing = x === zebra.x && y === zebra.y
    const along = route * (crossing || index === 11 ? -0.5 : ((index * 0.618) % 1) - 0.5)
    const person = {
      ...footwork(),
      index,
      jacket,
      outfit,
      crossing,
      route,
      hurry,
      c,
      s,
      along,
      dir: 1,
      pause: 0,
      waiting: 0,
      x: x + c * along,
      y: y + s * along,
      z,
      yaw,
      floor: crossing ? crossingHeight : () => z,
    }
    if (route) stand(person)
    return person
  })
}

export function staffAt(
  f: Flight,
  x: number,
  y: number,
  z: number,
  radius: number,
  ignore?: Flight['staff'][number],
) {
  return f.staff.some(
    (a) => a !== ignore && Math.abs(a.z - z) < 1.65 && (a.x - x) ** 2 + (a.y - y) ** 2 < radius ** 2,
  )
}

// Reserve the truck's actual travel lane. Give a passing vehicle a
// moment to clear before choosing to turn back at an obstruction.
function clear(f: Flight, a: Flight['staff'][number], x: number, y: number) {
  const z = a.z
  if (f.parking?.mask)
    for (const car of f.parking.moved) {
      if (Math.abs(z - car.z) > 1.7) continue
      const dx = x - car.x,
        dy = y - car.y
      if (
        Math.abs(dx * car.c + dy * car.s) < car.length / 2 + 0.46 &&
        Math.abs(dy * car.c - dx * car.s) < car.width + 0.46
      )
        return false
    }
  const d = f.truck,
    p = f.pilot
  if (p.mode !== 'seated' && Math.abs(z - p.z) < 1.7) {
    // Look to the closest point on the pilot's next stride, including
    // the landing run of a jump. Leave the pilot a clear line through.
    const dx = x - p.x,
      dy = y - p.y
    const t = Math.max(0, Math.min(0.9, (dx * p.vx + dy * p.vy) / Math.max(0.01, p.speed ** 2)))
    const ahead = (dx - t * p.vx) ** 2 + (dy - t * p.vy) ** 2
    const here = (a.x - p.x - t * p.vx) ** 2 + (a.y - p.y - t * p.vy) ** 2
    if (ahead < 0.95 ** 2 && ahead <= here) return false
  }
  const u = x - d.x,
    v = y - d.y
  if (Math.abs(z - d.z) < 1.7 && Math.abs(u * d.s - v * d.c) < 1.67) {
    const along = u * d.c + v * d.s
    if (Math.abs(along) < 2.94 || (along * d.speed > 0 && Math.abs(along) < 2.94 + Math.abs(d.speed) * 0.72))
      return false
  }
  if (f.z - z < 2.3) {
    const c = Math.cos(f.yaw),
      s = Math.sin(f.yaw),
      a = x - f.x,
      b = y - f.y
    const along = a * c + b * s
    if (along > -7.7 && along < 3.5 && Math.abs(a * s - b * c) < (along < -2.4 ? 1.2 : 2.2)) return false
  }
  return true
}

export function updateStaff(f: Flight, dt: number) {
  for (const a of f.staff) {
    const onRoad = usingZebra(a)
    if (!a.route) continue
    const speed = a.speed,
      yaw = a.yaw
    const dx = a.c * a.dir,
      dy = a.s * a.dir
    const left = Math.max(0, a.route / 2 - a.dir * a.along)
    const ahead = Math.min(left, 0.36 + (speed * speed) / 14)
    const atKerb = a.crossing && !onRoad && a.dir * a.along < 0
    // Slow before committing. Once on the crossing keep walking until
    // clear of the far kerb, even if the camera has flown away.
    const check = atKerb && Math.abs(a.along) < zebra.approach + ahead
    const blocked = (check && !canCross(f)) || !clear(f, a, a.x + dx * ahead, a.y + dy * ahead)
    const waiting = blocked || a.waiting > 0
    if (blocked) a.waiting = check ? 0.08 : 0.32
    else a.waiting = Math.max(0, a.waiting - dt)
    const goal = Math.atan2(dy, dx)
    const turn = Math.atan2(Math.sin(goal - yaw), Math.cos(goal - yaw))
    const pace = a.hurry && a.dir > 0 ? 3.35 : 1.27
    const target = waiting || Math.abs(turn) > 0.22 ? 0 : Math.min(pace, Math.sqrt(10 * left))
    const travel = Math.min(left, Math.max(speed - 7 * dt, Math.min(speed + 4 * dt, target)) * dt)
    a.speed = travel / dt
    a.x += dx * travel
    a.y += dy * travel
    a.along += a.dir * travel
    if (a.crossing) a.z = a.floor(a.x, a.y)
    a.vx = dx * a.speed
    a.vy = dy * a.speed
    a.yaw += Math.max(-dt * 3.7, Math.min(dt * 3.7, turn))
    if (!a.speed && (waiting || left < 0.01) && Math.abs(turn) < 0.1) {
      a.pause += dt
      if (!atKerb && a.pause > (waiting ? 1.68 : a.crossing ? 15 : 0.9 + 0.13 * (a.index % 5))) {
        a.dir *= -1
        a.pause = 0
        a.waiting = 0
      }
    } else a.pause = 0
    balance(a, speed, yaw, turn, dt)
    stride(a, dt)
  }
}
