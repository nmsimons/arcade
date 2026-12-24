import type { Point } from './flight.ts'
import type { Day } from './daybook.ts'
import { connection, missingBall } from './lineSurvey.ts'
import type { Cell, LiveMesh, Mesh } from './geometry.ts'
import { fences, piers, spans, standby, supports, switchyards, type Span, type Support } from './powerGrid.ts'
import { lettering } from './lettering.ts'
import type { View } from './view.ts'
import { inFrame, localScale } from './visibility.ts'

const iron = 0x354349, zinc = 0xa0ada9, porcelain = 0xbfe2d7, concrete = 0xbab29e
const hazard = 0xffb427, red = 0xd94a25

function pole(m: Mesh, p: Support) {
  const { x, y, z, at, transformer } = p
  m.cone(x, y, z - .24, .195, .123, 11.89, 0x81462a, 7)
  m.cone(x, y, z, .21, .198, .92, 0x473930, 7)
  for (const h of [1, 1.36]) m.cone(x, y, z + h, .195, .195, .17, hazard, 7)
  m.tube(at(-1.68, 10.8), at(1.68, 10.8), .153, 0x633821, 4)
  for (const [a, b, h] of p.taps) {
    m.cone(a, b, h - .36, .06, .06, .35, iron, 5)
    for (const dz of [.11, .22]) m.cone(a, b, h - dz, .144, .1, .085, porcelain, 6)
  }
  if (p.riser) {
    for (const t of [-1, 0, 1]) {
      const [a, b, h] = at(t * .62, 9.15, -.38)
      for (let j = 0; j < 4; j++) m.cone(a, b, h + .12 * j, .132, .086, .074, porcelain, 6)
    }
  }
  if (transformer) {
    // An oil-filled can, a cutout and the riser to the buried services.
    const [a, b, h] = at(0, 8, .5)
    m.cone(a, b, h, .365, .365, 1.16, 0x94a7a1, 9)
    for (const dz of [0, 1.13]) m.cone(a, b, h + dz, .392, .392, .07, iron, 9)
    m.cone(a, b, h + 1.2, .1, .09, .24, porcelain, 6)
    m.tube(at(0, 0, .195), at(0, 8, .195), .053, zinc, 5)
  }
}

function substation(m: Mesh, yard: typeof switchyards[number]) {
  const { x, y, side } = yard
  m.material = 8
  m.box(x - 7, y - 5, -.19, 14, 10, .22, 0x9c9480)
  m.box(x - 6.7, y - 4.7, .03, 13.4, 9.4, .019, 0xb1a688)
  // Cable trench covers lead from the switchgear to the buried supply.
  for (let i = 0; i < 5; i++) {
    m.box(x - side * 5 - .48, y - 4.93 + .66 * i, .049, .96, .62, .052, 0x8d948e)
  }
  const restore = m.transform
  m.transform = ([a, b, c]) => side === 1 ? [x + 3.6 + a, y - 5 + b, c] : [x + 7 - b, y + 1.6 + a, c]
  m.box(-1.27, -.14, .87, 2.54, .09, .92, iron)
  m.box(-1.21, -.155, .93, 2.42, .015, .8, hazard)
  lettering(m, 'DANGER', 0, -.173, 1.13, .081, 0x231f21)
  m.transform = restore
  const u = x - side * 1.2
  // Radiator fins and a horizontal conservator above the main tank.
  m.box(u - 1.86, y - 2.1, .05, 3.72, 4.2, .22, concrete)
  m.box(u - 1.4, y - 1.92, .27, 2.8, 3.84, 2.9, 0x607977)
  m.box(u - 1.53, y - 2, 3.17, 3.06, 4, .21, iron)
  for (const s of [-1, 1]) for (let j = 0; j < 16; j++)
    m.box(u + s * 1.6 - .24, y - 1.78 + .23 * j, .52, .48, .1, 2.37, zinc)
  m.tube([u - side * .91, y - 1.7, 3.72], [u - side * .91, y + 1.7, 3.72], .36, 0x83968e, 10)
  for (const s of [-1, 0, 1]) for (let j = 0; j < 5; j++)
    m.cone(u + side * .6, y + s * 1.32, 3.43 + j * .18, .27, .14, .135, 0x85412b)
  const a = x - side * 5
  m.box(a - .67, y - 1.58, .05, 1.34, 3.16, 2.05, 0x59726a)
  for (const s of [-1, 0, 1]) {
    m.box(a - .69, y + s - .46, .21, 1.38, .92, 1.77, 0x90a69d)
    m.box(a - .71, y + s - .28, 1.5, 1.42, .56, .23, iron)
    m.box(a - .73, y + s - .11, 1.54, 1.46, .22, .15, hazard)
  }
}

