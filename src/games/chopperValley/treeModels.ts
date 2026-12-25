import type { Point } from './flight.ts'

// One eight-metre master for each species, with three simpler shapes for
// distance. Changing which way we look must never change the outline of a
// crown, so nothing is ever swapped. Every corner knows where it belongs in
// all four shapes. The vertex shader slides it to the next one as the tree
// shrinks on screen, and a triangle is only dropped once it has no area left.
export const treeLevels = 4
type Spot = readonly [Point, Point, Point, Point]
type Paint = readonly [number, number, number, number]
type Corner = { at: Spot; paint: Paint; kind: number }

// Height of the whole tree in art pixels at which each shape gives way to
// the next. The slide starts a little closer in and is over by this size. The
// loose crown of a broadleaf shows its lumps for longer than a pine its boughs.
export const treeSteps = [[36, 16, 8], [36, 16, 8], [30, 13, 7]] as const
export const treeSlide = 1.45

// Position, paint and kind as in every other mesh, then the position and
// paint of the same corner in the next shape.
export const treeStride = 9

const tau = 2 * Math.PI
const wood = 68, leaf = 100
const bark = 0x67503a

function model(kind: number) {
  const corners: Corner[] = []
  const triangle = (at: readonly [Spot, Spot, Spot], paint: Paint, material: number) => {
    for (const spot of at) corners.push({ at: spot, paint, kind: material })
  }
  const quad = (a: Spot, b: Spot, c: Spot, d: Spot, paint: Paint, material: number) => {
    triangle([a, b, c], paint, material)
    triangle([c, d, a], paint, material)
  }
  const fan = (ring: Spot[], tip: Spot, paint: Paint) => {
    for (let i = 0; i < ring.length; i++) triangle([ring[i], ring[(i + 1) % ring.length], tip], paint, leaf)
  }
  const plain: Paint = [bark, bark, bark, bark]
  // A detail that has served its purpose closes up on a point inside the tree.
  const into = (p: Point, q: Point): Spot => [p, q, q, q]
  const round = (p: Point, width: number, k: number, sides: number): Point =>
    [p[0] + width * Math.cos(tau * k / sides), p[1] + width * Math.sin(tau * k / sides), p[2]]

  // End caps would be buried in the soil or the crown. Taper each
  // fork into its branch, keeping the wood visible through the gaps.
  function limb(a: Point, b: Point, r: number, top: number, sides: number) {
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides
      quad(into(round(a, r, k, sides), a), into(round(a, r, next, sides), a),
        into(round(b, top, next, sides), b), into(round(b, top, k, sides), b), plain, wood)
    }
  }
  // The trunk stays rooted at every level but the last, as a spike of three
  // sides that ends out of sight in the crown.
  function trunk(a: Point, b: Point, r: number, top: number, foot: number, tip: Point) {
    const low = (k: number): Spot => {
      const corner = round(a, foot, [0, 0, 1, 1, 2][k], 3)
      return [round(a, r, k, 5), corner, corner, tip]
    }
    for (let k = 0; k < 5; k++) {
      const next = (k + 1) % 5
      quad(low(k), low(next), into(round(b, top, next, 5), tip), into(round(b, top, k, 5), tip), plain, wood)
    }
  }
  // The broadleaf crowns have a closed shell. Only these thin fins
  // need a second winding when we skip the hidden faces of those trees.
  function fin(a: Point, b: Point, c: Point, color: number) {
    const paint: Paint = [color, color, color, color]
    const at = [a, b, c].map(p => into(p, [0, 0, -.1])) as [Spot, Spot, Spot]
    triangle(at, paint, wood)
    if (kind === 2) triangle([at[2], at[1], at[0]], paint, wood)
  }
  // Flared roots hold the trunk against sloping ground.
  for (let i = 0; i < (kind === 2 ? 4 : 2); i++) {
    const a = 2.4 * i + kind,
      c = Math.cos(a),
      s = Math.sin(a)
    const r = 0.45 + 0.25 * Math.sin(3.7 * i + kind)
    const foot: Point = [c * r, s * r, -0.06],
      knee: Point = [0.1 * c, 0.1 * s, 0.81]
    for (const d of [-1, 1]) {
      fin(foot, [0.14 * c - d * 0.16 * s, 0.14 * s + d * 0.16 * c, -0.11], knee, bark)
    }
    if (i % 2) continue
    for (let j = -1; j <= 1; j++) {
      const x = 0.58 * c - 0.14 * s * j,
        y = 0.58 * s + 0.14 * c * j
      const shade = j === 0 ? 0x8e964c : 0x6d803f
      fin(
        [x + 0.11 * s, y - 0.11 * c, -0.03],
        [x - 0.11 * s, y + 0.11 * c, -0.03],
        [x + 0.25 * c - 0.23 * j * s, y + 0.25 * s + 0.23 * j * c, 0.44 + 0.12 * Math.cos(j * 3 + i)],
        shade,
      )
    }
  }
  if (kind === 2) broadleaf()
  else conifer(kind === 1)

  function broadleaf() {
    // A spreading fork carries several overlapping masses. Stagger the
    // shoulders so each side of the tree has a different silhouette.
    const heart: Point = [.08, -.05, 5.2]
    trunk([0, 0, -.57], [.08, -.05, 2.68], .305, .181, .34, heart)
    limb([.08, -.05, 2.6], [.39, -.23, 6.07], .18, .085, 4)
    const colors = [0x426437, 0x527642, 0x6c8b45, 0x87a34d]
    for (let i = 0; i < 7; i++) {
      const angle = 2.4 * i
      const r = [1.48, 1.38, 1.59, 1.42, 1.53, 1.34, 1.46][i]
      const dist = 1.62 + 0.64 * Math.sin(1 + i * 1.5) - 0.14 * i
      const x = Math.cos(angle) * dist,
        y = Math.sin(angle) * dist,
        z = 4.18 + i * 0.387
      if (i < 5) limb([.06, -.04, 1.94 + .18 * i], [x, y, z], .18, .062, 3)
      const n = 4
      const point = (width: number, h: number, phase: number, j: number): Point => {
        const a = angle + (tau * j) / n + phase
        const w = width * r * (1 + 0.12 * Math.sin(j * 5 + i))
        return [x + w * Math.cos(a), y + 0.9 * w * Math.sin(a), z + h * r * 0.88 + 0.21 * Math.cos(a * 2)]
      }
      // The last three masses swell to carry the whole crown in the distance,
      // each with its own sunlit top. The others close up inside them. At the
      // end only the highest one is left.
      const lobe = lobes[i - 4], rounded = i > 4, host = i === 6
      const around = (width: number, h: number, phase: number, j: number): Point => {
        const a = angle + (tau * j) / n + phase
        return [lobe.x + lobe.r * width * Math.cos(a), lobe.y + lobe.r * width * Math.sin(a), lobe.z + lobe.r * h]
      }
      const last = (j: number): Point => {
        const a = angle + (tau * j) / n
        return [diamond.x + diamond.edge.r * Math.cos(a), diamond.edge.r * Math.sin(a), diamond.edge.z]
      }
      const pole = (z: number): Point => [diamond.x, 0, z]
      const band = Math.floor(i / 3)
      const low: Point = [x * .84, y * .84, z - .76 * r], high: Point = [x * .93, y * .93, z + .735 * r]
      const crown: Point = [x * .93, y * .93, z + shoulder.top * r]
      const edge = Array.from({ length: n }, (_, j): Spot => {
        const near = point(1.06, -.1, 0, j)
        return [near, rounded ? near : point(shoulder.width, shoulder.lift, 0, j),
          lobe ? around(1.06, -.1, 0, j) : heart, host ? last(j) : heart]
      })
      const top = Array.from({ length: n }, (_, j): Spot => {
        const near = point(.68, .553, -.69, j)
        return [near, rounded ? near : crown, lobe ? host ? around(.68, .5, -.69, j) : around(0, .84, 0, j) : heart, host ? pole(diamond.top) : heart]
      })
      const far = farPaint.broadleaf, tone = lobe?.paint ?? far
      const under: Paint = [colors[band], sheltered(colors[band]), tone[0], far[0]]
      const over: Paint = [colors[band + 1], colors[band + 1], tone[1], far[1]]
      fan(edge.slice().reverse(), [low, low, lobe ? around(0, -.8, 0, 0) : heart, host ? pole(diamond.low) : heart], under)
      for (let j = 0; j < n; j++) {
        const next = (j + 1) % n
        quad(edge[j], edge[next], top[next], top[j], over, leaf)
      }
      fan(top, [high, rounded ? high : crown, lobe ? around(0, .84, 0, 0) : heart, host ? pole(diamond.top) : heart], over)
    }
  }

  function conifer(tall: boolean) {
    const shape = tall ? spires.tall : spires.short
    const heart: Point = [0, 0, 5.4]
    trunk([0, 0, -.8], [0, 0, 5.42], .263, .061, .29, heart)
    const shades = tall
      ? [0x2e523e, 0x365f48, 0x3f704e, 0x528455, 0x699556]
      : [0x39573e, 0x426445, 0x507749, 0x638a4a, 0x80a150]
    const paints = tall ? farPaint.tall : farPaint.short
    // Branches sweep up toward the leader, with gaps between the low
    // boughs. The uppermost spray tapers into a single sunlit shoot.
    for (let j = 0; j < 5; j++) {
      const z = (tall ? 1.99 : 1.47) + j * (tall ? 0.98 : 1.04)
      const width = (tall ? 1.77 : 2.08) * (1 - j * 0.139)
      const x = (tall ? -0.078 : 0.067) * j
      const lobes = j % 2 ? 4 : 5
      // Two skirts carry the outline of all five, then one cone does.
      const tier = j === 0 ? shape.low : j === 3 ? shape.high : undefined
      const distant = (k: number): Point => {
        if (!tier) return heart
        const a = (tau * k) / lobes + 1.83 * j + kind
        return [tier.x + Math.cos(a) * tier.r, Math.sin(a) * tier.r, tier.z]
      }
      const last = (k: number): Point => {
        if (j) return shape.cone.tip
        const a = (tau * (k % 4)) / 4 + kind
        return [Math.cos(a) * shape.cone.r, Math.sin(a) * shape.cone.r, shape.cone.z]
      }
      const skirt: Spot[] = []
      for (let k = 0; k < lobes; k++) {
        const a = (tau * k) / lobes + 1.83 * j + kind
        const r = width * (1 + 0.19 * Math.cos(k * 2.45 + 3 * j))
        const drop = 0.26 * Math.cos(k * 4.15 + j)
        // Without its notches a skirt would cover more sky. Draw the
        // points in by as much as the filled gaps add.
        const fill = r * (lobes === 5 ? .9 : .96)
        const tip: Point = [x + Math.cos(a) * fill, Math.sin(a) * fill, z + drop * .8 + .12]
        skirt.push([[x + Math.cos(a) * r, Math.sin(a) * r, z + drop], tip, distant(k), last(k)])
        const b = a + (tau * 0.43) / lobes
        skirt.push([[x + Math.cos(b) * width * 0.66, Math.sin(b) * width * 0.66, z + 0.37 + drop * 0.43], tip, distant(k), last(k)])
      }
      const tip: Point = [x + 0.095, 0.083, Math.min(8, z + 2.68)]
      const peak = tier ? tier.tip : heart
      const paint = shades[j], far = paints[j === 0 ? 0 : 1]
      fan(skirt, [tip, tip, peak, shape.cone.tip], [paint, paint, tier ? far : paint, paints[2]])
    }
  }
  return corners
}

