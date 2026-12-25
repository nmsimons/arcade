import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'

export type Worn = {
  // Fresh paint on the left, what years outdoors have left on the right.
  paint: Record<number, number>
  // The same colours where the sun has been on them.
  bleached: Record<number, number>
  // Panels that came off another machine, picked by the centre of the panel.
  odd?: (x: number, y: number, z: number, color: number) => number | undefined
  // Flat marks on the larger panels: square repair plates, or paint
  // that has flaked away.
  marks: { kind: 'plate' | 'flake'; colors: number[] }
  // Height of the middle of the body, to tell the outside of a panel.
  core: number
}

const hash = (x: number, y: number, z: number) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return v - Math.floor(v)
}

// Repaint a finished model in place. Flat panels keep one colour each, with
// a few flat marks on top. Marks go on the end of the stream so nothing
// that points into the mesh has to move. Weather each part once, then build
// anything that copies it: the marks depend on where a panel is drawn.
export function weather(mesh: Mesh, worn: Worn) {
  const { data } = mesh
  const end = data.length
  const at = (i: number): Point => [data[i], data[i + 1], data[i + 2]]
  const same = (i: number, j: number) => data[i] === data[j] && data[i + 1] === data[j + 1] && data[i + 2] === data[j + 2]
  for (let i = 0; i + 14 < end;) {
    // Two triangles from one quad share a diagonal.
    const quad = i + 29 < end && same(i + 10, i + 15) && same(i, i + 25) && data[i + 3] === data[i + 18]
    const size = quad ? 30 : 15
    const old = data[i + 3]
    const fresh = worn.paint[old]
    if (fresh !== undefined) {
      const corners = quad ? [at(i), at(i + 5), at(i + 10), at(i + 20)] : [at(i), at(i + 5), at(i + 10)]
      const [a, b, c] = corners
      const center = [0, 1, 2].map(k => corners.reduce((sum, p) => sum + p[k], 0) / corners.length) as Point
      const u = [0, 1, 2].map(k => b[k] - a[k]), v = [0, 1, 2].map(k => c[k] - a[k])
      const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      const area = Math.hypot(...normal) || 1
      const up = Math.abs(normal[2]) / area
      const other = worn.odd?.(...center, old)
      const color = other ?? (up > .62 && center[2] > .5 ? worn.bleached[old] ?? fresh : fresh)
      for (let j = i + 3; j < i + size; j += 5) data[j] = color
      const luck = hash(...center)
      const plate = worn.marks.kind === 'plate'
      if (quad && (plate ? area > .13 && luck < .62 : area > .08 && luck < .7)) {
        const d = corners[3]
        const out = normal[1] * center[1] + normal[2] * (center[2] - worn.core) < 0 ? -.005 : .005
        const mix = (s: number, t: number): Point => [0, 1, 2].map(k =>
          (a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t + normal[k] / area * out) as Point
        const long = Math.hypot(...u), tall = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2])
        const inset = plate ? .32 : .24
        const x = inset + (1 - 2 * inset) * hash(luck, 1, 2), y = inset + (1 - 2 * inset) * hash(luck, 3, 4)
        const margin = plate ? .16 : 0
        const w = Math.min(plate ? .3 : .23, (.08 + margin + .2 * hash(luck, 5, 6)) / long), h = Math.min(plate ? .3 : .22, (.045 + margin / 2 + .09 * hash(luck, 7, 8)) / tall)
        const shape = (plate ? [[-1, -1], [1, -1], [1, 1], [-1, 1]]
          : [[-1, -.5], [-.1, -1], [.9, -.6], [1, .4], [.2, 1], [-.7, .7]]).map(([s, t]) => mix(x + s * w, y + t * h))
        const { colors } = worn.marks
        const chip = colors[Math.floor(hash(luck, 9, 1) * colors.length)]
        for (let k = 2; k < shape.length; k++)
          for (const p of [shape[0], shape[k - 1], shape[k]]) data.push(...p, chip, data[i + 4])
      }
    }
    i += size
  }
  return mesh
}

const ivory = 0xfff0c9, dull = 0xd6cbae, primer = 0xa79f90, rust = 0x8f4e30

// The utility ship before Bo has been at her with a spray gun: a faded
// green nobody would choose, sound but mended many times over. Bare metal and
// primer plates, one donor door and a replaced fin tip. Never rust: she flies.
export const tiredShip = (orange: number, cream: number): Worn => ({
  paint: { [orange]: 0x7b8b72, [ivory]: dull, [cream]: dull },
  bleached: { [orange]: 0x95a088, [ivory]: 0xe0d7bd, [cream]: 0xe0d7bd },
  odd: (x, _, z, color) => color !== orange ? undefined
    : x < -5.7 && z > 1.7 ? primer : undefined,
  marks: { kind: 'plate', colors: [0xc3c8c4, primer, 0x5b6c58, 0xc3c8c4, 0xa3ac6c] },
  core: .2,
})

// A door from another machine keeps its own colour all over.
export const donorDoor = (worn: Worn, orange: number): Worn => ({
  ...worn, paint: { ...worn.paint, [orange]: primer }, bleached: { ...worn.bleached, [orange]: primer },
})

// The same summer sun, on the pilot's own SUV.
export const fadedTruck = 0x64809a
export const tiredTruck = (orange: number, enamel: number): Worn => ({
  paint: { [orange]: fadedTruck, [enamel]: 0xd3c9b2 },
  bleached: { [orange]: 0x7f97a8, [enamel]: 0xdcd3bf },
  odd: (x, y, z, color) => color !== orange ? undefined
    : x > .8 && z > 1.0 && Math.abs(y) < .84 ? primer
      : x < -.05 && x > -1 && y < -.7 && z < 1.12 ? 0x8d6a55 : undefined,
  marks: { kind: 'flake', colors: [rust, primer, rust] },
  core: 1,
})
