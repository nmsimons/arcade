import { basis, utilitySkids, type Point } from './aircraft.ts'
import type { Flight } from './flight.ts'
import { nearGrid, type Member } from './powerGrid.ts'
import { deckEdge, missingBall, workerSide, workerX } from './lineSurvey.ts'
import type { Cargo } from './tether.ts'

const delta = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const lerp = (a: Point, b: Point, t: number): Point => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
// Keep each sample closer than the combined thickness of the thinnest
// town wire and either a blade or the sling, even on a fast crossing.
const sweepStep = .075

// Clip the member, not just its endpoints. All intervals are fractions
// along the same world segment, even after changing to the aircraft frame.
function box(a: Point, b: Point, r: number, lo: Point, hi: Point) {
  let first = 0, last = 1
  for (let i = 0; i < 3; i++) {
    const d = b[i] - a[i]
    if (Math.abs(d) < 1e-9) {
      if (a[i] < lo[i] - r || a[i] > hi[i] + r) return
    } else {
      const u = (lo[i] - r - a[i]) / d, v = (hi[i] + r - a[i]) / d
      first = Math.max(first, Math.min(u, v))
      last = Math.min(last, Math.max(u, v))
      if (first > last) return
    }
  }
  return (first + last) / 2
}

// Intersect the whole rotating disc. A shallow, nearly parallel span
// can cross a blade far from the hub and between every rim sample.
function disc(a: Point, b: Point, normal: Point, radius: number, r: number) {
  const h = dot(a, normal), d = delta(b, a), dh = dot(d, normal)
  const half = r + .035
  let first = 0, last = 1
  if (Math.abs(dh) < 1e-9) {
    if (Math.abs(h) > half) return
  } else {
    const mid = -h / dh, reach = half / Math.abs(dh)
    first = Math.max(0, mid - reach)
    last = Math.min(1, mid + reach)
    if (first > last) return
  }
  const lengthSq = dot(d, d) - dh * dh
  const t = lengthSq < 1e-9 ? first : Math.min(last, Math.max(first, (h * dh - dot(a, d)) / lengthSq))
  const p = lerp(a, b, t)
  if (dot(p, p) - (h + dh * t) ** 2 <= (radius + r) ** 2) return t
}

function nearby({ a, b, radius }: Member, x: number, y: number, z: number, w: number, low: number, high: number) {
  return x >= Math.min(a[0], b[0]) - w - radius && x <= Math.max(a[0], b[0]) + w + radius &&
    y >= Math.min(a[1], b[1]) - w - radius && y <= Math.max(a[1], b[1]) + w + radius &&
    z >= Math.min(a[2], b[2]) - high - radius && z <= Math.max(a[2], b[2]) + low + radius
}

export function beforeGridMove(f: Flight) {
  const local = !f.region && nearGrid(f.x, f.y)
  if (!local) return
  const gap = missingBall(f.day)
  const members = local.filter(m => !(m.a === m.b && m.a === gap) && nearby(m, f.x, f.y, f.z, 9, 5, 9))
  if (!members.length) return
  const { x, y, z, yaw, pitch, roll, discPitch, discRoll } = f
  return { members, x, y, z, yaw, pitch, roll, discPitch, discRoll }
}

