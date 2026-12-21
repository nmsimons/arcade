import type { Mesh } from '../geometry.ts'
import type { Item } from './dimensions.ts'
import { cream, glass, row, steel } from './structure.ts'
import { palette } from './inventory.ts'

const { bark, cedar, larch, zinc, pine, sage, ochre, blue, red, iron, teal } = palette
const white = 0xfbf2d9
const enamel = 0xc3dad3

export type Fixture = {
  m: Mesh
  box(x: number, y: number, z: number, w: number, d: number, h: number, color: number): void
  legs(height: number, color?: number): void
  slab(z: number, h: number, color: number): void
  cabinet(height: number, color: number, panels?: number): void
  w: number
  d: number
  a: number
  b: number
  cloth?: number
}

// These are work surfaces. Make their use readable from above and keep
// the side closest to the worker free for the actor's hands.
export function equipment(item: Item, fixture: Fixture) {
  const { m, box, slab, legs, cabinet, w, d, a, b, cloth } = fixture
  function top(height: number, color = larch, base = cedar) {
    cabinet(height - 0.066, base)
    slab(height - 0.066, 0.066, color)
  }
  function mug(x: number, y: number, z: number, color: number) {
    m.cone(x, y, z, 0.061, 0.069, 0.104, color, 8)
    m.cone(x, y, z + 0.104, 0.056, 0.056, 0.009, bark, 8)
  }
  function label(x: number, y: number, z: number, c: number) {
    box(x, y, z, 0.32, 0.234, 0.041, c)
    box(x, y, z + 0.041, 0.25, 0.186, 0.012, white)
  }
  switch (item) {
    case 'bar':
      top(1.058, bark)
      for (const x of [-0.397, 0.41]) {
        box(x, 0.009, 1.058, 0.283, 0.317, 0.018, cedar)
        mug(x, 0.018, 1.076, cream)
      }
      break
    case 'stool':
      m.cone(0, 0, 0, 0.201, 0.152, 0.088, iron, 8)
      m.cone(0, 0, 0.088, 0.073, 0.073, 0.561, iron, 8)
      m.cone(0, 0, 0.637, 0.201, 0.205, 0.091, bark, 8)
      break
    case 'ledger':
      top(1)
      for (const s of [-1, 1]) box(0.192 * s, 0.05, 1, 0.37, 0.352, 0.044, white)
      box(0, 0.061, 1.044, 0.021, 0.369, 0.008, red)
      box(0.264, 0.065, 1.044, 0.023, 0.216, 0.014, blue)
      m.cone(-0.657, -0.123, 1, 0.122, 0.122, 0.041, iron, 8)
      m.cone(-0.657, -0.123, 1.041, 0.096, 0.041, 0.088, ochre, 8)
      m.cone(-0.657, -0.123, 1.129, 0.022, 0.022, 0.035, steel, 6)
      break
    case 'till':
      top(0.924)
      box(0.03, -0.027, 0.924, 0.469, 0.372, 0.119, iron)
      box(0.03, -0.135, 1.043, 0.417, 0.156, 0.161, zinc)
      box(0.03, -0.055, 1.104, 0.31, 0.018, 0.065, glass)
      box(0.021, 0.066, 1.043, 0.27, 0.134, 0.017, enamel)
      box(-0.335, 0.033, 0.924, 0.184, 0.254, 0.043, cream)
      break
    case 'manifest':
      // A waist-high standing desk for loads, kept clear for Kit to write
      // on. Keep the load sheets and dispatch tags together.
      top(1.015)
      label(0.046, 0.075, 1.015, bark)
      box(0.273, 0.088, 1.015, 0.024, 0.207, 0.024, ochre)
      for (const s of [-1, 1]) {
        box(-0.397, s * 0.132, 1.015, 0.278, 0.224, 0.115, s > 0 ? iron : teal)
        box(-0.397, s * 0.132, 1.13, 0.133, 0.064, 0.01, white)
      }
      break
    case 'sewing':
      legs(0.723)
      slab(0.698, 0.064, larch)
      // The fabric is being fed into the foot. Keep the open throat
      // and the reel readable from above.
      box(-0.084, -0.048, 0.762, 0.497, 0.245, 0.061, cream)
      box(-0.197, 0.035, 0.823, 0.293, 0.452, 0.016, cloth ?? teal)
      box(0.103, -0.048, 0.823, 0.124, 0.218, 0.235, cream)
      box(-0.072, -0.053, 1.005, 0.474, 0.153, 0.108, cream)
      box(-0.248, -0.047, 0.917, 0.118, 0.146, 0.13, cream)
      box(-0.247, -0.033, 0.839, 0.022, 0.025, 0.078, steel)
      m.cone(0.08, -0.036, 1.113, 0.044, 0.044, 0.064, red, 8)
      for (const s of [-1, 1]) {
        m.cone(0.408, s * 0.123, 0.762, 0.079, 0.079, 0.114, s > 0 ? blue : ochre, 8)
        m.cone(0.408, s * 0.123, 0.876, 0.037, 0.037, 0.016, cream, 8)
      }
      break
    case 'radio':
      legs(0.762)
      slab(0.717, 0.068, larch)
      box(-0.294, -0.094, 0.785, 0.533, 0.308, 0.247, iron)
      box(-0.342, 0.066, 0.849, 0.24, 0.023, 0.086, 0x95d1b5)
      for (const x of [-0.538, -0.119]) m.tube([x, 0.05, 0.92], [x, 0.091, 0.92], 0.044, steel, 8)
      box(-0.49, -0.179, 1.021, 0.031, 0.031, 0.377, steel)
      label(0.249, 0.057, 0.785, bark)
      mug(0.538, -0.124, 0.785, cream)
      break
    case 'fireMap':
      // Keep all four sightlines clear at the lookout. The bearing ring
      // and sight rule lie flat on the survey beneath the windows.
      legs(0.864)
      slab(0.85, 0.074, larch)
      box(0, 0, 0.924, 1.372, 0.576, 0.022, cream)
      box(0, 0, 0.946, 1.294, 0.533, 0.014, 0xacbf88)
      m.tube([-0.63, -0.178, 0.958], [-0.34, 0.08, 0.958], 0.035, blue, 5)
      m.tube([-0.34, 0.08, 0.958], [0.628, -0.052, 0.958], 0.036, blue, 5)
      m.cone(0, 0, 0.981, 0.251, 0.251, 0.02, iron, 12)
      m.cone(0, 0, 1.001, 0.211, 0.211, 0.014, cream, 12)
      m.tube([-0.236, -0.155, 1.045], [0.236, 0.155, 1.045], 0.032, red, 5)
      m.cone(0, 0, 1.052, 0.071, 0.052, 0.037, ochre, 7)
      break
    case 'keys':
    case 'mail': {
      const mail = item === 'mail'
      cabinet(0.809, mail ? blue : cedar)
      box(0, -0.079, 0.809, w, d - 0.161, 0.966, mail ? iron : bark)
      for (let j = 0; j < 3; j++) {
        const z = 0.816 + j * 0.306
        box(0, b - 0.063, z, w, 0.126, 0.048, mail ? zinc : larch)
        row(w, mail ? 4 : 3, (x, k) => {
          if (mail) {
            box(x, b - 0.098, z + 0.05, 0.299, 0.168, 0.229, (k + j) % 3 ? blue : 0x578495)
            box(x, b - 0.011, z + 0.181, 0.131, 0.021, 0.054, cream)
          } else if (k !== j || k === 1) {
            box(x, b - 0.124, z + 0.113, 0.034, 0.034, 0.137, ochre)
            box(x, b - 0.082, z + 0.095, 0.092, 0.049, 0.085, k === 1 ? blue : cream)
          }
        })
      }
      slab(1.775, 0.061, mail ? blue : cedar)
      break
    }
    case 'espresso':
      top(0.906)
      box(-0.124, 0, 0.906, 0.794, 0.512, 0.064, steel)
      box(-0.124, -0.179, 0.97, 0.794, 0.184, 0.363, teal)
      box(-0.124, -0.024, 1.248, 0.794, 0.522, 0.176, teal)
      box(-0.124, 0.222, 1.283, 0.723, 0.043, 0.071, enamel)
      for (const x of [-0.309, 0.019]) {
        m.cone(x, 0.083, 1.189, 0.072, 0.074, 0.059, steel, 8)
        mug(x, 0.083, 0.97, white)
      }
      for (let i = 0; i < 3; i++)
        m.cone(0.446, 0.021, 0.906 + i * 0.071, 0.11, 0.115, 0.071, i % 2 ? blue : white, 8)
      break
    case 'bakeTable':
      legs(0.83)
      slab(0.825, 0.084, larch)
      box(-0.183, 0.003, 0.91, 0.862, 0.533, 0.017, cream)
      m.tube([-0.61, 0.004, 0.998], [0.196, 0.004, 0.998], 0.078, cedar, 9)
      m.tube([-0.747, 0.004, 0.998], [0.34, 0.004, 0.998], 0.033, bark, 7)
      m.cone(0.6, -0.067, 0.91, 0.129, 0.227, 0.17, blue, 10)
      m.cone(0.6, -0.067, 1.08, 0.193, 0.143, 0.034, white, 10)
      break
    case 'coolingRack':
      legs(1.572, iron)
      for (let j = 0; j < 4; j++) {
        const z = 0.321 + j * 0.38
        slab(z, 0.044, zinc)
        row(w - 0.071, 3, (x, k) => {
          if (j === 3 && k === 2) return
          m.cone(x, 0, z + 0.044, 0.147, 0.122, 0.106, k === 1 ? 0xd88437 : ochre, 7, 1.6)
        })
      }
      break
    case 'pantry':
      legs(1.803, bark)
      for (let i = 0; i < 4; i++) {
        const z = 0.152 + i * 0.402
        slab(z, 0.051, cedar)
        row(w - 0.18, 4, (x, k) => {
          const c = [pine, ochre, blue, red][(i + (k >> 1)) % 4]
          if (i === 2) {
            m.cone(x, 0, z + 0.053, 0.098, 0.103, 0.226, c, 7)
            m.cone(x, 0, z + 0.279, 0.105, 0.103, 0.044, cream, 7)
          } else {
            box(x, 0, z + 0.053, 0.247, 0.292, 0.22 + (k % 2) * 0.049, c)
            box(x, 0.006, z + 0.132, 0.257, 0.297, 0.077, cream)
          }
        })
      }
      slab(1.77, 0.056, bark)
      break
    case 'packingDesk':
      legs(0.886, iron)
      slab(0.838, 0.081, larch)
      for (const s of [-1, 1]) {
        const h = s < 0 ? 0.256 : 0.382
        box(s * 0.478, -0.062, 0.919, 0.522, 0.451, h, s < 0 ? ochre : cedar)
        box(s * 0.478, -0.062, 0.919 + h, 0.07, 0.454, 0.016, cream)
        box(s * 0.478 + 0.112, 0.006, 0.919 + h, 0.108, 0.141, 0.011, white)
      }
      break
    case 'scales':
      top(0.81, zinc)
      box(0, 0.055, 0.81, 0.52, 0.448, 0.139, iron)
      m.cone(0, 0.046, 0.95, 0.182, 0.265, 0.12, enamel, 9)
      box(0, -0.256, 0.81, 0.068, 0.058, 0.471, steel)
      box(0, -0.256, 1.203, 0.371, 0.084, 0.19, blue)
      box(0, -0.207, 1.241, 0.294, 0.026, 0.104, cream)
      break
    case 'produceCrate':
      slab(0.006, 0.367, larch)
      box(0, 0, 0.367, w - 0.062, d - 0.066, 0.031, bark)
      for (const s of [-1, 1]) {
        box(0, s * (b - 0.031), 0.366, w, 0.062, 0.127, cedar)
        box(s * (a - 0.031), 0, 0.366, 0.062, d - 0.124, 0.127, cedar)
      }
      row(w - 0.14, 5, (x, k) => {
        for (const v of [-0.207, 0, 0.207])
          m.cone(x, v, 0.398, 0.092, 0.072, 0.134, cloth ?? (k > 2 ? ochre : sage), 6)
      })
      break
    case 'chillCase':
      cabinet(0.716, teal, 2)
      slab(0.716, 0.096, enamel)
      for (const s of [-1, 1]) box(s * w * 0.242, 0, 0.812, w * 0.461, d - 0.103, 0.052, 0x73a1a1)
      break
    case 'medicineBench':
      top(0.906, white, teal)
      box(-0.49, -0.048, 0.906, 0.487, 0.336, 0.17, enamel)
      box(-0.49, -0.048, 1.076, 0.509, 0.359, 0.047, teal)
      label(0.173, -0.052, 0.906, blue)
      for (const x of [0.496, 0.689]) {
        m.cone(x, -0.124, 0.906, 0.069, 0.069, 0.155, white, 7)
        m.cone(x, -0.124, 1.061, 0.07, 0.07, 0.041, teal, 7)
      }
      break
    case 'linen':
      legs(1.77, iron)
      for (let i = 0; i < 4; i++) {
        const z = 0.124 + i * 0.421
        slab(z, 0.046, enamel)
        row(w - 0.115, 2, (x, j) => {
          for (let k = 0; k < 3 - ((i + j) % 2); k++)
            box(x, 0, z + 0.046 + k * 0.097, 0.525, 0.433, 0.091, k === 1 ? 0x79aaa7 : white)
        })
      }
      slab(1.789, 0.046, teal)
      break
    case 'cotScreen':
      for (const s of [-1, 1]) {
        box(s * 0.728, 0, 0, 0.074, d, 0.081, steel)
        box(s * 0.728, 0, 0.08, 0.049, 0.058, 1.601, zinc)
      }
      box(0, 0, 1.624, w, 0.057, 0.061, enamel)
      row(w - 0.16, 6, (x, k) => box(x, 0, 0.371, (w - 0.16) / 6, 0.083, 1.251, k % 2 ? 0x69a39d : 0x72afa9))
      break
    case 'cases':
    case 'firstAid': {
      const first = item === 'firstAid'
      cabinet(0.748, first ? teal : iron, 2)
      slab(0.748, 0.068, first ? enamel : zinc)
      row(w, first ? 1 : 2, (x, k) => {
        const width = first ? 0.561 : 0.566
        box(x, 0, 0.816, width, 0.387, 0.327, first ? red : k ? blue : ochre)
        box(x, 0, 1.143, 0.216, 0.056, 0.042, steel)
        for (const s of [-1, 1]) box(x + s * 0.188, 0.188, 1.034, 0.052, 0.033, 0.082, zinc)
        if (first) {
          box(x, 0, 1.143, 0.058, 0.261, 0.015, white)
          box(x, 0, 1.146, 0.244, 0.061, 0.015, white)
        }
      })
      break
    }
    case 'parts':
    case 'climbingGear':
    case 'turnout': {
      const clothes = item === 'turnout'
      const ropes = item === 'climbingGear'
      legs(1.89, iron)
      slab(0.131, 0.06, bark)
      slab(1.888, 0.064, bark)
      box(0, -b + 0.078, 0.185, w - 0.096, 0.113, 1.716, clothes ? blue : cedar)
      if (clothes) {
        row(w - 0.143, 2, (x) => {
          box(x, -0.081, 0.584, 0.417, 0.221, 0.843, ochre)
          box(x, -0.063, 0.83, 0.424, 0.217, 0.11, cream)
          m.cone(x, -0.014, 1.434, 0.212, 0.215, 0.055, red, 8)
          m.cone(x, -0.014, 1.489, 0.172, 0.115, 0.167, red, 8)
          for (const s of [-1, 1]) box(x + s * 0.103, 0.043, 0.192, 0.154, 0.309, 0.238, steel)
        })
      } else {
        for (const s of [-1, 1]) {
          box(0, 0.01, s > 0 ? 0.579 : 0.955, w, d - 0.047, 0.052, cedar)
          row(w - 0.163, 3, (x, k) =>
            box(x, 0, s > 0 ? 0.19 : 0.63, 0.355, 0.359, 0.232, k === 1 ? blue : ochre),
          )
        }
        row(w - 0.201, 3, (x, k) => {
          if (ropes) {
            for (let i = 0; i < 8; i++) {
              const v = (j: number): [number, number, number] => [
                x + 0.139 * Math.cos((j * Math.PI) / 4),
                -0.034,
                1.432 + 0.334 * Math.sin((j * Math.PI) / 4),
              ]
              m.tube(v(i), v(i + 1), 0.051, k === 1 ? blue : ochre, 5)
            }
            box(x, -0.033, 1.558, 0.343, 0.142, 0.088, red)
          } else {
            box(x, -0.11, 1.088, 0.077, 0.073, 0.504, k === 1 ? red : ochre)
            box(x, -0.113, 1.557, 0.279, 0.115, 0.127, iron)
          }
        })
      }
      break
    }
    default:
      throw Error('No model for ' + item)
  }
}