function enclosure(m: Mesh, fence: typeof fences[number]) {
  const { x, y, w, d } = fence
  const start = m.data.length
  const length = 2 * Math.max(w, d)
  const at = (t: number, z: number): Point => [x + (w > d ? w * t : 0), y + (d > w ? d * t : 0), z]
  const n = Math.ceil(length / 2.5)
  for (const z of [.13, 1.92]) m.tube(at(-1, z), at(1, z), .052, iron, 4)
  for (let i = 0; i <= n; i++) {
    const t = 2 * i / n - 1
    m.tube(at(t, 0), at(t, 2.12), .081, iron, 5)
    if (i < n) for (let j = 1; j < 9; j++) {
      const u = t + j / (4.5 * n)
      m.tube(at(u, .13), at(u, 1.92), .024, 0x61716f, 4)
    }
  }
  m.part(start, fence)
}

// Small stand-alone diesel sets, distinct from the yellow liftable load.
// Each has a battery cabinet, louvred engine doors, an exhaust stack
// clear of the rack, and a south-facing pair of framed PV modules.
function generator(m: Mesh, site: typeof standby[number]) {
  const { x, y, z, size } = site
  const start = m.data.length
  const restore = m.transform
  m.transform = ([a, b, c]) => [x + a * size, y + b * size, z + c * size]
  m.material = 8
  m.box(-1.22, -.81, -.18, 2.44, 1.62, .31, concrete)
  m.box(-1.13, -.63, .13, 2.26, 1.26, .21, iron)
  m.box(-1.08, -.57, .34, 1.53, 1.14, 1.01, 0xd35428)
  m.box(-1.11, -.61, 1.35, 1.59, 1.22, .08, 0xff883b)
  m.box(.48, -.57, .34, .6, 1.14, 1.12, 0xdad9bc)
  for (const s of [-1, 1]) {
    m.box(-.99, s * .578 - .013, .49, .65, .026, .73, iron)
    for (let i = 0; i < 6; i++) m.box(-.97, s * .61 - .022, .55 + i * .115, .61, .044, .038, 0x8e4426)
    m.box(-.24, s * .58 - .015, .44, .58, .03, .78, 0xe96b30)
    m.box(-.12, s * .604 - .014, .94, .32, .028, .18, iron)
    m.box(.55, s * .583 - .015, .83, .44, .03, .46, iron)
    m.box(.62, s * .611 - .018, 1.1, .3, .036, .11, 0x80cbb3)
    m.box(.62, s * .611 - .018, .93, .11, .036, .09, hazard)
    m.box(-1.16, .28 * s - .065, .5, .092, .13, .86, iron)
    m.tube([.12 + s * .76, 0, 1.42], [.12 + s * .76, 0, 1.88], .05, zinc, 5)
  }
  m.cone(-1.11, -.28, 1.31, .067, .067, .75, iron)
  m.cone(-1.11, -.28, 2.06, .098, .035, .062, zinc)
  // On each shore a single installation serves several cottages. The
  // extra batteries and panels share the same level plinth.
  if (site.batteryBank) {
    m.box(1.22, -.81, -.18, 2.18, 1.62, .31, concrete)
    m.box(1.27, -.63, .13, 2.04, 1.26, .22, iron)
    for (const a of [1.32, 2.31]) {
      m.box(a, -.56, .35, .95, 1.12, 1.13, 0xdad9bc)
      m.box(a + .12, -.57, 1.23, .71, 1.14, .13, iron)
      m.box(a + .19, -.58, .56, .57, 1.16, .33, 0x6e827e)
      m.box(a + .39, -.59, 1.01, .17, 1.18, .11, hazard)
      m.tube([a + .45, 0, 1.48], [a + .45, 0, 1.88], .05, zinc, 5)
    }
  }
  const panel = (a: number, b: number, c = 0): Point => [a, b, 1.88 - b * .37 + c]
  for (const left of site.batteryBank ? [-.94, .15, 1.24, 2.33] : [-.94, .15]) {
    m.quad(panel(left, -.73), panel(left + 1.06, -.73), panel(left + 1.06, .73), panel(left, .73), 0xd3dcdf)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) {
      const a = left + .035 + i * .251, b = -.69 + j * .234
      m.quad(panel(a, b, .012), panel(a + .236, b, .012), panel(a + .236, b + .22, .012),
        panel(a, b + .22, .012), (i + j) % 3 ? 0x143558 : 0x1e456d)
    }
  }
  m.transform = restore
  m.part(start, site)
}

