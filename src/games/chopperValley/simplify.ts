import { meshRuns, type Runs } from './runs.ts'

// Bricks, bales and garden rows keep thousands of corners closer together than
// a pixel from across the valley. Join the corners within each of these
// distances, in metres, and leave out the faces that close up.
export const jointSizes = [.14, .4, 1] as const
export type DetailList = { first: number; end: number; runs: Runs }
export type DetailLists = (DetailList | undefined)[]

// The list to use at this many pixels to the metre, or -1 for every corner.
// A joined corner moves by less than the given part of a pixel on each axis.
export function detailLevel(pixelsPerMetre: number, limit = .55) {
  let level = -1
  while (level + 1 < jointSizes.length && jointSizes[level + 1] * pixelsPerMetre < limit) level++
  return level
}

const stride = 5
// Terrain, water, roads and the placed tunnel backdrop already have large faces.
const solid = (kind: number) => {
  const code = Math.floor(kind), material = code >= 19 && code <= 31 ? code : code & 15
  return material !== 11 && material !== 1 && material !== 2 && !(material >= 19 && material <= 21) && material !== 29
}

let table = new Int32Array(1024)
const bits = new Float32Array(2), words = new Int32Array(bits.buffer)

function joinCorners(data: ArrayLike<number>, first: number, end: number, size: number) {
  let slots = 1024
  while (slots < (end - first) * 2) slots *= 2
  if (table.length < slots) table = new Int32Array(slots)
  table.fill(-1, 0, slots)
  const cell = (n: number) => Math.floor(n / size)
  // Share only corners of the same paint and material. The first one drawn
  // stands for the rest, so a wall holds its place and its trim moves to it.
  function corner(i: number) {
    const at = i * stride
    const x = cell(data[at]), y = cell(data[at + 1]), z = cell(data[at + 2]), paint = data[at + 3], kind = data[at + 4]
    bits[0] = paint
    bits[1] = kind
    let slot = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(words[0], 39916801) ^ Math.imul(words[1], 25165843)
    slot = (slot ^ slot >>> 15) & slots - 1
    for (;; slot = slot + 1 & slots - 1) {
      const j = table[slot]
      if (j < 0) return table[slot] = i
      const b = j * stride
      if (data[b + 3] === paint && data[b + 4] === kind && cell(data[b]) === x && cell(data[b + 1]) === y && cell(data[b + 2]) === z) return j
    }
  }
  const indices: number[] = []
  for (let i = first; i < end; i += 3) {
    let a = i, b = i + 1, c = i + 2
    if (solid(data[i * stride + 4]) && !sliver(data, i, size)) {
      a = corner(a)
      b = corner(b)
      c = corner(c)
      if (a === b || b === c || a === c) continue
    }
    indices.push(a, b, c)
  }
  return indices
}

// Keep rails, wires and glazing bars whole. Their faces are long, but closing
// up the narrow side would make the whole line vanish.
function sliver(data: ArrayLike<number>, i: number, size: number) {
  const p = i * stride, q = p + stride, r = q + stride
  const ax = data[q] - data[p], ay = data[q + 1] - data[p + 1], az = data[q + 2] - data[p + 2]
  const bx = data[r] - data[p], by = data[r + 1] - data[p + 1], bz = data[r + 2] - data[p + 2]
  const longest = Math.sqrt(Math.max(ax * ax + ay * ay + az * az, bx * bx + by * by + bz * bz,
    (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2))
  if (longest < size * 2) return false
  return Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) < longest * size
}

// Build simpler copies of several ranges of a mesh, to follow it in the same
// vertex buffer. Large index buffers would be smaller, but some drivers scan
// one again for every range drawn from it. That costs more than it saves.
export function detailLists(data: ArrayLike<number>, ranges: { start: number; end: number }[], offset = data.length / stride) {
  const joined: number[][] = []
  const lists: DetailLists[] = ranges.map(() => [])
  let length = 0
  jointSizes.forEach((size, level) => ranges.forEach(({ start, end }, i) => {
    const previous = level ? lists[i][level - 1] : undefined
    const before = previous ? previous.end - previous.first : end - start
    const indices = before < 600 ? [] : joinCorners(data, start, end, size)
    // A simpler copy has to earn its memory and its separate draw.
    if (before < 600 || before - indices.length < Math.max(450, before * .3)) {
      lists[i][level] = previous
      return
    }
    const first = offset + length
    length += indices.length
    lists[i][level] = { first, end: offset + length, runs: meshRuns(data, first, offset + length, indices) }
    joined.push(indices)
  }))
  const vertices = new Float32Array(length * stride)
  let at = 0
  for (const list of joined) for (const i of list) for (let k = 0; k < stride; k++) vertices[at++] = data[i * stride + k]
  return { vertices, lists }
}
