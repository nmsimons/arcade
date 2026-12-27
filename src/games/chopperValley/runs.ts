import { minCliffIncidence, radii } from './shadowAtlas.ts'
import type { View } from './view.ts'
import { inverseFocal, panMargin } from './visibility.ts'

// A receiver only looks at the next shadow map once it is two thirds of the
// way across the last. Caster and receiver share the same spot in the light's
// own plane, so anything that lands wholly inside that square can be left out
// of the wider map without changing a pixel. Allow for the width of the filter.
export const cascadeInner = radii.map((_, i) => i ? radii[i - 1] * .64 : 0)

// Split a mesh into short runs of consecutive triangles, each with its own
// bounds. A pass can then skip the far side of a building, or the crew beyond
// the edge of the frame, without disturbing the order of anything it draws.
export type Runs = { first: number; size: number; count: number; end: number; bounds: Float32Array; banks: Uint8Array }
const stride = 5
// Vertices to a run: 96 whole triangles.
const size = 288
// A swimmer is refracted up through the surface by as much as a metre.
const liveMargin = 1.1
// Follow the flexible stems in the vertex shader, in wind and downwash.
const bend = (kind: number) => kind < 19 && (kind & 15) === 10 ? .4 * (4 * (kind % 1)) ** 2 : 0

// The kinds of ground that can stand between the camera and the pilot. The
// vertex shader discards everything else as it draws that bank again.
export const rockBank = 1, stoneBank = 2, shoreBank = 4
function bankKind(kind: number) {
  const code = Math.floor(kind)
  if (code >= 22) return (code & 15) === 11 ? rockBank : (code & 47) === 32 ? stoneBank : (code & 15) === 1 || (code & 15) === 9 ? shoreBank : 0
  if (code === 11) return rockBank
  return code === 1 || code === 9 || code === 17 || code === 20 ? shoreBank : 0
}

export function meshRuns(data: ArrayLike<number>, first: number, end: number, source?: ArrayLike<number>): Runs {
  const count = Math.ceil((end - first) / size)
  const bounds = new Float32Array(count * 6), banks = new Uint8Array(count)
  for (let i = 0, at = first; i < count; i++, at += size) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity, sway = .02, bank = 0
    for (let n = at, stop = Math.min(end, at + size); n < stop; n++) {
      const j = (source ? source[n - first] : n) * stride
      const x = data[j], y = data[j + 1], z = data[j + 2]
      const kind = data[j + 4]
      // The backdrop to the tunnel is placed by the vertex shader.
      bank |= bankKind(kind)
      sway = kind === 29 ? Infinity : Math.max(sway, bend(kind))
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      if (z < z0) z0 = z
      if (z > z1) z1 = z
    }
    banks[i] = bank
    const k = i * 6
    bounds[k] = (x0 + x1) / 2
    bounds[k + 1] = (y0 + y1) / 2
    bounds[k + 2] = (z0 + z1) / 2
    bounds[k + 3] = (x1 - x0) / 2 + sway
    bounds[k + 4] = (y1 - y0) / 2 + sway
    bounds[k + 5] = (z1 - z0) / 2 + sway
  }
  return { first, end, size, count, bounds, banks }
}

// The actors are posed again each frame. Reuse their arrays and measure
// nothing but the corners.
export function liveRuns(data: Float32Array, runs = { first: 0, end: 0, size, count: 0, bounds: new Float32Array(1536), banks: new Uint8Array(0) }) {
  const end = data.length / stride
  runs.end = end
  runs.count = Math.ceil(end / size)
  if (runs.bounds.length < runs.count * 6) runs.bounds = new Float32Array(runs.count * 12)
  const { bounds } = runs
  for (let i = 0, j = 0; i < runs.count; i++) {
    let x0 = data[j], x1 = x0, y0 = data[j + 1], y1 = y0, z0 = data[j + 2], z1 = z0
    const stop = Math.min(data.length, j + size * stride)
    for (j += stride; j < stop; j += stride) {
      const x = data[j], y = data[j + 1], z = data[j + 2]
      if (x < x0) x0 = x
      else if (x > x1) x1 = x
      if (y < y0) y0 = y
      else if (y > y1) y1 = y
      if (z < z0) z0 = z
      else if (z > z1) z1 = z
    }
    const k = i * 6
    bounds[k] = (x0 + x1) / 2
    bounds[k + 1] = (y0 + y1) / 2
    bounds[k + 2] = (z0 + z1) / 2
    bounds[k + 3] = (x1 - x0) / 2 + liveMargin
    bounds[k + 4] = (y1 - y0) / 2 + liveMargin
    bounds[k + 5] = (z1 - z0) / 2 + liveMargin
  }
  return runs
}