export function gridModels(cell: Cell) {
  for (const { x, y, w, d, h } of piers) {
    const m = cell(x, y)
    m.material = 8
    m.box(x - w, y - d, h - 1.58, w * 2, d * 2, 1.58, concrete)
  }
  for (const p of supports) {
    const m = cell(p.x, p.y)
    const start = m.data.length
    m.material = 8
    for (const { a, b, radius } of p.frame) {
      const paint = radius < .06 ? iron : radius < .1 ? 0x526369 : 0x89999b
      m.tube(a, b, radius, paint, 4)
    }
    if (p.kind === 'pole') pole(m, p)
    else {
      for (const [i, [x, y, z]] of p.taps.entries()) {
        const up = p.kind === 'tower' && i === 1 ? -1 : 1
        for (let i = 0; i < 5; i++) m.cone(x, y, z + up * (.1 + .185 * i), .275, .196, .125, porcelain, 7)
      }
      if (p.terminal) for (const t of [-1, 0, 1]) {
        const [x, y] = p.at(t * 2.45, 0)
        m.cone(x, y, .05, .26, .26, 2.55, iron)
        for (let k = 0; k < 8; k++) m.cone(x, y, 2.66 + k * .18, .3, .17, .14, 0x95502f)
      }
      if (p.kind === 'tower') {
        for (const s of [-1, 1]) {
          m.tube(p.at(s * 3.7, 23), p.at(s * 5.18, 23), .24, red, 6)
          m.tube(p.at(s * 3.1, 23), p.at(s * 3.7, 23), .23, 0xfff3d2, 6)
        }
        m.material = 28
        m.cone(p.x, p.y, p.z + 27.06, .17, .14, .22, 0xff4422)
        m.material = 8
      }
    }
    m.part(start, p)
  }
  for (const yard of switchyards) substation(cell(yard.x, yard.y), yard)
  for (const fence of fences) enclosure(cell(fence.x, fence.y), fence)
  for (const site of standby) generator(cell(site.x, site.y), site)
}

// Keep the conductor to one art pixel in flight. A separate highlight
// would break into a dotted line at this scale. Use the same surveyed
// centreline for the near and far ends and let depth hide it behind trees.
function cable(m: LiveMesh, v: View, points: Point[], radius: number, color: number) {
  let lastA: Point | undefined, lastB: Point | undefined
  // Reuse neighbouring projections for the screen-space tangent.
  let before = v.project(...points[0]), here = before
  for (let i = 0; i < points.length; i++) {
    const [x, y, z] = points[i]
    const after = i + 1 < points.length ? v.project(...points[i + 1]) : here
    const dx = after.x - before.x, dy = after.y - before.y
    before = here
    here = after
    const pixel = 1 / (m.pixelsPerMetre * localScale(v, x, y, z))
    const width = Math.max(radius, Math.min(.2, pixel * .45))
    const k = width / (Math.hypot(dx, dy) || 1)
    const u = (dy * v.c - dx * v.sin * v.s) * k
    const w = (dy * v.s + dx * v.sin * v.c) * k
    const h = dx * v.cos * k
    const left: Point = [x - u, y + w, z - h], right: Point = [x + u, y - w, z + h]
    if (lastA && lastB) m.quad(lastA, left, right, lastB, color)
    lastA = left
    lastB = right
  }
}

