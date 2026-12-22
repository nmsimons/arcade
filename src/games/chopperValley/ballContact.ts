import { basis, type Flight, type Point } from './flight.ts'
import { airframe, Mesh } from './geometry.ts'
import { roadFrame } from './roadFrame.ts'
import { fences, nearbyTrees } from './valley.ts'
import { suvContact } from './suv.ts'
import { timber, utility, vehicle } from './vehicles.ts'

export const ballRadius = 0.069

type Hit = { x: number; y: number; z: number; depth: number; vx: number; vy: number; soft?: boolean }
function contact(x: number, y: number, z: number, r = ballRadius): Hit | undefined {
  const d2 = x * x + y * y + z * z
  if (d2 >= r * r || d2 < 1e-15) return
  const d = Math.sqrt(d2)
  return { x: x / d, y: y / d, z: z / d, depth: r - d, vx: 0, vy: 0 }
}

// The ball can glance off an edge as well as the face of a panel.
// Return the vector from the closest point on the triangle to the ball.
function panel(data: number[], i: number, x: number, y: number, z: number) {
  const ax = data[i],
    ay = data[i + 1],
    az = data[i + 2]
  const ux = data[i + 5] - ax,
    uy = data[i + 6] - ay,
    uz = data[i + 7] - az
  const vx = data[i + 10] - ax,
    vy = data[i + 11] - ay,
    vz = data[i + 12] - az
  const dx = x - ax,
    dy = y - ay,
    dz = z - az
  const a = ux * dx + uy * dy + uz * dz,
    b = vx * dx + vy * dy + vz * dz
  if (a <= 0 && b <= 0) return contact(dx, dy, dz)
  const c = a - ux * ux - uy * uy - uz * uz,
    uv = ux * vx + uy * vy + uz * vz,
    d = b - uv
  if (c >= 0 && d <= c) return contact(dx - ux, dy - uy, dz - uz)
  const e = a - uv,
    g = b - vx * vx - vy * vy - vz * vz
  if (g >= 0 && e <= g) return contact(dx - vx, dy - vy, dz - vz)
  const ab = a * d - c * b,
    ac = e * b - a * g,
    bc = c * g - e * d
  let u = 0,
    v = 0
  if (ab <= 0 && a >= 0 && c <= 0) u = a / (a - c)
  else if (ac <= 0 && b >= 0 && g <= 0) v = b / (b - g)
  else if (bc <= 0 && d >= c && e >= g) {
    v = (d - c) / (d - c + e - g)
    u = 1 - v
  } else {
    const area = ab + ac + bc
    if (area < 1e-16) return
    u = ac / area
    v = ab / area
  }
  return contact(dx - u * ux - v * vx, dy - u * uy - v * vy, dz - u * uz - v * vz)
}

// Half-metre cells in the vehicle's own frame. Bake only a vehicle
// the ball actually approaches. The pilot can drive away and the
// broad phase still reuses the same small index on the next throw.
const models = new WeakMap<Mesh, Map<number, number[]>>()
const cell = (a: number, b: number, c: number) => a * 4096 + b * 64 + c
function cells(mesh: Mesh) {
  let result = models.get(mesh)
  if (result) return result
  result = new Map()
  const a = mesh.data,
    r = ballRadius
  const min = (i: number) => Math.floor(2 * (Math.min(a[i], a[i + 5], a[i + 10]) - r))
  const max = (i: number) => Math.floor(2 * (Math.max(a[i], a[i + 5], a[i + 10]) + r))
  for (let i = 0; i < a.length; i += 15) {
    const x0 = min(i),
      x1 = max(i),
      y0 = min(i + 1),
      y1 = max(i + 1),
      z0 = min(i + 2),
      z1 = max(i + 2)
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let z = z0; z <= z1; z++) {
          const key = cell(x, y, z)
          const bucket = result.get(key)
          if (bucket) bucket.push(i)
          else result.set(key, [i])
        }
  }
  models.set(mesh, result)
  return result
}

function closest(mesh: Mesh, [x, y, z]: Point, hit?: Hit) {
  const near = cells(mesh).get(cell(Math.floor(2 * x), Math.floor(2 * y), Math.floor(2 * z)))
  if (near)
    for (const i of near) {
      const q = panel(mesh.data, i, x, y, z)
      if (q && (!hit || q.depth > hit.depth)) hit = q
    }
  return hit
}

function aircraft(f: Flight, dx: number, dy: number, dz: number) {
  const turn = basis(f.yaw, f.pitch, f.roll)
  const dot = ([x, y, z]: Point) => dx * x + dy * y + dz * z
  const at: Point = [dot(turn(1, 0, 0)), dot(turn(0, 1, 0)), dot(turn(0, 0, 1))]
  if (Math.abs(at[1]) > 1.8 || at[0] > 3.1 || at[0] < -7.8) return
  const m = airframe(f)
  const hit = closest(m.shut, at, closest(m.glass, at, closest(m.body, at)))
  if (hit) {
    const [x, y, z] = turn(hit.x, hit.y, hit.z)
    return { ...hit, x, y, z, vx: f.vx, vy: f.vy }
  }
}