// Each test keeps a box unless every point of it is outside.
export type BoxTest = (x: number, y: number, z: number, dx: number, dy: number, dz: number) => boolean

// The part of the frame a pass can use, as fractions from its top left.
export type Window = { left: number; right: number; top: number; bottom: number }
export const wholeFrame: Window = { left: -panMargin, right: 1 + panMargin, top: -panMargin, bottom: 1 + panMargin }

// The sides of the view are planes through the eye, so a box test is exact
// along each one. The optical centre sits 2% above the middle.
function framePlanes(v: View, window: Window) {
  const lens = inverseFocal(v)
  // One less the depth over the focal length: the homogeneous weight.
  const wx = -lens * v.s * v.cos, wy = -lens * v.c * v.cos, wz = -lens * v.sin
  const planes = new Float64Array(20)
  function plane(i: number, x: number, y: number, z: number, edge: number, sign: number) {
    planes[i * 4] = sign * (x - edge * wx)
    planes[i * 4 + 1] = sign * (y - edge * wy)
    planes[i * 4 + 2] = sign * (z - edge * wz)
    planes[i * 4 + 3] = -sign * edge
  }
  const width = v.w / v.zoom, height = v.h / v.zoom
  plane(0, v.c, -v.s, 0, (window.left - .5) * width, -1)
  plane(1, v.c, -v.s, 0, (window.right - .5) * width, 1)
  plane(2, v.s * v.sin, v.c * v.sin, -v.cos, (window.top - .48) * height, -1)
  plane(3, v.s * v.sin, v.c * v.sin, -v.cos, (window.bottom - .48) * height, 1)
  // Nothing behind the eye.
  planes.set([-wx, -wy, -wz, -1], 16)
  return planes
}

export function frameTest(v: View, window = wholeFrame, floor = -Infinity): BoxTest {
  const planes = framePlanes(v, window)
  return (x, y, z, dx, dy, dz) => {
    if (z + dz < floor) return false
    x -= v.centerX
    y -= v.centerY
    z -= v.centerZ
    for (let i = 0; i < 20; i += 4) {
      const a = planes[i], b = planes[i + 1], c = planes[i + 2]
      if (a * x + b * y + c * z + planes[i + 3] > Math.abs(a) * dx + Math.abs(b) * dy + Math.abs(c) * dz) return false
    }
    return true
  }
}

export const longShadowSlope = .5

// The light map can contain a whole ridge behind the eye at sunset. A box
// can shade the view only if it reaches all five camera half-spaces at the
// same distance along (-sunX, -sunY, -1). Share the planes across the atlas.
export function directionalShadows(v: View, sunX: number, sunY: number) {
  // Match the long-shadow threshold used when gathering trees.
  if (Math.max(Math.abs(sunX), Math.abs(sunY)) <= longShadowSlope) return
  const planes = framePlanes(v, wholeFrame)
  const slopes = new Float64Array(5)
  for (let i = 0; i < slopes.length; i++) {
    const k = i * 4
    slopes[i] = planes[k] * sunX + planes[k + 1] * sunY + planes[k + 2]
  }
  return (light: BoxTest, texel: number): BoxTest => {
    // Allow for receiver motion and the widest bilinear cliff filter.
    const margin = liveMargin + 3 * texel
    // A two-texel tap can reach one gradient step past the bias. The
    // steepest receiver in shadowAt has |slope.x| + |slope.y| <= √2 / minCliffIncidence.
    const rise = texel * Math.SQRT2 / minCliffIncidence
    return (x, y, z, dx, dy, dz) => {
      if (!light(x, y, z, dx, dy, dz)) return false
      x -= v.centerX
      y -= v.centerY
      z -= v.centerZ
      dx += margin
      dy += margin
      dz += liveMargin
      let enter = -rise, exit = Infinity
      for (let i = 0; i < slopes.length; i++) {
        const k = i * 4, a = planes[k], b = planes[k + 1], c = planes[k + 2]
        const gap = a * x + b * y + c * z + planes[k + 3] - Math.abs(a) * dx - Math.abs(b) * dy - Math.abs(c) * dz
        const slope = slopes[i]
        if (slope > 0) enter = Math.max(enter, gap / slope)
        else if (slope < 0) exit = Math.min(exit, gap / slope)
        else if (gap > 0) return false
        if (enter > exit) return false
      }
      return true
    }
  }
}

