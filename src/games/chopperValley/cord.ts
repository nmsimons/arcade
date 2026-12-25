import type { Point } from './flight.ts'
import type { Mesh } from './geometry.ts'

// Material coordinates run from the anchor to the tip. Only a line
// that's been touched owns particles. A taut stretch is a single exact
// constraint, leaving the slack and the unloaded tail to simulate.
export type Anchor = { x: number; y: number; top: number }
export type Load = { x: number; y: number; z: number; length: number }
export type Cord = ReturnType<typeof cord>
export type Collision = (point: Point, neighbor: Point, length: number, tail: number) => void
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export function cord(line: Anchor, height: number, length: number, spacing = 0.455) {
  const n = clamp(Math.ceil(length / spacing), 4, 32)
  const make = () =>
    Array.from({ length: n + 1 }, (_, i): Point => [line.x, line.y, height - (i * length) / n])
  const at = Float64Array.from({ length: n + 1 }, (_, i) => (length * i) / n)
  return {
    line,
    n,
    height,
    length,
    at,
    p: make(),
    old: make(),
    held: 0,
    straight: 0,
    age: 0,
    rest: 0,
    still: 0,
    against: null as Point | null,
  }
}

// A winch feeds and recovers line at its top. Keep a fixed capacity
// with a variable live prefix, resampling velocity as well as position.
// Moving the spool and paying out the same distance cancel vertically.
export function feed(r: Cord, anchor: Point, length: number) {
  const before = r.n
  const count = clamp(Math.ceil(length / 0.583), 4, r.p.length - 1)
  const change = length - r.length
  const dz = anchor[2] - r.p[0][2]
  if (change || dz || count !== before) {
    for (let j = 1; j <= count; j++) {
      // Read the source side of each interpolation before overwriting it.
      const i = count > before ? count + 1 - j : j
      const u = i / count
      const f = u * before
      const k = Math.min(before - 1, Math.floor(f))
      const s = f - k
      for (let axis = 0; axis < 3; axis++) {
        const move = axis === 2 ? dz - change * u : 0
        r.p[i][axis] = r.p[k][axis] * (1 - s) + r.p[k + 1][axis] * s + move
        r.old[i][axis] = r.old[k][axis] * (1 - s) + r.old[k + 1][axis] * s + move
      }
      r.at[i] = u * length
    }
    r.length = length
    r.n = count
    r.height = anchor[2]
    r.rest = 0
  }
  set(r.p[0], ...anchor)
  set(r.old[0], ...anchor)
}

// A change of grip moves the boundary between the loaded run and
// the free tail. Resample from the tip so releasing a swinging line
// preserves its bend and momentum instead of dropping a plumb line.
export function regrip(r: Cord, anchor: Point, length: number, upper: Point[], travel: Point) {
  const count = upper.length
  const path = upper.concat(r.p.slice(0, r.n + 1))
  const distance = [0]
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i]
    distance.push(distance[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))
  }
  const old = upper
    .map(
      ([x, y, z], i): Point => [
        x - (travel[0] * i) / count,
        y - (travel[1] * i) / count,
        z - (travel[2] * i) / count,
      ],
    )
    .concat(r.old.slice(0, r.n + 1))
  const end = distance[distance.length - 1]
  const from = count ? 0 : Math.max(0, end - length)
  // Snapshot the old nodes before feed reuses their slots.
  const samples = path.map((p, i) => [...p, ...old[i]])
  feed(r, anchor, length)
  let j = 1
  for (let i = 1; i <= r.n; i++) {
    const target = from + ((end - from) * i) / r.n
    while (j < samples.length - 1 && distance[j] < target) j++
    const s = (target - distance[j - 1]) / (distance[j] - distance[j - 1] || 1)
    for (let k = 0; k < 3; k++) {
      r.p[i][k] = samples[j - 1][k] * (1 - s) + samples[j][k] * s
      r.old[i][k] = samples[j - 1][k + 3] * (1 - s) + samples[j][k + 3] * s
    }
  }
  r.rest = r.age = r.still = 0
}