// Use the same model builders with the wheels included in the body.
// The cargo doors can stay open. Cache both resting positions rather
// than rebuilding a mesh or a spatial index while the ball is moving.
type Car = Flight['parking']['cars'][number] | Flight['traffic'][number] | Flight['truck']
const shells = new Map<string, Mesh>()
function roadShell(body: Car) {
  // The depot saloon and the delivery lorry share an owner, not a shell.
  const key = 'id' in body ? body.id : 'kind' in body ? (body.freight ? 'freightHaul' : body.kind) :
    body.cargoOpen ? 'openSUV' : 'player'
  let mesh = shells.get(key)
  if (!mesh) {
    mesh = new Mesh()
    if ('id' in body) {
      if (body.tray) utility(mesh, body)
      else vehicle(mesh, body.length, body.color, undefined, body.id)
    } else if ('kind' in body) {
      if (body.kind === 'timber') timber(mesh, undefined, body.freight)
      else vehicle(mesh, body.length, body.kind === 'car' ? 0x557f75 : body.kind === 'ambulance' ? 0x268476 : 0x458499)
    } else suvContact(mesh, Mesh, body.cargoOpen)
    shells.set(key, mesh)
  }
  return mesh
}

function carContact(car: Car, x: number, y: number, z: number, remaining: number) {
  const radius = 'length' in car ? car.length / 2 + 0.7 : car.cargoOpen ? 3.13 : 2.68
  if (Math.abs(x - car.x) > radius + 1 || Math.abs(y - car.y) > radius + 1 || z < car.z - 0.7 || z > car.z + 4.4)
    return
  // Road vehicles have already moved for the full tick. Test each
  // substep in the moving frame so a tailgate can't skip past a ball.
  const slide = 'slide' in car ? car.slide : 0
  const vx = car.speed * car.c - slide * car.s,
    vy = car.speed * car.s + slide * car.c
  x += vx * remaining
  y += vy * remaining
  const { local, place } = roadFrame(car)
  const at = local([x, y, z])
  if (Math.abs(at[1]) > 1.65 || Math.abs(at[0]) > radius) return
  const hit = closest(roadShell(car), at)
  if (hit) {
    const axis = place([at[0] + hit.x, at[1] + hit.y, at[2] + hit.z])
    return {
      ...hit,
      x: axis[0] - x,
      y: axis[1] - y,
      z: axis[2] - z,
      vx,
      vy,
    }
  }
}

const outside = (x: number, r: number) => x - Math.max(-r, Math.min(r, x))
function rails(x: number, y: number, z: number) {
  for (const [a, b, n, dx, dy] of fences) {
    const run = (dx ? x - a : y - b) * Math.sign(dx || dy)
    const step = Math.abs(dx || dy),
      length = n * step
    const side = dx ? y - b : x - a
    if (Math.abs(side) > 0.15 || run < -0.15 || run > length + 0.15) continue
    const post = outside(run - Math.round(run / step) * step, 0.075)
    const across = outside(side, 0.075)
    const touch = contact(dx ? post : across, dx ? across : post, outside(z - 0.53, 0.53))
    if (touch) return touch
    const edge = outside(side - 0.027, 0.027)
    const off = outside(run - length / 2, length / 2)
    const rail = contact(dx ? off : edge, dx ? edge : off, outside(z - (z < 0.65 ? 0.42 : 0.88), 0.04))
    if (rail) return rail
  }
}

export function ballContact(
  f: Flight,
  x: number,
  y: number,
  z: number,
  returning = false,
  remaining = 0,
): Hit | undefined {
  if (Math.abs(x - f.x) < 8 && Math.abs(y - f.y) < 8 && Math.abs(z - f.z - 1.45) < 3.1) {
    const hit = aircraft(f, x - f.x, y - f.y, z - f.z - 1.45)
    if (hit) return hit
  }
  const truck = carContact(f.truck, x, y, z, remaining)
  if (truck) return truck
  for (const car of f.parking.cars) {
    const hit = carContact(car, x, y, z, remaining)
    if (hit) return hit
  }
  for (const car of f.traffic) {
    const hit = carContact(car, x, y, z, remaining)
    if (hit) return hit
  }
  if (z < 1.2 && z > -0.08) {
    const hit = rails(x, y, z)
    if (hit) return hit
  }
  for (const t of nearbyTrees(x, y)) {
    if (Math.abs(t.x - x) > 0.55 || Math.abs(t.y - y) > 0.55 || z < t.z - 0.6 || z > t.z + t.h) continue
    const hit = contact(x - t.x, y - t.y, 0, ballRadius + t.h * (t.kind === 2 ? 0.025 : 0.019))
    if (hit) return hit
  }
  const load = f.cargo ?? f.stagedCargo
  if (load) {
    const hit = contact(outside(x - load.x, 1.21), outside(y - load.y, 0.72), outside(z - load.z - 0.69, 0.69))
    if (hit) return hit
  }
  const p = f.pilot
  if (returning && p.mode === 'walking') {
    const hit = person(x - p.x, y - p.y, z - p.z)
    if (hit) return hit
  }
  for (const a of f.staff) {
    if (Math.abs(a.x - x) > 0.37 || Math.abs(a.y - y) > 0.37 || a.trip?.driving || a.trip?.inside) continue
    const hit = person(x - a.x, y - a.y, z - a.z)
    if (hit) return hit
  }
}

function person(x: number, y: number, z: number) {
  const hit = contact(x, y, outside(z - 0.88, 0.69), ballRadius + (z > 1.42 ? 0.174 : 0.237))
  if (hit) hit.soft = true
  return hit
}
