import type { Mesh } from '../geometry.ts'
import { palette } from './inventory.ts'
import { at, cream, dark, glass, row, steel } from './structure.ts'

const { larch, cedar, bark, blue, iron, zinc, red, pine, teal, ochre, sage } = palette
const white = 0xfff9e5,
  linen = 0xd2e1dc,
  brass = 0xe9b14d,
  leather = 0xa75032

// Each piece is centred on the floor. The same footprint reserves space
// for the whole piece, including chair backs, open shelving and pipework.
const sizes = {
  bed: [1.16, 2.12],
  double: [1.72, 2.12],
  bunk: [1.12, 2.12],
  cot: [1, 2.17],
  sofa: [2.04, 0.88],
  chair: [0.52, 0.54],
  pew: [2.5, 0.58],
  bench: [1.64, 0.51],
  dining: [1.77, 0.9],
  desk: [1.45, 0.75],
  school: [1.16, 0.58],
  counter: [1.8, 0.72],
  worktop: [2, 0.76],
  sink: [1.12, 0.64],
  bath: [0.86, 1.7],
  toilet: [0.47, 0.74],
  range: [0.72, 0.67],
  stove: [0.6, 0.65],
  fridge: [0.75, 0.73],
  oven: [1.46, 1.06],
  shelf: [1.42, 0.48],
  books: [1.32, 0.42],
  locker: [1.2, 0.54],
  bread: [1.78, 0.77],
  produce: [1.5, 0.75],
  parts: [1.56, 0.56],
  mail: [1.4, 0.51],
  medicine: [1.36, 0.49],
  plant: [0.53, 0.53],
  lamp: [0.45, 0.45],
  tv: [1.28, 0.38],
  pulpit: [0.86, 0.64],
  piano: [1.52, 0.69],
  board: [2.1, 0.39],
  cart: [0.8, 0.51],
  monitor: [0.58, 0.57],
  tank: [1.7, 1.7],
  turbine: [3.1, 3.1],
  pump: [1.49, 0.86],
  bales: [1.9, 1.3],
  timber: [3.1, 1.1],
  crate: [1.04, 0.98],
  belt: [3.44, 1.25],
  rack: [2.5, 0.68],
  tool: [1.26, 0.66],
  lift: [0.49, 0.5],
  trough: [1.9, 0.54],
  console: [1.91, 0.83],
  hose: [1.32, 0.62],
} as const
export type Item = keyof typeof sizes
export function footprint(item: Item, turn: number) {
  const [w, d] = sizes[item]
  return turn % 2 ? { w: d, d: w } : { w, d }
}
export function furnish(m: Mesh, item: Item, x: number, y: number, turn: number) {
  const [w, d] = sizes[item],
    a = w / 2,
    b = d / 2
  at(m, x, y, 0, (turn * Math.PI) / 2, () => {
    const box = (u: number, v: number, z: number, width: number, depth: number, height: number, color: number) =>
      m.box(u - width / 2, v - depth / 2, z, width, depth, height, color)
    const slab = (z: number, h: number, c: number) => box(0, 0, z, w, d, h, c)
    const legs = (h: number, c = bark) => {
      for (const i of [-1, 1])
        for (const j of [-1, 1]) box(i * (a - 0.065), j * (b - 0.065), 0, 0.075, 0.075, h, c)
    }
    const cabinet = (h: number, c: number, n = 3) => {
      slab(0.065, h - 0.065, c)
      row(w, n, (u) => {
        box(u, b - 0.02, 0.1, w / n - 0.04, 0.038, h - 0.14, c + 0x131211)
        box(u, b - 0.006, h - 0.18, Math.min(0.17, w / n - 0.08), 0.012, 0.042, steel)
      })
      box(0, 0, 0, w - 0.08, d - 0.08, 0.07, steel)
    }
    const screen = (u: number, z: number) => {
      box(u, -0.08, z, 0.09, 0.12, 0.33, iron)
      box(u, -0.08, z + 0.2, 0.48, 0.085, 0.34, steel)
      box(u, -0.03, z + 0.23, 0.425, 0.02, 0.275, glass)
      for (let i = 0; i < 3; i++)
        box(u - 0.07, -0.016, z + 0.29 + 0.063 * i, 0.24 - i * 0.045, 0.01, 0.02, 0x89e9c2)
    }
    switch (item) {
      case 'bed':
      case 'double':
      case 'cot':
      case 'bunk': {
        const hospital = item === 'cot',
          double = item === 'double',
          frame = hospital ? zinc : bark
        legs(item === 'bunk' ? 1.86 : 0.44, frame)
        for (const z of item === 'bunk' ? [0.32, 1.59] : [hospital ? 0.54 : 0.36]) {
          slab(z - 0.1, 0.12, frame)
          box(0, 0, z, w - 0.09, d - 0.09, 0.18, white)
          box(0, 0.26, z + 0.16, w - 0.085, d - 0.62, 0.085, hospital ? 0x5aaca2 : double ? leather : blue)
          box(0, 0.71, z + 0.25, w - 0.07, 0.14, 0.025, linen)
          row(w, double ? 2 : 1, (u) => box(u, -b + 0.31, z + 0.17, double ? 0.65 : 0.74, 0.39, 0.115, linen))
          box(0, -b + 0.04, z, w, 0.08, 0.45, frame)
          if (hospital) box(0, b - 0.04, z, w, 0.08, 0.34, frame)
        }
        if (item === 'bunk') for (let i = 1; i < 6; i++) box(a - 0.055, 0.57, i * 0.27, 0.075, 0.62, 0.044, larch)
        break
      }
      case 'sofa':
      case 'chair':
      case 'pew':
      case 'bench': {
        const couch = item === 'sofa'
        legs(0.4)
        slab(0.39, 0.098, couch ? pine : cedar)
        if (item !== 'bench') box(0, -b + 0.056, 0.46, w, 0.112, couch ? 0.45 : 0.43, couch ? pine : bark)
        if (couch) {
          for (const s of [-1, 1]) {
            box(s * (a - 0.09), 0, 0.46, 0.18, d, 0.27, pine)
            box(s * 0.415, 0.063, 0.475, 0.805, 0.7, 0.105, 0x638779)
            box(s * 0.62, -0.21, 0.59, 0.31, 0.22, 0.33, s > 0 ? ochre : cream)
          }
        }
        break
      }
      case 'desk':
      case 'dining':
      case 'school':
      case 'worktop':
      case 'counter':
      case 'pulpit':
      case 'cart': {
        const h =
          item === 'pulpit' ? 1.12 : item === 'counter' ? 1 : item === 'cart' || item === 'worktop' ? 0.9 : 0.74
        if (item === 'counter' || item === 'pulpit') cabinet(h, cedar)
        else legs(h, iron)
        slab(h - 0.045, 0.075, item === 'cart' ? zinc : larch)
        if (item === 'desk' || item === 'counter') {
          screen(-0.37, h + 0.03)
          box(-0.37, 0.16, h + 0.032, 0.41, 0.15, 0.024, iron)
          box(0.39, 0.01, h + 0.033, 0.31, 0.27, 0.021, white)
          m.cone(0.47, -0.2, h + 0.033, 0.062, 0.068, 0.118, teal)
        } else if (item === 'dining') {
          for (const u of [-0.52, 0.52])
            for (const v of [-0.24, 0.24]) m.cone(u, v, h + 0.03, 0.125, 0.139, 0.026, white, 10)
          m.cone(0, 0, h + 0.03, 0.1, 0.16, 0.12, pine, 8)
          for (let i = 0; i < 3; i++) m.cone((i - 1) * 0.071, 0, h + 0.145, 0.061, 0.05, 0.075, i ? red : ochre)
        } else if (item === 'worktop') {
          box(-0.71, 0.13, h + 0.03, 0.29, 0.37, 0.18, iron)
          for (let i = 0; i < 4; i++) box(0.21 + i * 0.14, -0.02, h + 0.03, 0.06, 0.33, 0.04, i % 2 ? red : steel)
        } else if (item === 'cart') {
          slab(0.19, 0.049, iron)
          for (const s of [-1, 1]) box(0.16 * s, 0, h + 0.03, 0.265, 0.33, 0.14, s === 1 ? red : white)
        } else box(0, 0, h + 0.031, 0.4, 0.27, 0.03, item === 'school' ? blue : white)
        break
      }
      case 'sink':
      case 'range':
      case 'stove':
      case 'oven':
      case 'fridge': {
        const h = item === 'stove' ? 0.76 : item === 'oven' ? 1.6 : item === 'fridge' ? 1.87 : 0.91
        cabinet(h, item === 'stove' ? iron : item === 'sink' ? sage : zinc, item === 'sink' ? 2 : 1)
        slab(h, 0.047, item === 'stove' ? steel : linen)
        if (item === 'sink') {
          box(-0.12, 0, h + 0.045, 0.62, 0.39, 0.023, iron)
          box(-0.12, 0, h + 0.07, 0.55, 0.34, 0.014, 0x8bb3b2)
          box(-0.12, -0.23, h + 0.045, 0.05, 0.05, 0.23, steel)
          box(-0.12, -0.14, h + 0.26, 0.05, 0.21, 0.04, steel)
        } else if (item !== 'fridge') {
          box(0, b - 0.025, 0.22, w * 0.8, 0.054, h - 0.39, dark)
          if (item === 'range')
            for (const s of [-1, 1])
              for (const t of [-1, 1]) m.cone(s * 0.172, t * 0.155, h + 0.047, 0.123, 0.123, 0.024, steel, 10)
          else if (item === 'stove') m.cone(0, -0.14, h + 0.045, 0.084, 0.084, 1.69, steel)
          else for (const z of [0.48, 0.91]) box(0, b - 0.012, z, 1, 0.026, 0.13, ochre)
        }
        break
      }
      case 'bath':
      case 'toilet':
        slab(0, item === 'bath' ? 0.54 : 0.42, white)
        box(0, 0.056, item === 'bath' ? 0.54 : 0.42, w - 0.16, d - 0.29, 0.018, 0x9bbfc1)
        if (item === 'toilet') box(0, -0.285, 0.42, w, 0.17, 0.37, linen)
        else m.cone(0, -0.76, 0.54, 0.054, 0.054, 0.18, steel)
        break
      case 'locker':
        cabinet(1.86, blue)
        break
      case 'tool':
      case 'mail':
        cabinet(item === 'mail' ? 1.85 : 0.95, item === 'mail' ? iron : red)
        for (let i = 0; i < 6; i++)
          box(0, b - 0.012, 0.14 + i * (item === 'mail' ? 0.29 : 0.13), w - 0.08, 0.026, 0.038, steel)
        break
      case 'parts':
      case 'bread':
      case 'produce':
      case 'shelf':
      case 'medicine':
      case 'books':
      case 'rack': {
        const h = item === 'produce' ? 0.82 : item === 'bread' ? 1.24 : 1.83
        legs(h, steel)
        const count = h > 1.6 ? 4 : 2
        for (let i = 0; i < count; i++) {
          const z = 0.16 + (i * (h - 0.16)) / count
          slab(z, 0.06, item === 'medicine' ? white : cedar)
          row(w - 0.11, item === 'books' ? 9 : item === 'bread' ? 4 : 5, (u, j) => {
            const color = [teal, ochre, red, linen, blue, larch][(i * 3 + j) % 6]
            if (item === 'bread') m.cone(u, 0.03, z + 0.063, 0.17, 0.141, 0.122, ochre, 7, 1.43)
            else if (item === 'produce')
              for (const s of [-1, 1])
                m.cone(u, s * 0.16, z + 0.06, 0.12, 0.108, 0.19, [red, ochre, sage][(i + j) % 3], 6)
            else if (item === 'medicine') m.cone(u, 0.04, z + 0.06, 0.081, 0.093, 0.19, j % 2 ? white : teal)
            else
              box(
                u,
                0,
                z + 0.06,
                (w - 0.15) / (item === 'books' ? 9 : 5) - 0.021,
                d - 0.126,
                0.19 + 0.039 * ((i + j) % 4),
                color,
              )
          })
        }
        slab(h, 0.044, bark)
        break
      }
      case 'lamp':
      case 'plant':
        m.cone(0, 0, 0, 0.145, 0.21, 0.36, item === 'lamp' ? iron : cedar)
        if (item === 'lamp') {
          m.cone(0, 0, 0.36, 0.025, 0.025, 0.94, brass)
          m.cone(0, 0, 1.3, 0.225, 0.14, 0.29, cream)
        } else
          for (let i = 0; i < 7; i++)
            m.cone(
              0.134 * Math.sin(i),
              0.134 * Math.cos(i),
              0.35,
              0.125,
              0.012,
              0.45 + 0.26 * Math.cos(i * 3),
              i % 2 ? sage : pine,
              5,
            )
        break
      case 'board':
      case 'tv':
        legs(0.88, iron)
        box(0, 0, 0.67, w, 0.125, item === 'tv' ? 0.69 : 1.25, bark)
        box(0, 0.065, 0.72, w - 0.1, 0.03, item === 'tv' ? 0.59 : 1.15, item === 'tv' ? glass : pine)
        if (item === 'board')
          for (let j = 0; j < 4; j++) box(-0.51, 0.086, 1.21 + j * 0.15, 0.66 + (j % 2) * 0.21, 0.02, 0.03, white)
        break
      case 'piano':
        cabinet(1.18, dark)
        box(0, b - 0.126, 0.77, 1.42, 0.252, 0.058, cream)
        row(1.35, 19, (u) => box(u, b - 0.164, 0.83, 0.03, 0.132, 0.021, dark))
        break
      case 'monitor':
      case 'console':
        cabinet(0.95, iron)
        row(w, item === 'monitor' ? 1 : 3, (u) => screen(u, 0.95))
        break
      case 'turbine':
      case 'tank':
        m.cone(0, 0, 0, a, a, 0.2, steel, 16)
        m.cone(0, 0, 0.2, a - 0.11, a - 0.11, 1.45, teal, 16)
        for (const z of [0.33, 1.36, 1.65]) m.cone(0, 0, z, a, a, 0.086, zinc, 16)
        m.cone(0, 0, 1.736, a - 0.11, item === 'tank' ? 0.2 : a - 0.11, 0.25, iron, 16)
        m.cone(0, 0, 1.986, 0.18, 0.18, 0.12, brass, 10)
        break
      case 'pump':
      case 'hose':
        slab(0, 0.22, iron)
        m.tube([-0.56, 0, 0.56], [0.56, 0, 0.56], 0.31, item === 'pump' ? teal : red, 12)
        for (let i = -3; i <= 3; i++) m.tube([i * 0.14, 0, 0.56], [i * 0.14 + 0.04, 0, 0.56], 0.34, steel, 12)
        break
      case 'belt':
        legs(0.9, iron)
        slab(0.82, 0.094, steel)
        row(w - 0.22, 16, (u) => m.tube([u, -b, 0.91], [u, b, 0.91], 0.081, zinc, 7))
        box(0.15, 0, 1, 0.83, 0.7, 0.49, cedar)
        break
      case 'lift':
        slab(0, 0.12, steel)
        box(0, 0, 0.12, 0.34, 0.38, 2.6, blue)
        box(0, 0, 0.21, 0.48, 0.49, 0.17, ochre)
        box(0, 0, 2.66, 0.37, 0.41, 0.11, steel)
        break
      case 'trough':
        legs(0.52)
        slab(0.47, 0.3, zinc)
        box(0, 0, 0.77, w - 0.1, d - 0.1, 0.015, 0x6c9dac)
        break
      case 'timber':
      case 'crate':
      case 'bales': {
        const n = item === 'timber' ? 7 : 2
        for (let i = 0; i < n; i++) {
          const h = item === 'timber' ? 0.15 : 0.51
          slab(i * h, h - 0.02, item === 'bales' ? 0xd5aa4e : i % 2 ? cedar : larch)
        }
        for (const s of [-1, 1])
          box(s * w * 0.31, 0, 0, 0.047, d + 0.003, n === 7 ? 1.052 : 1.02, item === 'bales' ? cream : bark)
      }
    }
  })
}