// A hand may catch a moving rope at any height, including a folded
// section. Use arc length at the intersection, not straight-line reach.
export function intercept(r: Cord, x: number, y: number, z: number, reach = 0) {
  // A raised hand can stop a slanting strand above shoulder height.
  // Test the whole link against the arm's reach during a flying catch.
  let best = reach ? reach * reach : Infinity,
    u = 0,
    v = 0,
    length = 0
  for (let i = 1; i <= r.n; i++) {
    const a = r.p[i - 1],
      b = r.p[i]
    const h = a[2] - z,
      k = b[2] - z
    let s: number
    if (reach) {
      if (Math.min(h, k) > reach || Math.max(h, k) < -reach) continue
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        dz = b[2] - a[2]
      s = clamp(
        ((x - a[0]) * dx + (y - a[1]) * dy - 2 * h * dz) / (dx * dx + dy * dy + 2 * dz * dz || 1),
        0,
        1,
      )
    } else {
      if (h * k > 0) continue
      s = h / (a[2] - b[2] || 1)
    }
    const px = a[0] + s * (b[0] - a[0]),
      py = a[1] + s * (b[1] - a[1])
    const d = (px - x) ** 2 + (py - y) ** 2 + (reach ? 2 * (h + s * (k - h)) ** 2 : 0)
    if (d >= best) continue
    best = d
    u = px
    v = py
    length = r.at[i - 1] + s * (r.at[i] - r.at[i - 1])
  }
  if (best < (reach ? reach * reach : Infinity)) return { x: u, y: v, length }
}

function set(a: Point, x: number, y: number, z: number) {
  a[0] = x
  a[1] = y
  a[2] = z
}
function place(p: Point, old: Point, x: number, y: number, z: number) {
  set(old, p[0], p[1], p[2])
  set(p, x, y, z)
}

// The link above the knot can already be on the far side of the
// jacket. In that case use the closest point on the link in plan so
// the rope goes around the pilot instead of threading through him.
export function jacket(
  b: Point,
  a: Point,
  p: { x: number; y: number; z: number },
  radius: number,
  top: number,
  dx = 0,
  dy = 0,
) {
  const bottom = p.z + 0.31
  const ceiling = p.z + top - radius
  if (b[2] > ceiling + radius || b[2] < bottom - radius) return
  const x = b[0] - p.x - dx,
    y = b[1] - p.y - dy
  const z = b[2] - clamp(b[2], bottom, ceiling)
  if (x * x + y * y + z * z > (radius + 0.55) ** 2) return
  const u = a[0] - b[0],
    v = a[1] - b[1]
  const d = u * u + v * v
  const t = d > 1e-8 ? clamp(-(x * u + y * v) / d, 0, 1) : 0
  // Against a round shoulder use the endpoint normal, not the
  // vertical extension of the jacket above the pilot.
  let nx = x + t * u,
    ny = y + t * v,
    nz = z
  let r2 = nx * nx + ny * ny + nz * nz
  if (r2 >= radius * radius) return
  if (r2 < 1e-9) {
    nx = d > 1e-8 ? v : 1
    ny = -u
    nz = 0
    r2 = nx * nx + ny * ny
  }
  const scale = (radius * Math.sqrt(r2) - x * nx - y * ny - z * nz) / r2
  if (scale <= 0) return
  b[0] += nx * scale
  b[1] += ny * scale
  b[2] += nz * scale
}

function link(a: Point, b: Point, length: number, weight: number) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2]
  const d2 = dx * dx + dy * dy + dz * dz
  if (d2 < 1e-12) return
  const error = 1 - length / Math.sqrt(d2)
  const l = weight * error,
    h = error - l
  a[0] += dx * l
  a[1] += dy * l
  a[2] += dz * l
  b[0] -= dx * h
  b[1] -= dy * h
  b[2] -= dz * h
}

// Put b on the circle where a segment of length l around a meets
// a plane. The normal points out of the contact. Keep the old bend
// direction in the plane so a line can slide along an obstacle.
function bend(a: Point, b: Point, l: number, nx: number, ny: number, nz: number, offset: number) {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2]
  const axial = x * nx + y * ny + z * nz
  let u = x - axial * nx,
    v = y - axial * ny,
    w = z - axial * nz
  let d = u * u + v * v + w * w
  if (d < 1e-12) {
    u = ny
    v = -nx
    w = 0
    d = u * u + v * v
    if (d < 1e-12) {
      u = 1
      d = 1
    }
  }
  const scale = Math.sqrt(Math.max(0, (l * l - offset * offset) / d))
  b[0] = a[0] + nx * offset + u * scale
  b[1] = a[1] + ny * offset + v * scale
  b[2] = a[2] + nz * offset + w * scale
}