function spanInFrame(v: View, { start, end, high }: Span) {
  const reach = Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z) / 2
  return inFrame(v, (start.x + end.x) / 2, (start.y + end.y) / 2, (start.z + end.z) / 2 + (high ? 19 : 11), reach + 12)
}

// Blend after the aircraft, sling and scenery have filled the depth buffer.
// The fractional part sets coverage close to the pilot. A distant span
// should recede into the landscape without leaving a solid black shadow.
export function drawWires(m: LiveMesh, v: View, night: boolean) {
  m.transform = p => p
  for (const span of spans) {
    if (!spanInFrame(v, span)) continue
    // Dark tower lines need more contrast against the sunlit treetops.
    // Keep the lighter night wires and street lines at their usual opacity.
    m.material = span.high ? (night ? 28.52 : 28.62) : 28.39
    for (const w of span.wires) cable(m, v, w, span.wireRadius, night ? 0x687e8c : 0x0e171c)
  }
  m.material = 0
}

// Only the apparent radius changes with the lens. Bake the five bands
// once, then place the same model along each marked span.
export function wireMarker(m: Mesh) {
  m.material = 8
  m.cone(0, 0, -1, .32, .85, .5, 0xe54510, 8)
  m.cone(0, 0, -.5, .85, 1, .4, 0xff580f, 8)
  m.material = 28
  m.cone(0, 0, -.1, 1, 1, .2, 0xffedbd, 8)
  m.cone(0, 0, .1, 1, .85, .4, 0xff6011, 8)
  m.cone(0, 0, .5, .85, .32, .5, 0xff8416, 8)
  return m
}

// The tool works on the outer insulator's suspension clamp. Swap the
// heat-stained parts for a clean galvanised saddle when Ken signs off.
function serviceClamp(m: LiveMesh, v: View, day: Day) {
  const job = day.jobs.find(j => j.terms?.line === 'connection')
  if (!job) return
  const { fitting: [x, y, z], yaw } = connection(day)
  if (!inFrame(v, x, y, z, 1) || m.pixelsPerMetre * localScale(v, x, y, z) < 6) return
  const c = Math.cos(yaw), s = Math.sin(yaw)
  m.transform = ([u, a, h]) => [x + c * u - s * a, y + s * u + c * a, z + h]
  m.material = 8
  m.tube([-.47, 0, 0], [.47, 0, 0], .16, job.visits ? 0xd6e4de : 0x643525, 6)
  for (const u of [-.28, .28]) {
    m.box(u - .06, -.19, -.21, .12, .38, .35, job.visits ? zinc : 0xba622e)
    m.tube([u, -.23, -.08], [u, .23, -.08], .063, iron, 5)
  }
}

export function drawWireMarkers(m: LiveMesh, v: View, marker: Mesh, day?: Day) {
  const gap = missingBall(day)
  if (day?.morning.season) serviceClamp(m, v, day)
  for (const span of spans) {
    if (!span.balls.length || !spanInFrame(v, span)) continue
    const { balls, ballRadius } = span
    for (const ball of balls) {
      if (ball === gap) continue
      const [x, y, z] = ball
      // Leave room for a marker outside the picture to cast its shadow.
      if (!inFrame(v, x, y, z, 2 + 1.6 * z)) continue
      // In the inspection optics even the longest span must show all
      // its remaining balls clearly on a small screen.
      const visible = 2.5 / (m.pixelsPerMetre * localScale(v, x, y, z))
      const r = Math.max(ballRadius, v.survey ? visible : Math.min(.92, visible))
      m.transform = ([a, b, c]) => [x + a * r, y + b * r, z + c * r]
      m.stamp(marker)
    }
  }
  m.transform = p => p
  m.material = 0
}