// A square of light, with an optional smaller one already covered in detail.
export function lightTest(x: number, y: number, radius: number, sunX: number, sunY: number, inner = 0): BoxTest {
  const slantX = Math.abs(sunX), slantY = Math.abs(sunY)
  return (cx, cy, cz, dx, dy, dz) => {
    const u = Math.abs(cx - sunX * cz - x), v = Math.abs(cy - sunY * cz - y)
    const du = dx + slantX * dz, dv = dy + slantY * dz
    return u - du <= radius && v - dv <= radius && (u + du >= inner || v + dv >= inner)
  }
}

// Starting another draw costs more than a couple of hundred spare triangles.
const bridge = 2

// Visit the vertices a pass needs in their original order.
export function visitRuns(runs: Runs, first: number, end: number, test: BoxTest, visit: (first: number, count: number) => void, bank = 0) {
  const { size, bounds, banks } = runs
  const from = Math.max(0, Math.floor((first - runs.first) / size)), to = Math.min(runs.count, Math.ceil((end - runs.first) / size))
  let start = -1, stop = -1
  for (let i = from; i < to; i++) {
    if (bank && !(banks[i] & bank)) continue
    const k = i * 6
    if (!test(bounds[k], bounds[k + 1], bounds[k + 2], bounds[k + 3], bounds[k + 4], bounds[k + 5])) continue
    const at = runs.first + i * size
    if (start < 0) start = at
    else if (at - stop > size * bridge) {
      const a = Math.max(first, start)
      visit(a, Math.min(end, stop) - a)
      start = at
    }
    stop = at + size
  }
  if (start < 0) return
  const a = Math.max(first, start)
  visit(a, Math.min(end, stop) - a)
}

// Settle a whole cell or building at once where possible. Most of them are
// small, or far outside this pass.
export function visitCell(runs: Runs, first: number, end: number, box: Box, test: BoxTest, visit: (first: number, count: number) => void) {
  if (!test(box.x, box.y, box.z, box.dx + .5, box.dy + .5, box.dz + .5)) return
  if (end - first <= size * 2) visit(first, end - first)
  else visitRuns(runs, first, end, test, visit)
}

// Collect the ranges of one buffer and submit them in a single call. Each call
// crosses to the driver on its own, which costs far more than its triangles.
export function rangeList(gl: WebGL2RenderingContext) {
  const multi: { multiDrawArraysWEBGL(mode: number, firsts: Int32Array, a: number, counts: Int32Array, b: number, draws: number): void } | null =
    gl.getExtension('WEBGL_multi_draw')
  const firsts = new Int32Array(256), counts = new Int32Array(256)
  let length = 0, distant = -1
  function flush() {
    if (length > 1 && multi) multi.multiDrawArraysWEBGL(gl.TRIANGLES, firsts, 0, counts, 0, length)
    else for (let i = 0; i < length; i++) gl.drawArrays(gl.TRIANGLES, firsts[i], counts[i])
    length = 0
    distant = -1
  }
  function append(first: number, count: number, previous: number) {
    if (previous >= 0 && firsts[previous] + counts[previous] === first) {
      counts[previous] += count
      return previous
    }
    if (length === firsts.length) flush()
    firsts[length] = first
    counts[length] = count
    return length++
  }
  return {
    flush,
    add(first: number, count: number) {
      append(first, count, length - 1)
    },
    // Dry survey tiles have their own contiguous section of the buffer.
    // They can join across intervening scenery, but never across a gap in
    // the survey, a change of render state or an automatic batch flush.
    addDistant(first: number, count: number) {
      distant = append(first, count, distant)
    },
  }
}

type Box = { x: number; y: number; z: number; dx: number; dy: number; dz: number }
export type LevelOf = (box: Box) => number

// Pixels to the metre at the nearest corner of a box.
export function nearestScale(v: View, pixels: number) {
  const lens = inverseFocal(v), x = lens * v.s * v.cos, y = lens * v.c * v.cos, z = lens * v.sin
  return (b: Box) => v.zoom * pixels / Math.max(.02, 1 - x * (b.x - v.centerX) - y * (b.y - v.centerY) - z * (b.z - v.centerZ)
    - Math.abs(x) * b.dx - Math.abs(y) * b.dy - Math.abs(z) * b.dz)
}