// While airborne the load can move inside the pendulum's reach.
// Leave enough loose line for the remaining links to reach the hand
// even as the two fixed ends pull apart again.
function slack(r: Cord, grip: number) {
  const { p, old, at } = r
  const end = p[grip]
  for (let i = 1; i < grip; i++) {
    const a = p[i - 1],
      b = p[i]
    const x = b[0],
      y = b[1],
      z = b[2]
    const l = at[i] - at[i - 1],
      left = at[grip] - at[i]
    link(a, b, l, 0)
    if (i === grip - 1 || (end[0] - b[0]) ** 2 + (end[1] - b[1]) ** 2 + (end[2] - b[2]) ** 2 > left * left) {
      const u = end[0] - a[0],
        v = end[1] - a[1],
        w = end[2] - a[2]
      const d = Math.sqrt(u * u + v * v + w * w)
      if (d > 1e-6) {
        const offset = clamp((d * d + l * l - left * left) / (2 * d), -l, l)
        bend(a, b, l, u / d, v / d, w / d, offset)
      }
    }
    // When the far end is fixed to a hook, both ends constrain the
    // motion. Keep the actual previous position. Preserving the free
    // velocity here would launch a stationary bow on release.
    if (grip === r.n) continue
    const last = old[i]
    last[0] += b[0] - x
    last[1] += b[1] - y
    last[2] += b[2] - z
  }
}

// A Verlet step followed by alternating constraint sweeps. No mesh,
// terrain or scene queries in the solve. Re-use the same two buffers.
export function integrate(r: Cord, load: Load | undefined, dt: number, collide?: Collision, wind = 0) {
  const { n, p, old, at, length } = r
  r.age = load ? 0 : r.age + dt
  const grip = load
    ? load.length >= length - 0.001
      ? n
      : clamp(Math.round((n * load.length) / length), 1, n - 1)
    : 0
  const tight =
    !!load && Math.hypot(load.x - p[0][0], load.y - p[0][1], load.z - p[0][2]) >= load.length - 0.004
  r.straight = tight ? grip : 0
  const first = r.straight + 1
  if (load) {
    // Slide the material sample nearest the hand. This leaves the
    // spacing of the other links untouched as a climber pays out line.
    if (r.held !== grip) {
      if (r.held > 0 && r.held < n) {
        // Put the released sample back at its own material coordinate,
        // interpolating its velocity as well as its position.
        const i = r.held,
          where = (length * i) / n
        const j = where > at[i] ? i + 1 : i - 1
        const weight = (where - at[i]) / (at[j] - at[i])
        for (let k = 0; k < 3; k++) {
          p[i][k] += weight * (p[j][k] - p[i][k])
          old[i][k] += weight * (old[j][k] - old[i][k])
        }
        at[i] = where
      }
      r.held = grip
    }
    const slide = load.length - at[grip]
    at[grip] = grip === n ? length : Math.max(0.001, load.length)
    if (tight) {
      for (let i = 1; i < grip; i++) {
        const s = at[i] / at[grip],
          a = p[0]
        place(
          p[i],
          old[i],
          a[0] + (load.x - a[0]) * s,
          a[1] + (load.y - a[1]) * s,
          a[2] + (load.z - a[2]) * s,
        )
      }
    }
    place(p[grip], old[grip], load.x, load.y, load.z)
    if (slide && tight) {
      for (let k = 0; k < 3; k++) old[grip][k] += ((p[grip][k] - p[0][k]) * slide) / at[grip]
    }
  }
  const drag = Math.exp(-dt * (load ? 1.05 : 1.22 + Math.min(2.33, r.age * 0.7)))
  for (let i = first; i <= n; i++) {
    if (i === grip) continue
    const b = p[i],
      a = old[i]
    const vx = (b[0] - a[0]) * drag,
      vy = (b[1] - a[1]) * drag,
      vz = (b[2] - a[2]) * drag
    place(b, a, b[0] + vx + wind * dt * dt, b[1] + vy, b[2] + vz - 18 * dt * dt)
  }
  for (let j = 0; j < 7; j++) {
    for (let k = first; k <= n; k++) {
      const i = j % 2 ? n + first - k : k
      const w = i - 1 === grip || i === 1 ? 0 : i === grip ? 1 : 0.5
      if (i === grip && i === 1) continue
      link(p[i - 1], p[i], at[i] - at[i - 1], w)
    }
    // Long range tension stops small errors from adding up along a
    // straight fall. There is no outward force while the line is slack.
    for (let i = grip + 1; i <= n; i++) {
      const a = p[grip],
        b = p[i],
        l = at[i] - at[grip]
      const d = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2
      if (d > l * l) link(a, b, l, 0)
    }
    if (collide && (j === 1 || j === 5))
      for (let i = first; i <= n; i++) if (i !== grip) collide(p[i], p[i - 1], Infinity, at[i] - at[grip])
  }
  if (load && !tight) slack(r, grip)
  // Eliminate cumulative stretch along the free tail, most visible
  // after an abrupt catch. The end is free to follow the constraint.
  let drift = 0,
    motion = 0
  for (let i = grip + 1; i <= n; i++) {
    const a = p[i - 1],
      b = p[i],
      last = old[i]
    const x = b[0],
      y = b[1],
      z = b[2]
    const l = at[i] - at[i - 1]
    link(a, b, l, 0)
    if (collide) {
      const u = b[0],
        v = b[1],
        w = b[2]
      collide(b, a, l, at[i] - at[grip])
      if (u !== b[0] || v !== b[1] || w !== b[2]) {
        const dx = b[0] - u,
          dy = b[1] - v,
          dz = b[2] - w
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
        const offset = (dx * (b[0] - a[0]) + dy * (b[1] - a[1]) + dz * (b[2] - a[2])) / d
        if (d > 1e-6 && Math.abs(offset) < l) bend(a, b, l, dx / d, dy / d, dz / d, offset)
        else link(a, b, l, 0)
      }
    }
    const v = (b[0] - last[0]) ** 2 + (b[1] - last[1]) ** 2 + (b[2] - last[2]) ** 2
    // The last projection removes stretch, without injecting its
    // correction back as extra kinetic energy on the next tick.
    last[0] += b[0] - x
    last[1] += b[1] - y
    last[2] += b[2] - z
    const d = (b[0] - p[0][0]) ** 2 + (b[1] - p[0][1]) ** 2
    drift = Math.max(drift, d)
    motion = Math.max(motion, v)
  }
  r.still = !load && motion < 0.00000025 ? r.still + dt : 0
  r.rest = !load && drift < 0.0016 && motion < 0.000005 ? r.rest + dt : 0
  return r.rest > 0.23
}

