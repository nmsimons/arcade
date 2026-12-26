import { machinery } from './machinery.ts'
import { craneConsole, cranePost, rollerTable, sortingBay, timberSkids } from './millFixtures.ts'
import { appleLayer } from '../apples.ts'
import { bunkRail, rung } from '../ladder.ts'
import { equipment } from './equipment.ts'
import type { Mesh } from '../geometry.ts'
import { footprint, type Item } from './dimensions.ts'
export { footprint, type Item }
import { palette } from './inventory.ts'
import { at, cream, dark, glass, row, steel } from './structure.ts'

const { larch, cedar, bark, brick, blue, iron, zinc, red, pine, teal, ochre, sage } = palette
const white = 0xfff9e5,
  linen = 0xd2e1dc,
  brass = 0xe9b14d,
  leather = 0xa75032

export function furnish(m: Mesh, item: Item, x: number, y: number, turn: number, cloth?: number, ceiling?: number, vacant = false) {
  const { w, d } = footprint(item, 0),
    a = w / 2,
    b = d / 2
  at(m, x, y, 0, (turn * Math.PI) / 2, () => {
    const box = (
      u: number,
      v: number,
      z: number,
      width: number,
      depth: number,
      height: number,
      color: number,
    ) => m.box(u - width / 2, v - depth / 2, z, width, depth, height, color)
    const slab = (z: number, h: number, c: number) => box(0, 0, z, w, d, h, c)
    const legs = (h: number, c = bark) => {
      for (const i of [-1, 1])
        for (const j of [-1, 1]) box(i * (a - 0.065), j * (b - 0.065), 0, 0.075, 0.075, h, c)
    }
    const cabinet = (h: number, c: number, n = 3) => {
      // Recess the carcass. The drawer fronts, pulls and toe kick must
      // live inside the reserved depth without being buried in the block.
      box(0, -0.032, 0.065, w, d - 0.064, h - 0.065, c)
      row(w, n, (u) => {
        box(u, b - 0.044, 0.09, w / n - 0.018, 0.04, h - 0.11, c + 0x131211)
        box(u, b - 0.012, Math.min(1.04, h - 0.13), Math.min(0.17, w / n - 0.08), 0.024, 0.036, steel)
      })
      box(0, 0, 0, w - 0.08, d - 0.08, 0.07, steel)
    }
    const screen = (u: number, z: number) => {
      box(u, -0.11, z, 0.09, 0.12, 0.33, iron)
      box(u, -0.08, z + 0.2, 0.48, 0.085, 0.34, steel)
      box(u, -0.03, z + 0.23, 0.425, 0.02, 0.275, glass)
      for (let i = 0; i < 3; i++)
        box(u - 0.07, -0.016, z + 0.29 + 0.063 * i, 0.24 - i * 0.045, 0.01, 0.02, 0x89e9c2)
    }
    switch (item) {
      case 'bladeRack':
        // Three padded cradles supporting a matched pair of spare blades.
        for (const u of [-1.6, 0, 1.6]) {
          box(u, 0, 0, 0.14, d, 0.095, iron)
          box(u, -0.31, 0.095, 0.086, 0.09, 1.37, teal)
          for (const z of [0.49, 1.11]) {
            box(u, 0, z, 0.12, 0.72, 0.08, teal)
            box(u, 0.08, z + 0.08, 0.11, 0.36, 0.045, dark)
          }
        }
        for (const z of [0.615, 1.235]) {
          box(-1.94, 0.07, z, 0.38, 0.21, 0.1, steel)
          box(0.06, 0.07, z, 3.62, 0.286, 0.07, 0x30383b)
          box(1.925, 0.07, z, 0.11, 0.286, 0.07, cream)
          box(2.055, 0.07, z, 0.15, 0.286, 0.07, 0xff681d)
        }
        break
      case 'fieldTable': {
        legs(0.79, iron)
        slab(0.75, 0.09, larch)
        // The strip to the east, the apron and three helipads and the
        // four corners of the circuit are easy to recognise from above.
        box(0, 0, 0.84, 1.52, 1.03, 0.018, cream)
        box(0, 0, 0.858, 1.43, 0.94, 0.012, sage)
        box(0.157, 0, 0.87, 0.071, 0.84, 0.012, steel)
        for (let i = -3; i <= 3; i++) box(0.157, i * 0.108, 0.882, 0.01, 0.064, 0.007, white)
        box(-0.074, -0.014, 0.87, 0.29, 0.084, 0.014, zinc)
        for (const x of [-0.182, -0.092]) box(x, -0.083, 0.87, 0.065, 0.056, 0.044, teal)
        for (const [x, y] of [
          [0, 0],
          [0, -0.108],
          [0.092, -0.108],
        ])
          m.cone(x, y, 0.885, 0.028, 0.028, 0.008, white, 8)
        const lap = [
          [0.157, -0.327],
          [-0.289, -0.292],
          [-0.289, 0.221],
          [0.157, 0.327],
        ]
        for (let i = 0; i < lap.length; i++) {
          const [x, y] = lap[i]
          if (i) m.tube([lap[i - 1][0], lap[i - 1][1], 0.893], [x, y, 0.893], 0.009, white, 4)
          m.cone(x, y, 0.886, 0.029, 0.024, 0.08, 0xff6624, 6)
        }
        box(0.575, -0.16, 0.87, 0.18, 0.3, 0.025, white)
        for (let i = 0; i < 3; i++) box(0.56, -0.24 + i * 0.064, 0.895, 0.111, 0.017, 0.006, steel)
        break
      }
      case 'campBed': {
        // A low canvas stretcher folds against the wall between watches.
        // Crossed legs and a rolled wool blanket stay below the glazing.
        for (const s of [-1, 1]) {
          for (const k of [-1, 1])
            m.tube([k * .357, s * .71, .038], [-k * .357, s * .71, .4], .026, zinc, 5)
          box(s * (a - .026), 0, .37, .044, d, .066, steel)
          box(s * .352, -.718, 0, .079, .12, .045, dark)
          box(s * .352, .718, 0, .079, .12, .045, dark)
        }
        box(0, 0, .355, w - .075, d - .05, .093, sage)
        box(0, .17, .434, w - .09, 1.448, .052, 0x397575)
        box(0, -.682, .45, w - .169, .359, .096, linen)
        m.tube([-.374, .738, .556], [.374, .738, .556], .108, ochre, 9)
        for (const s of [-1, 1]) m.tube([s * .24, .738, .556], [s * .279, .738, .556], .11, bark, 9)
        break
      }
      case 'provisions': {
        slab(0, .429, 0x576750)
        slab(.429, .052, 0xa6ae7a)
        for (const s of [-1, 1]) box(s * .209, b - .017, .361, .063, .033, .099, steel)
        // Capped water can with a tap and two enamel lunch tins.
        m.cone(-.172, -.02, .481, .155, .155, .324, 0x5da0bc, 10)
        m.cone(-.172, -.02, .805, .163, .14, .064, cream, 10)
        m.cone(-.172, -.02, .869, .048, .048, .046, blue, 7)
        box(-.172, .156, .53, .045, .073, .033, white)
        for (let i = 0; i < 2; i++) {
          box(.168, -.025, .481 + i * .114, .295, .34, .096, i ? 0xcc5531 : ochre)
          box(.168, -.025, .577 + i * .114, .304, .35, .018, cream)
          box(.168, .146, .545 + i * .114, .058, .028, .04, iron)
        }
        break
      }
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
          if (vacant) {
            // Old ticking, with a piped edge and rows of recessed tufts.
            box(0, 0, z, w - .09, d - .09, .17, 0xb0a78e)
            box(0, 0, z + .14, w - .066, d - .066, .021, 0x8d8878)
            box(0, 0, z + .17, w - .13, d - .13, .024, 0xd2c9b1)
            row(w - .31, 4, u => row(d - .36, 5, v => box(u, v, z + .194, .055, .044, .006, 0xaba38e)))
            box(0, -b + .043, z - .05, w, .086, .59, frame)
            continue
          }
          box(0, 0, z, w - 0.09, d - 0.09, 0.18, white)
          box(
            0,
            0.26,
            z + 0.16,
            w - 0.085,
            d - 0.62,
            0.085,
            hospital ? 0x5aaca2 : (cloth ?? (double ? leather : blue)),
          )
          box(0, -0.392, z + 0.245, w - 0.082, 0.16, 0.027, linen)
          row(w, double ? 2 : 1, (u) => box(u, -b + 0.31, z + 0.17, double ? 0.65 : 0.74, 0.39, 0.115, linen))
          box(0, -b + 0.043, z - 0.05, w, 0.086, 0.59, frame)
          if (hospital) box(0, b - 0.04, z, w, 0.08, 0.34, frame)
        }
        // Small rooms get two pull-out drawers under the single bed.
        if (item === 'bed') {
          box(0, 0, 0.055, w - 0.09, d - 0.12, 0.202, cedar)
          for (const s of [-1, 1])
            for (const j of [-1, 1]) {
              box(s * (a - 0.036), j * 0.495, 0.068, 0.033, 0.968, 0.168, larch)
              box(s * (a - 0.012), j * 0.495, 0.152, 0.024, 0.164, 0.034, bark)
            }
        }
        if (item === 'bunk') {
          const { inset, offset, half, height } = bunkRail
          for (const s of [-1, 1]) {
            box(s * (a - 0.035), -0.31, 1.98, 0.068, 1.37, 0.11, larch)
            box(a - inset, offset + s * half, 0, .05, .064, height, bark)
          }
          for (let i = 1; i <= 3; i++) box(a - inset, offset, i * rung, .04, 2 * half, .055, larch)
        }
        break
      }
      case 'sofa':
      case 'armchair': {
        if (vacant) {
          // A dust sheet draped over the back, arms and down to the floor.
          slab(.054, .39, 0xb4afa1)
          box(0, -b + .18, .444, w, .36, .455, 0xc7c2b3)
          for (const s of [-1, 1]) box(s * (a - .095), .18, .444, .19, d - .36, .195, 0xc7c2b3)
          for (const u of [-.67, -.54, .22, .59]) {
            box(u, .18, .444, .05, d - .36, .02, 0xcac6b8)
            box(u, -b + .37, .464, .05, .024, .435, 0xd4cfc0)
            box(u, b, .031, .05, .024, .433, 0xcac6b8)
          }
          break
        }
        const fabric = cloth ?? pine
        legs(0.29)
        slab(0.18, 0.14, fabric)
        box(0, -b + 0.113, 0.32, w, 0.226, 0.57, fabric)
        for (const s of [-1, 1]) box(s * (a - 0.076), 0.09, 0.32, 0.152, d - 0.18, 0.31, fabric)
        const n = item === 'sofa' ? 2 : 1
        row(w - 0.31, n, (u) => {
          box(u, 0.115, 0.32, (w - 0.31) / n - 0.015, d - 0.232, 0.146, fabric + 0x131617)
          box(u, -0.154, 0.46, (w - 0.31) / n - 0.012, 0.174, 0.45, fabric + 0x0a0e0b)
        })
        if (n === 2) {
          box(-0.62, 0.04, 0.467, 0.34, 0.22, 0.32, ochre)
          box(0.63, 0.066, 0.467, 0.31, 0.197, 0.29, cream)
        }
        break
      }
      case 'chair':
      case 'pew':
      case 'pianoSeat':
      case 'bench':
        legs(0.402)
        slab(0.399, item === 'bench' ? 0.089 : 0.058, cedar)
        if (item !== 'bench' && item !== 'pianoSeat') {
          for (const s of [-1, 1]) box(s * (a - 0.065), -b + 0.04, 0.45, 0.067, 0.064, 0.42, bark)
          box(0, -b + 0.04, 0.686, w, 0.08, 0.175, cedar)
        }
        break
      case 'windowSeat':
        // A lift-up seat stores spare bedding under the window.
        box(0, 0, 0, w - 0.04, d - 0.04, 0.385, cedar)
        slab(0.385, 0.043, larch)
        box(0, 0, 0.428, w - 0.054, d - 0.037, 0.066, cloth ?? pine)
        break
      case 'dresser':
        cabinet(0.752, cedar, 2)
        slab(0.752, 0.056, larch)
        for (let i = 0; i < 3; i++)
          box(-0.282, 0, 0.808 + i * 0.055, 0.445 - 0.019 * i, 0.331, 0.054, [teal, cream, ochre][i])
        break
      case 'wardrobe':
        cabinet(1.92, cedar, 2)
        slab(1.92, 0.052, bark)
        break
      case 'nightstand':
        cabinet(0.5, cedar, 1)
        slab(0.5, 0.045, larch)
        if (vacant) break
        m.cone(0, 0, 0.545, 0.1, 0.082, 0.14, cloth ?? teal, 8)
        m.cone(0, 0, 0.685, 0.174, 0.112, 0.19, cream, 8)
        break
      case 'lowTable':
        legs(0.393)
        slab(0.38, 0.055, larch)
        box(-0.19, -0.04, 0.435, 0.29, 0.24, 0.053, cloth ?? blue)
        box(-0.198, -0.044, 0.446, 0.29, 0.226, 0.029, white)
        m.cone(0.354, 0.161, 0.435, 0.063, 0.07, 0.106, cream, 8)
        break
      case 'firewood':
        slab(0, 0.08, bark)
        for (const s of [-1, 1]) box(s * 0.36, 0, 0.08, 0.052, d, 0.47, iron)
        for (let i = 0; i < 2; i++)
          row((3 - i) * 0.197, 3 - i, (u) => {
            const z = 0.186 + i * 0.175
            m.tube([u, -0.2, z], [u, 0.188, z], 0.098, bark, 6)
            // A split end is a single flat face on the log.
            m.quad(
              [u - 0.077, 0.19, z],
              [u, 0.19, z + 0.075],
              [u + 0.077, 0.19, z],
              [u, 0.19, z - 0.075],
              larch,
            )
          })
        break
      case 'linenBench':
        legs(0.407)
        slab(0.385, 0.06, larch)
        for (const s of [-1, 1]) {
          const x = s * 0.21
          box(x, 0, 0.445, 0.365, 0.345, 0.081, cream)
          box(x, 0, 0.526, 0.36, 0.32, 0.073, linen)
          box(x, 0.087, 0.599, 0.36, 0.038, 0.005, cloth ?? sage)
        }
        break
      case 'luggage':
        legs(0.35)
        slab(0.34, 0.05, cedar)
        box(0.035, 0, 0.39, 0.68, 0.4, 0.29, cloth ?? blue)
        for (const s of [-1, 1]) box(0.035 + s * 0.21, 0, 0.39, 0.047, 0.416, 0.303, bark)
        box(0.035, 0.212, 0.5, 0.172, 0.048, 0.078, iron)
        break
      case 'dropLeaf':
      case 'trailDesk':
      case 'writing':
      case 'desk':
      case 'charts':
      case 'dining':
      case 'school':
      case 'worktop':
      case 'waterBench':
      case 'breakfast':
      case 'counter':
      case 'pulpit':
      case 'cart': {
        const h =
          item === 'pulpit'
            ? 1.12
            : item === 'counter'
              ? 1
              : item === 'cart' || item === 'worktop' || item === 'waterBench'
                ? 0.9
                : 0.74
        if (item === 'counter' || item === 'pulpit') cabinet(h - 0.045, cedar)
        else legs(h, iron)
        slab(h - 0.045, 0.075, item === 'cart' ? zinc : larch)
        if (vacant) break
        if (item === 'desk' || item === 'counter') {
          // Leave the end facing the stockroom free for the shears.
          screen(item === 'counter' && turn === 1 ? 0.37 : -0.37, h + 0.03)
          box(-0.37, 0.16, h + 0.032, 0.41, 0.15, 0.024, iron)
          if (item === 'desk') {
            box(0.39, 0.01, h + 0.033, 0.31, 0.27, 0.021, white)
            m.cone(0.47, -0.2, h + 0.033, 0.062, 0.068, 0.118, teal)
          }
        } else if (item === 'writing' || item === 'trailDesk') {
          if (item === 'trailDesk') {
            box(0.128, 0.016, h + 0.031, 0.635, 0.401, 0.022, white)
            box(0.128, 0.016, h + 0.053, 0.581, 0.354, 0.008, 0x95aa75)
            for (let i = 0; i < 3; i++)
              box(-0.058 + i * 0.18, (i - 1) * 0.067, h + 0.061, 0.187, 0.073, 0.009, 0x4e899e)
          } else {
            for (const s of [-1, 1]) box(0.084 + s * 0.092, 0.045, h + 0.031, 0.181, 0.24, 0.034, white)
            box(0.062, 0.104, h + 0.068, 0.017, 0.182, 0.009, brick)
            box(0.323, 0.03, h + 0.03, 0.018, 0.18, 0.021, ochre)
          }
          m.cone(-0.349, -0.134, h + 0.031, 0.081, 0.087, 0.18, cloth ?? teal, 8)
          m.cone(-0.349, -0.134, h + 0.211, 0.178, 0.112, 0.185, cream, 8)
        } else if (item === 'dropLeaf') {
          box(0, 0.05, 0, 0.375, 0.34, 0.116, bark)
          m.cone(0, 0.05, 0.116, 0.06, 0.06, 0.28, iron)
          m.cone(0, 0.05, 0.396, 0.187, 0.198, 0.062, teal, 8)
          box(-0.108, 0.02, h + 0.036, 0.324, 0.26, 0.031, white)
          m.cone(0.296, -0.042, h + 0.034, 0.072, 0.077, 0.12, cloth ?? blue, 8)
        } else if (item === 'charts') {
          // A folded valley chart and one mug on the pilot's kitchen table.
          box(-0.1, 0, h + 0.037, 1.04, 0.67, 0.014, white)
          box(-0.1, 0, h + 0.048, 0.97, 0.6, 0.011, 0x9eaf80)
          const river = [
            [-0.58, -0.17],
            [-0.36, -0.17],
            [-0.15, 0.05],
            [0.07, 0.05],
            [0.18, -0.08],
            [0.395, -0.08],
          ]
          for (let i = 1; i < river.length; i++) {
            const [x, y] = river[i - 1],
              [a, b] = river[i]
            m.tube([x, y, h + 0.055], [a, b, h + 0.055], 0.033, 0x4d93a6, 5)
          }
          m.cone(-0.19, -0.11, h + 0.054, 0.064, 0.064, 0.02, 0xf46420, 6)
          m.cone(0.63, -0.16, h + 0.03, 0.082, 0.089, 0.14, teal, 8)
          m.cone(0.63, -0.16, h + 0.17, 0.067, 0.067, 0.007, dark, 8)
        } else if (item === 'waterBench') {
          // Incoming filters sit beside the twin canisters. Keep the
          // right end empty until the pilot actually puts them there.
          m.box(-0.87, -0.19, h + 0.03, 0.65, 0.4, 0.076, iron)
          for (const x of [-0.69, -0.39]) {
            m.cone(x, 0, h + 0.106, 0.116, 0.116, 0.42, teal, 8)
            m.cone(x, 0, h + 0.526, 0.125, 0.125, 0.065, white, 8)
          }
          box(-0.54, 0, h + 0.595, 0.48, 0.068, 0.071, zinc)
        } else if (item === 'breakfast') {
          box(-0.33, 0.044, h + 0.031, 0.62, 0.44, 0.035, bark)
          box(-0.36, 0.03, h + 0.066, 0.39, 0.24, 0.1, ochre)
          box(-0.36, 0.03, h + 0.166, 0.32, 0.17, 0.042, larch)
          for (const s of [-1, 1]) {
            m.cone(s * 0.64, 0.23 * s, h + 0.032, 0.077, 0.091, 0.151, s > 0 ? white : red, 8)
            m.cone(s * 0.64, 0.23 * s, h + 0.183, 0.073, 0.073, 0.006, bark, 8)
          }
          m.cone(0.31, -0.08, h + 0.032, 0.12, 0.12, 0.29, pine, 8)
          m.cone(0.31, -0.08, h + 0.322, 0.12, 0.058, 0.068, iron, 8)
        } else if (item === 'dining') {
          for (const u of [-0.52, 0.52])
            for (const v of [-0.24, 0.24]) m.cone(u, v, h + 0.03, 0.125, 0.139, 0.026, white, 10)
          m.cone(0, 0, h + 0.03, 0.1, 0.16, 0.12, pine, 8)
          for (let i = 0; i < 3; i++)
            m.cone((i - 1) * 0.095, i === 1 ? 0.045 : -0.034, h + 0.145, 0.058, 0.05, 0.075, i ? red : ochre)
        } else if (item === 'worktop') {
          box(-0.71, 0.13, h + 0.03, 0.29, 0.37, 0.18, iron)
          for (let i = 0; i < 4; i++)
            box(0.21 + i * 0.14, -0.02, h + 0.03, 0.06, 0.33, 0.04, i % 2 ? red : steel)
        } else if (item === 'cart') {
          slab(0.19, 0.049, iron)
          for (const s of [-1, 1]) box(0.16 * s, 0, h + 0.03, 0.265, 0.33, 0.14, s === 1 ? red : white)
        } else box(0, 0, h + 0.031, 0.4, 0.27, 0.03, item === 'school' ? blue : white)
        break
      }
      case 'shoeRack':
        // Low enough to sit below a porch window and to sit on.
        for (const s of [-1, 1]) box(s * 0.62, 0, 0, 0.085, 0.46, 0.442, bark)
        slab(0.407, 0.072, larch)
        for (const pair of [-0.311, 0.298])
          for (const s of [-1, 1]) {
            const x = pair + s * 0.113
            box(x, 0.047, 0, 0.17, 0.345, 0.126, iron)
            box(
              x,
              -0.014,
              0.126,
              0.157,
              0.204,
              pair > 0 ? 0.198 : 0.097,
              pair > 0 ? (cloth ?? pine) : leather,
            )
          }
        break
      case 'bootBench':
      case 'pegs': {
        const seat = item === 'bootBench'
        const back = -b + 0.085
        for (const s of [-1, 1]) box(s * 0.71, back, 0, 0.071, 0.075, 1.75, bark)
        box(0, back, 1.49, 1.62, 0.083, 0.17, cedar)
        if (seat) {
          box(0, 0.085, 0.384, 1.62, 0.469, 0.073, larch)
          for (const s of [-1, 1]) box(s * 0.695, 0.085, 0, 0.084, 0.43, 0.389, bark)
        }
        for (const [x, coat] of [
          [-0.43, cloth ?? ochre],
          [0.29, cloth === teal ? 0xdf6a28 : pine],
        ]) {
          box(x, back + 0.096, 0.728, 0.412, 0.18, 0.655, coat)
          box(x, back + 0.096, 1.34, 0.276, 0.17, 0.146, coat)
          box(x, back + 0.096, 1.13, 0.426, 0.193, 0.064, cream)
          for (const s of [-1, 1]) {
            box(x + s * 0.112, 0.027, 0, 0.162, 0.34, 0.118, iron)
            box(x + s * 0.112, -0.04, 0.118, 0.15, 0.199, 0.136, leather)
          }
        }
        break
      }
      case 'prep':
      case 'kettle':
        cabinet(0.858, sage, item === 'kettle' ? 1 : 2)
        slab(0.858, 0.048, larch)
        if (vacant) break
        if (item === 'prep') {
          box(-0.16, 0, 0.906, 0.47, 0.32, 0.036, cream)
          box(-0.415, 0, 0.906, 0.107, 0.106, 0.036, cream)
          m.cone(0.345, -0.1, 0.906, 0.109, 0.117, 0.19, teal, 8)
          for (const s of [-1, 1])
            m.tube([0.345, -0.1, 1.065], [0.345 + s * 0.081, -0.1, 1.25], 0.027, bark, 5)
        } else {
          m.cone(-0.116, -0.045, 0.906, 0.135, 0.098, 0.221, iron, 8)
          m.cone(-0.116, -0.045, 1.127, 0.105, 0.048, 0.042, steel, 8)
          m.tube([-0.21, -0.045, 0.954], [-0.31, -0.045, 1.117], 0.037, iron, 6)
          m.cone(0.194, 0.066, 0.906, 0.06, 0.064, 0.104, cream, 8)
        }
        break
      case 'washer':
        box(0, -0.013, 0, w, d - 0.026, 0.876, linen)
        box(0, b - 0.013, 0.702, w, 0.026, 0.106, iron)
        m.tube([0, b - 0.045, 0.394], [0, b - 0.009, 0.394], 0.237, steel, 12)
        m.tube([0, b - 0.01, 0.394], [0, b, 0.394], 0.173, glass, 12)
        for (let i = 0; i < 2; i++) box(0, 0.019, 0.876 + 0.068 * i, 0.43, 0.33, 0.068, i ? white : teal)
        break
      case 'icebox':
        cabinet(0.855, zinc, 1)
        slab(0.855, 0.051, larch)
        box(0, b - 0.012, 0.634, w, 0.024, 0.028, steel)
        box(0.165, -0.09, 0.906, 0.235, 0.18, 0.147, cream)
        box(0.165, -0.09, 1.053, 0.25, 0.19, 0.037, cloth ?? teal)
        break
      case 'sink':
      case 'range':
      case 'stove':
      case 'oven':
      case 'fridge': {
        const h = item === 'stove' ? 0.76 : item === 'oven' ? 1.6 : item === 'fridge' ? 1.81 : 0.86
        // Non-combustible stone extends in front of the firebox.
        if (item === 'stove') m.sheet(-0.464, -0.429, 0.021, 0.928, 1.119, 0x8d8272)
        cabinet(h, item === 'stove' ? iron : item === 'sink' ? sage : zinc, item === 'sink' ? 2 : 1)
        slab(h, 0.047, item === 'stove' ? steel : linen)
        if (item === 'sink') {
          box(-0.12, 0, h + 0.045, 0.62, 0.39, 0.023, iron)
          box(-0.12, 0, h + 0.07, 0.55, 0.34, 0.014, 0x8bb3b2)
          box(-0.12, -0.23, h + 0.045, 0.05, 0.05, 0.23, steel)
          box(-0.12, -0.14, h + 0.26, 0.05, 0.21, 0.04, steel)
        } else if (item === 'fridge') {
          box(0, b - 0.015, 1.28, w, 0.024, 0.042, iron)
        } else {
          // Fit the inset between the door and its projecting handle.
          box(0, b - 0.018, 0.22, w * 0.8, 0.012, h - 0.39, dark)
          if (item === 'range')
            for (const s of [-1, 1])
              for (const t of [-1, 1]) m.cone(s * 0.172, t * 0.155, h + 0.047, 0.123, 0.123, 0.024, steel, 10)
          else if (item === 'stove') {
            const base = h + .045
            m.cone(0, -.14, base, .084, .084, ceiling ? ceiling - base : 1.69, steel)
            if (ceiling) m.cone(0, -.14, ceiling - .073, .11, .151, .067, iron)
          }
          else for (const z of [0.48, 0.91]) box(0, b - 0.012, z, 1, 0.026, 0.13, ochre)
        }
        break
      }
      case 'shower':
        // A walk-in tray with one splash wall. The open side faces the
        // centre of the room so the overhead camera can see the fittings.
        slab(0, 0.078, linen)
        box(0, 0, 0.078, w - 0.097, d - 0.097, 0.012, 0x9dbcbf)
        m.cone(0, -0.22, 0.09, 0.066, 0.066, 0.01, zinc, 7)
        box(0, -b + 0.034, 0.078, w, 0.068, 1.94, 0x78a6a3)
        box(0, -b + 0.077, 1.71, w, 0.018, 0.098, linen)
        box(0, -0.374, 0.97, 0.039, 0.04, 0.985, steel)
        box(0, -0.276, 1.91, 0.04, 0.246, 0.046, steel)
        m.cone(0, -0.155, 1.883, 0.135, 0.081, 0.062, zinc, 8)
        box(0, -0.37, 0.945, 0.33, 0.093, 0.075, steel)
        break
      case 'basin':
        cabinet(0.76, teal, 1)
        slab(0.76, 0.093, white)
        box(0, 0.047, 0.853, 0.466, 0.278, 0.019, 0xacc6c8)
        box(0, -0.153, 0.853, 0.044, 0.051, 0.182, iron)
        box(0, -0.09, 1.004, 0.044, 0.165, 0.037, iron)
        break
      case 'bath':
        slab(0, 0.51, white)
        box(0, 0.05, 0.51, w - 0.16, d - 0.29, 0.018, 0x9bbfc1)
        box(0, -0.76, 0.51, 0.065, 0.058, 0.17, iron)
        box(0, -0.67, 0.64, 0.065, 0.216, 0.045, iron)
        if (!vacant) box(-0.373, 0.35, 0.513, 0.101, 0.48, 0.044, teal)
        break
      case 'toilet':
        box(0, -0.264, 0, w, 0.212, 0.814, linen)
        box(0, -0.265, 0.814, w, 0.21, 0.042, white)
        m.cone(0, 0.05, 0, 0.137, 0.205, 0.351, linen, 9, 1.285)
        m.cone(0, 0.105, 0.351, 0.215, 0.215, 0.058, white, 10, 1.19)
        m.cone(0, 0.094, 0.409, 0.142, 0.142, 0.019, 0x92b2b7, 10, 1.29)
        break
      case 'locker':
        cabinet(1.86, blue)
        break
      case 'tool':
        cabinet(0.94, red, 1)
        slab(0.94, 0.041, iron)
        for (let i = 0; i < 5; i++) box(0, b - 0.017, 0.151 + i * 0.144, w - 0.08, 0.034, 0.036, steel)
        break
      case 'bread':
      case 'produce': {
        // Seen over the shoulder, the food is the sign for the shop.
        // Put the stock on the counter where it reads from the doorway.
        const bread = item === 'bread'
        const top = bread ? 0.93 : 0.78
        legs(top - 0.08, bark)
        slab(0.19, 0.058, cedar)
        slab(top - 0.08, 0.08, bread ? 0xe0b576 : larch)
        for (const s of [-1, 1]) {
          box(0, s * (b - 0.026), top, w, 0.052, 0.092, cedar)
          box(s * (a - 0.026), 0, top, 0.052, d - 0.104, 0.092, cedar)
        }
        if (bread) {
          row(w - 0.13, 5, (u, i) => {
            m.cone(u, 0, top, 0.141, 0.112, 0.117, i % 3 ? 0xba6126 : 0x934721, 8, 1.91)
            m.cone(u, 0, top + 0.117, 0.112, 0.072, 0.053, i % 3 ? 0xf3b04d : 0xe49142, 8, 1.91)
            // Three slashes open into a pale crumb with a toasted lip.
            for (const y of [-.073, 0, .073]) {
              const r = y ? .041 : .064
              m.quad([u-r,y-.023,top+.171],[u+.012,y-.014,top+.174],
                [u+r,y+.021,top+.171],[u-.012,y+.009,top+.174],0xffdb88)
              m.quad([u-r,y-.023,top+.171],[u-.012,y+.009,top+.174],
                [u+r,y+.021,top+.171],[u-.015,y+.02,top+.171],0x9c471e)
            }
          })
        } else appleLayer(m, 0, 0, top, w, d)
        break
      }
      case 'shelf':
      case 'medicine':
      case 'books':
      case 'rack': {
        const h = 1.83
        legs(h, steel)
        const count = 4
        for (let i = 0; i < count; i++) {
          const z = 0.16 + (i * (h - 0.16)) / count
          slab(z, 0.06, item === 'medicine' ? white : cedar)
          const groups = item === 'books' ? 6 : 5
          row(w - 0.11, groups, (u, j) => {
            const color = [teal, ochre, red, linen, blue, larch][(i * 3 + j) % 6]
            if (item === 'medicine' && (i + j) % 3 === 1)
              m.cone(u, 0.04, z + 0.06, 0.081, 0.093, 0.19, teal, 6)
            else
              box(
                u,
                0,
                z + 0.06,
                (w - 0.15) / groups - 0.021,
                d - 0.126,
                0.19 + 0.039 * ((i + j) % 4),
                item === 'medicine' ? [white, linen, sage][j % 3] : color,
              )
          })
        }
        slab(h, 0.044, bark)
        break
      }
      case 'carton':
        slab(0, .36, 0xad8157)
        slab(.36, .022, 0xc79b69)
        box(0, 0, .382, .078, d, .008, 0xe3c292)
        for (const s of [-1, 1]) box(0, s * b, .27, .078, .008, .12, 0xe3c292)
        break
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
        if (item === 'board') {
          for (let j = 0; j < 3; j++)
            box(-0.421, 0.086, 1.19 + j * 0.132, 0.676 + (j % 2) * 0.19, 0.02, 0.026, cream)
          for (const x of [0.311, 0.714]) {
            box(x, 0.089, x > 0.5 ? 1.08 : 1.228, 0.331, 0.02, 0.437, x > 0.5 ? ochre : white)
            box(x, 0.109, x > 0.5 ? 1.446 : 1.592, 0.062, 0.039, 0.059, red)
          }
        }
        break
      case 'piano':
        cabinet(1.18, dark)
        box(0, b - 0.126, 0.77, 1.42, 0.252, 0.058, cream)
        row(1.35, 19, (u) => box(u, b - 0.164, 0.83, 0.03, 0.132, 0.021, dark))
        break
      case 'rollers': return rollerTable(m)
      case 'skids': return timberSkids(m)
      case 'sortingBay': return sortingBay(m, Math.sign(y))
      case 'craneDesk': return craneConsole(m)
      case 'cranePost': return cranePost(m)
      case 'monitor':
      case 'console':
        cabinet(0.95, iron)
        row(w, item === 'monitor' ? 1 : 3, (u) => screen(u, 0.95))
        break
      case 'turbine':
      case 'tank':
      case 'pump':
      case 'hose':
      case 'gearbox':
      case 'tyres':
      case 'compressor':
      case 'airTank':
      case 'logDeck':
      case 'sawLine':
      case 'logs':
      case 'fans':
      case 'pipeValve':
      case 'feeder':
      case 'gate':
      case 'rail':
      case 'saddle':
      case 'fleece':
      case 'press':
      case 'wool':
      case 'milker':
        machinery(item, { m, box, slab, legs, cabinet, w, d, a, b })
        break
      case 'belt':
        legs(0.9, iron)
        slab(0.82, 0.094, steel)
        row(w - 0.22, 16, (u) => m.tube([u, -b + 0.04, 0.91], [u, b - 0.04, 0.91], 0.081, zinc, 7))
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
          box(0, 0, i * h, w, d - 0.012, h - 0.02, item === 'bales' ? 0xd5aa4e : i % 2 ? cedar : larch)
        }
        for (const s of [-1, 1])
          box(s * w * 0.31, 0, 0, 0.047, d, n === 7 ? 1.052 : 1.02, item === 'bales' ? cream : bark)
        break
      }
      default:
        equipment(item, { m, box, slab, legs, cabinet, w, d, a, b, cloth })
    }
  })
}