const shoulder = { width: 1.13, lift: 0, top: .92 }
// Where the last three masses settle to stand in for all seven.
const lobes = [
  { x: -1.32, y: -.2, z: 4.75, r: 2.06, paint: [0x375232, 0x5f8040] },
  { x: 1.38, y: -.72, z: 5.0, r: 2.02, paint: [0x3a5533, 0x638442] },
  { x: .12, y: .92, z: 5.85, r: 2.02, paint: [0x3f5a38, 0x749349] },
]
const diamond = { x: .1, low: 2.4, edge: { r: 3.2, z: 5.05 }, top: 7.75 }
const spires = {
  short: {
    low: { x: 0, r: 1.93, z: 1.55, tip: [.1, .04, 6.5] as Point },
    high: { x: .2, r: 1.31, z: 4.35, tip: [.3, .06, 8] as Point },
    cone: { r: 2.08, z: 1.5, tip: [.2, .04, 8] as Point },
  },
  tall: {
    low: { x: 0, r: 1.67, z: 2.05, tip: [-.05, .04, 6.9] as Point },
    high: { x: -.2, r: 1.13, z: 4.6, tip: [-.2, .06, 8] as Point },
    cone: { r: 1.8, z: 1.85, tip: [-.1, .04, 8] as Point },
  },
}
// Averages of the tiers each shape stands in for, including the shaded wood
// that shows between the boughs up close.
const farPaint = {
  short: [0x4a6e48, 0x6a8f4c, 0x5b7e4c],
  tall: [0x3a654a, 0x588756, 0x48744f],
  broadleaf: [0x405536, 0x718c47],
}