// Both rings are scratch space. Mesh.quad consumes positions immediately.
const sides = 5
const radial = Array.from({ length: sides }, (_, k) => [
  Math.cos((2 * Math.PI * k) / sides),
  Math.sin((2 * Math.PI * k) / sides),
])
const rings = [0, 1].map(() => Array.from({ length: sides }, (): Point => [0, 0, 0]))

// One continuous five-sided sleeve shares each bend. Skip the interior
// of the loaded run when it is straight. No caps between segments.
export function sweep(
  m: Mesh,
  r: Pick<Cord, 'p' | 'n' | 'straight'>,
  radius: number,
  color: number,
  start = 0,
) {
  const { p, n } = r
  if (start >= n) return
  let last: Point[] | undefined
  let x = 1,
    y = 0,
    z = 0
  for (let i = start; i <= n; i++) {
    if (i > start && i < r.straight) continue
    const a = p[Math.max(i - 1, start)],
      b = p[Math.min(i + 1, n)]
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1
    const u = (b[0] - a[0]) / d,
      v = (b[1] - a[1]) / d,
      w = (b[2] - a[2]) / d
    const dot = x * u + y * v + z * w
    x -= dot * u
    y -= dot * v
    z -= dot * w
    if (x * x + y * y + z * z < 0.0001) {
      x = -v
      y = u
      z = 0
    }
    const scale = radius / (Math.sqrt(x * x + y * y + z * z) || 1)
    x *= scale
    y *= scale
    z *= scale
    const ring = last === rings[0] ? rings[1] : rings[0]
    for (let k = 0; k < sides; k++) {
      const c = radial[k][0],
        s = radial[k][1]
      set(
        ring[k],
        p[i][0] + c * x + s * (v * z - w * y),
        p[i][1] + c * y + s * (w * x - u * z),
        p[i][2] + c * z + s * (u * y - v * x),
      )
    }
    if (last)
      for (let k = 0; k < sides; k++) {
        const j = (k + 1) % sides
        m.quad(last[k], last[j], ring[j], ring[k], color)
      }
    last = ring
  }
}

// Position of a wrap or stopper measured along the material, even when
// its free section has doubled back on the way down.
export function along(r: Cord, distance: number): Point {
  const d = clamp(distance, 0, r.length)
  let i = clamp(Math.ceil((d / r.length) * r.n), 1, r.n)
  while (i > 1 && r.at[i - 1] > d) i--
  while (i < r.n && r.at[i] < d) i++
  const a = r.p[i - 1],
    b = r.p[i]
  const t = (d - r.at[i - 1]) / (r.at[i] - r.at[i - 1])
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}