type Strike = 'Rotor strike' | 'Tail strike' | 'Obstacle strike'
type Hit = { point: Point; part: Strike; live: boolean; overhead: boolean }
export function aircraftContact(f: Flight, from: NonNullable<ReturnType<typeof beforeGridMove>>): Hit | undefined {
  const { tail, nose, aft, rotor } = f.aircraft
  // Bound travel at the tips as well as the centre. Slice motion more
  // finely than a wire plus the blade thickness, including in a hover.
  const turn = Math.abs(f.yaw - from.yaw) + Math.abs(f.pitch - from.pitch) + Math.abs(f.roll - from.roll) +
    Math.abs(f.discPitch - from.discPitch) + Math.abs(f.discRoll - from.discRoll)
  const travel = Math.hypot(f.x - from.x, f.y - from.y, f.z - from.z) + 8 * turn
  const steps = Math.max(1, Math.ceil(travel / sweepStep))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const origin: Point = [mix(from.x, f.x, t), mix(from.y, f.y, t), mix(from.z, f.z, t) + 1.45]
    const yaw = mix(from.yaw, f.yaw, t)
    const body = basis(yaw, mix(from.pitch, f.pitch, t), mix(from.roll, f.roll, t))
    const normal = basis(yaw, mix(from.discPitch, f.discPitch, t), mix(from.discRoll, f.discRoll, t))(0, 0, 1)
    const forward = body(1, 0, 0), right = body(0, 1, 0), up = body(0, 0, 1)
    const mast = body(0, 0, 1.65)
    const local = (p: Point): Point => [dot(p, forward), dot(p, right), dot(p, up)]
    for (const m of from.members) {
      const { a, b, radius: r, kind } = m
      const live = kind === 'power line'
      const overhead = a[0] !== b[0] || a[1] !== b[1]
      const u = delta(a, origin), v = delta(b, origin)
      const blade = disc(delta(u, mast), delta(v, mast), normal, rotor, r)
      if (blade !== undefined) return { point: lerp(a, b, blade), part: 'Rotor strike', live, overhead }
      const p = local(u), q = local(v)
      if (f.linePlatform) {
        const edge = deckEdge(f.linePlatform), side = workerSide(f.linePlatform), x = workerX(f.linePlatform)
        const platform = box(p, q, r, [-1.34, .98, -1.43], [-.05, edge, -1.25]) ??
          box(p, q, r, [x - .36, side - .2, -1.25], [x + .35, side + .33, .65])
        if (platform !== undefined) return { point: lerp(a, b, platform), part: 'Obstacle strike', live, overhead }
      }
      if (Math.min(p[1], q[1]) > 1.2 + r || Math.max(p[1], q[1]) < -1.2 - r ||
        Math.min(p[2], q[2]) > 2.2 + r || Math.max(p[2], q[2]) < -1.45 - r) continue
      const hub: Point = [tail, .24, .62]
      const rear = disc(delta(p, hub), delta(q, hub), [0, 1, 0], .86, r) ??
        box(p, q, r, [tail - .37, -.1, -.3], [tail + .48, .1, 2.12]) ??
        box(p, q, r, [tail, -.29, .19], [aft, .29, .78]) ??
        box(p, q, r, [-5.8, -1.15, .44], [-5.17, 1.15, .58])
      if (rear !== undefined) return { point: lerp(a, b, rear), part: 'Tail strike', live, overhead }
      const cabin = box(p, q, r, [aft, -1.02, -.86], [nose - .55, 1.02, .9]) ??
        box(p, q, r, [nose - .55, -.72, -.66], [nose, .72, .47]) ??
        box(p, q, r, [-1.81, -.48, .89], [.5, .48, 1.26]) ??
        box(p, q, r, [-.15, -.15, 1.25], [.15, .15, 1.65])
      if (cabin !== undefined) return { point: lerp(a, b, cabin), part: 'Obstacle strike', live, overhead }
      const frame = { a: p, b: q, radius: r, kind }
      for (const [start, end, width] of utilitySkids) {
        const skid = snag(frame, start, end, width)
        if (skid !== undefined) return { point: lerp(a, b, skid), part: 'Obstacle strike', live, overhead }
      }
    }
  }
}

// Closest points on two finite segments. A marker ball is a zero-length
// segment. Handle parallel and folded lengths without dividing by zero.
function snag(m: Member, a: Point, b: Point, radius: number) {
  const u = delta(m.b, m.a), v = delta(b, a), w = delta(m.a, a)
  const l = dot(u, u), n = dot(v, v), s = dot(u, v), d = dot(w, u), e = dot(w, v)
  const det = l * n - s * s
  const clamp = (t: number) => Math.max(0, Math.min(1, t))
  let t = det > 1e-12 ? clamp((s * e - n * d) / det) : 0
  const h = n ? clamp((s * t + e) / n) : 0
  if (l) t = clamp((s * h - d) / l)
  const p = lerp(m.a, m.b, t), gap = delta(p, lerp(a, b, h))
  if (dot(gap, gap) <= (m.radius + radius) ** 2) return t
}