// The limbs darken a broadleaf crown from below. Leave its sunlit top alone.
const sheltered = (paint: number) => [16, 8, 0].reduce((out, k) => out | Math.round(((paint >> k) & 255) * .82) << k, 0)

const packed = new Map<number, Float32Array>()

// The corners of one shape, each with its place in the next.
export function treeModel(kind: number, level = 0) {
  const key = kind * treeLevels + level
  const ready = packed.get(key)
  if (ready) return ready
  const corners = model(kind), out: number[] = []
  const next = Math.min(level + 1, treeLevels - 1)
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = [corners[i], corners[i + 1], corners[i + 2]]
    if (level && area(a.at[level], b.at[level], c.at[level]) < 1e-7) continue
    for (const corner of [a, b, c])
      out.push(...corner.at[level], corner.paint[level], corner.kind, ...corner.at[next], corner.paint[next])
  }
  const data = new Float32Array(out)
  packed.set(key, data)
  return data
}

function area(a: Point, b: Point, c: Point) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
}

// Height on screen in art pixels, from the true distance to the eye. Turning
// on the spot leaves every tree exactly as it was. The overhead view has no
// eye, and gives every tree the scale of the map.
export type TreeEye = { x: number; y: number; z: number; lens: number; scale: number }
export function treeEye(v: { centerX: number; centerY: number; centerZ: number; s: number; c: number; sin: number; cos: number; zoom: number },
  lens: number, density: number): TreeEye {
  return {
    x: v.centerX * lens + v.s * v.cos, y: v.centerY * lens + v.c * v.cos, z: v.centerZ * lens + v.sin,
    lens, scale: v.zoom * density,
  }
}
export function treeSize(e: TreeEye, x: number, y: number, z: number, h: number) {
  const dx = x * e.lens - e.x, dy = y * e.lens - e.y, dz = z * e.lens - e.z
  return e.scale * h / Math.max(.001, Math.sqrt(dx * dx + dy * dy + dz * dz))
}
export function treeLevel(size: number, kind: number) {
  const steps = treeSteps[kind]
  return size >= steps[0] ? 0 : size >= steps[1] ? 1 : size >= steps[2] ? 2 : 3
}
// How far a tree has slid into its next shape. Finish just before the swap
// so rounding on the GPU can never leave the two out of step.
export function treeMorph(size: number, level: number, kind: number) {
  const step = treeSteps[kind][level]
  if (!step) return 0
  const t = Math.min(1, Math.max(0, (step * treeSlide - size) / (step * (treeSlide - 1.01))))
  return t * t * (3 - 2 * t)
}