export function beforeSlingMove(q: Cargo, day?: Flight['day']) {
  const local = nearGrid(q.x, q.y)
  if (!local) return
  const gap = missingBall(day)
  const members = local.filter(m => !(m.a === m.b && m.a === gap) && nearby(m, q.x, q.y, q.z, 12, 10, 14))
  if (!members.length) return
  const origin: Point = [q.x, q.y, q.z]
  // Capture the span before the hook and the load move to their next positions.
  const line = q.line?.p.slice(0, q.line.n + 1).map((p): Point => [...p])
  return { members, origin, line, taut: q.line && q.line.straight === q.line.n }
}

export function slingContact(q: Cargo, from: NonNullable<ReturnType<typeof beforeSlingMove>>, eyeHeight: number) {
  const end: Point = [q.x, q.y, q.z]
  const cord = q.line
  // Re-index by length when the empty hook changes to a full sling.
  // Otherwise the new end particles have no matching previous sample.
  let line = from.line
  if (line && cord && line.length !== cord.n + 1) {
    const old = line
    line = Array.from({ length: cord.n + 1 }, (_, i) => {
      const f = i * (old.length - 1) / cord.n, j = Math.min(old.length - 2, Math.floor(f))
      return lerp(old[j], old[j + 1], f - j)
    })
  }
  // Cull the entire motion against the actual envelope of this swing.
  // The loose ten-metre bound alone admits most of a nearby lattice.
  const lo: Point = [-1.2, -.82, 0], hi: Point = [1.2, .82, eyeHeight + .09]
  for (let k = 0; k < 3; k++) {
    lo[k] += Math.min(end[k], from.origin[k])
    hi[k] += Math.max(end[k], from.origin[k])
  }
  const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  let travel = distance(from.origin, end)
  const stride = cord && from.taut && cord.straight === cord.n ? cord.n : 1
  if (line && cord) for (let i = 0; i <= cord.n; i += stride) {
    travel = Math.max(travel, distance(line[i], cord.p[i]))
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], line[i][k], cord.p[i][k])
      hi[k] = Math.max(hi[k], line[i][k], cord.p[i][k])
    }
  }
  const members = from.members.filter(m => box(m.a, m.b, m.radius + .04, lo, hi) !== undefined)
  if (!members.length) return
  const steps = Math.max(1, Math.ceil(travel / sweepStep))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, p = lerp(from.origin, end, t)
    const eye: Point = [p[0], p[1], p[2] + eyeHeight]
    for (const m of members) {
      const a = delta(m.a, p), b = delta(m.b, p)
      const k = box(a, b, m.radius, [-1.2, -.82, 0], [1.2, .82, 1.55])
      if (k !== undefined) return { point: lerp(m.a, m.b, k), part: q.lift === 'timber' ? 'Timber' : q.lift === 'deck' ? 'Decking' : 'Generator', kind: m.kind }
      const ring = box(a, b, m.radius, [-.14, -.14, eyeHeight - .09], [.14, .14, eyeHeight + .09])
      if (ring !== undefined) return { point: lerp(m.a, m.b, ring), part: 'Bridle', kind: m.kind }
      for (const x of [-1.08, 1.08]) for (const y of [-.7, .7]) {
        const knot = snag(m, eye, [p[0] + x, p[1] + y, p[2] + 1.54], .036)
        if (knot !== undefined) return { point: lerp(m.a, m.b, knot), part: 'Bridle', kind: m.kind }
      }
      if (!line || !cord) continue
      let prev = lerp(line[0], cord.p[0], t)
      for (let j = stride; j <= cord.n; j += stride) {
        const next = lerp(line[j], cord.p[j], t)
        const knot = snag(m, prev, next, .036)
        if (knot !== undefined) return { point: lerp(m.a, m.b, knot), part: 'Tether', kind: m.kind }
        prev = next
      }
    }
  }
}
