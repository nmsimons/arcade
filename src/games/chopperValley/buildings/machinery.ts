import type { Item } from './dimensions.ts'
import type { Fixture } from './equipment.ts'
import { cream, row, steel } from './structure.ts'
import { palette } from './inventory.ts'

const { ochre, bark, cedar, larch, iron, zinc, teal, blue, red } = palette
const alloy = 0xbcc7bc
const rubber = 0x34373a

// Heavy equipment is baked with its work envelope. The operator stands
// at +Y. Pipework, handles and stock stay inside the reserved footprint.
export function machinery(item: Item, { m, box, slab, legs, w, d, a, b }: Fixture) {
  switch (item) {
    case 'gearbox':
      legs(0.829, iron)
      slab(0.819, 0.091, larch)
      box(-0.164, 0.008, 0.91, 0.67, 0.361, 0.069, iron)
      m.tube([-0.515, 0, 1.114], [0.328, 0, 1.114], 0.104, zinc, 8)
      m.tube([-0.487, 0, 1.114], [-0.007, 0, 1.114], 0.213, blue, 10)
      for (const x of [-0.54, -0.146, 0.013]) m.tube([x, 0, 1.114], [x + 0.054, 0, 1.114], 0.229, alloy, 10)
      box(0.607, -0.104, 0.91, 0.519, 0.342, 0.068, steel)
      for (const x of [0.491, 0.714]) m.cone(x, -0.114, 0.978, 0.086, 0.086, 0.079, ochre, 7)
      break
    case 'tyres':
      for (const s of [-1, 1]) {
        box(s * (a - 0.05), 0, 0, 0.072, d - 0.044, 0.97, blue)
        box(0, s * 0.282, 0.135, w - 0.086, 0.07, 0.094, steel)
      }
      row(w - 0.206, 6, (x) => {
        m.tube([x - 0.123, 0, 0.462], [x + 0.123, 0, 0.462], 0.392, rubber, 12)
        for (const s of [-1, 1]) m.tube([x + s * 0.123, 0, 0.462], [x + s * 0.131, 0, 0.462], 0.217, zinc, 9)
      })
      break
    case 'compressor':
      for (const s of [-1, 1]) box(s * 0.357, 0, 0, 0.111, 0.546, 0.252, iron)
      m.tube([-0.58, 0, 0.438], [0.58, 0, 0.438], 0.298, red, 10)
      box(0, 0, 0.717, 0.597, 0.362, 0.179, steel)
      for (const s of [-1, 1]) m.cone(s * 0.176, 0, 0.896, 0.117, 0.117, 0.16, zinc, 7)
      box(0.421, 0, 0.791, 0.197, 0.073, 0.081, ochre)
      break
    case 'airTank':
      slab(0.009, 0.122, iron)
      for (const s of [-1, 1]) {
        m.cone(s * 0.206, 0, 0.131, 0.157, 0.157, 1.013, ochre, 8)
        m.cone(s * 0.206, 0, 1.144, 0.157, 0.079, 0.105, zinc, 8)
        box(s * 0.206, 0, 1.249, 0.113, 0.197, 0.093, teal)
      }
      box(0, 0, 0.629, 0.843, 0.399, 0.114, steel)
      break
    case 'hose':
      // Paired rolled hoses on a stand, couplings facing the aisle.
      legs(1.182, iron)
      for (const z of [0.157, 0.816]) {
        slab(z, 0.047, zinc)
        for (const x of [-0.304, 0.304]) {
          m.tube([x, -0.155, z + 0.337], [x, 0.111, z + 0.337], 0.287, red, 11)
          m.tube([x, 0.108, z + 0.337], [x, 0.138, z + 0.337], 0.189, 0xdf7238, 11)
          m.tube([x, 0.129, z + 0.337], [x, 0.238, z + 0.337], 0.094, ochre, 8)
          m.tube([x, 0.239, z + 0.337], [x, 0.263, z + 0.337], 0.063, steel, 8)
        }
      }
      break
    case 'turbine':
      m.cone(0, 0, 0, a, a, 0.218, iron, 16)
      m.cone(0, 0, 0.218, a - 0.17, a - 0.17, 1.303, teal, 14)
      for (const z of [0.351, 1.205, 1.517]) m.cone(0, 0, z, a - 0.046, a - 0.046, 0.096, zinc, 14)
      m.cone(0, 0, 1.613, a - 0.11, a - 0.304, 0.252, iron, 14)
      m.cone(0, 0, 1.865, 0.759, 0.759, 0.182, alloy, 12)
      m.cone(0, 0, 2.047, 0.333, 0.333, 0.156, ochre, 10)
      for (const s of [-1, 1]) {
        box(s * 1.336, 0, 0.372, 0.141, 0.392, 1.178, blue)
        box(0, s * 1.336, 0.372, 0.392, 0.141, 1.178, blue)
      }
      break
    case 'tank':
      for (const s of [-1, 1])
        for (const t of [-1, 1]) box(0.394 * s, 0.394 * t, 0, 0.084, 0.084, 0.327, steel)
      m.cone(0, 0, 0.213, 0.514, 0.812, 0.215, zinc, 12)
      m.cone(0, 0, 0.428, 0.812, 0.812, 1.457, alloy, 12)
      m.cone(0, 0, 1.885, 0.812, 0.487, 0.215, zinc, 12)
      m.cone(0, 0, 2.1, 0.371, 0.371, 0.092, teal, 10)
      m.tube([0, 0.492, 0.312], [0, 0.829, 0.312], 0.066, iron, 8)
      box(0, 0.741, 0.332, 0.229, 0.079, 0.073, teal)
      break
    case 'pump':
      slab(0.007, 0.214, iron)
      m.tube([-0.569, 0, 0.539], [0.391, 0, 0.539], 0.314, teal, 11)
      for (const x of [-0.566, -0.388, -0.217, -0.046, 0.295])
        m.tube([x, 0, 0.539], [x + 0.041, 0, 0.539], 0.332, zinc, 10)
      m.tube([0.32, 0, 0.539], [0.554, 0, 0.539], 0.165, iron, 8)
      m.cone(0.541, 0, 0.201, 0.172, 0.172, 0.793, iron, 8)
      m.cone(0.541, 0, 0.983, 0.199, 0.199, 0.059, ochre, 9)
      break
    case 'pipeValve':
      for (const s of [-1, 1]) {
        m.cone(s * 0.736, 0, 0, 0.236, 0.236, 0.934, teal, 10)
        m.cone(s * 0.736, 0, 0.248, 0.286, 0.286, 0.089, iron, 10)
      }
      m.tube([-0.883, 0, 0.864], [0.883, 0, 0.864], 0.241, teal, 10)
      for (const x of [-0.332, 0.248]) m.tube([x, 0, 0.864], [x + 0.086, 0, 0.864], 0.291, alloy, 10)
      m.cone(0, 0, 0.993, 0.143, 0.088, 0.302, steel, 8)
      m.cone(0, 0, 1.295, 0.26, 0.26, 0.081, red, 9)
      m.cone(0, 0, 1.376, 0.102, 0.102, 0.06, ochre, 7)
      break
    case 'logDeck':
    case 'sawLine': {
      const mill = item === 'sawLine'
      for (const s of [-1, 1]) {
        box(0, s * 0.554, 0.67, w, 0.15, 0.191, iron)
        for (const x of [-a + 0.23, 0, a - 0.23]) box(x, s * 0.549, 0.008, 0.172, 0.175, 0.712, steel)
      }
      row(w - 0.214, mill ? 12 : 10, (x) => m.tube([x, -0.623, 0.899], [x, 0.623, 0.899], 0.089, zinc, 7))
      m.tube([-a + 0.413, 0, 1.244], [a - 0.493, 0, 1.244], 0.261, bark, 9)
      m.tube([-a + 0.386, 0, 1.244], [-a + 0.412, 0, 1.244], 0.219, 0xe1aa68, 9)
      if (mill) {
        // A single guarded head straddles the feed. The log can pass
        // below it without crossing either of the operator's controls.
        for (const s of [-1, 1]) box(0.769, s * 0.582, 0.218, 0.516, 0.362, 2.113, blue)
        box(0.769, 0, 2.137, 0.703, 1.528, 0.565, ochre)
        box(0.769, 0, 1.538, 0.153, 0.913, 0.622, iron)
        box(0.739, 0.758, 1.219, 0.345, 0.051, 0.376, steel)
        box(0.739, 0.785, 1.283, 0.213, 0.009, 0.218, 0x9fc3b9)
      }
      break
    }
    case 'logs':
      for (const s of [-1, 1]) box(s * 1.36, 0, 0, 0.183, d, 0.14, bark)
      for (let j = 0; j < 3; j++)
        row((3 - j) * 0.471, 3 - j, (y) => {
          const z = 0.369 + j * 0.405
          m.tube([-a + 0.02, y, z], [a - 0.02, y, z], 0.234, j === 1 ? cedar : bark, 8)
          for (const s of [-1, 1]) m.tube([s * (a - 0.022), y, z], [s * a, y, z], 0.21, larch, 8)
        })
      break
    case 'fans':
      box(0, -0.06, 0, w, d - 0.12, 1.687, iron)
      box(0, 0, 1.687, w, d, 0.143, red)
      for (const x of [-0.613, 0.613]) {
        m.tube([x, b - 0.14, 0.931], [x, b - 0.099, 0.931], 0.493, steel, 12)
        for (let j = 0; j < 4; j++) {
          const angle = Math.PI * 0.5 * j + 0.48
          m.tube(
            [x, b - 0.086, 0.931],
            [x + 0.382 * Math.cos(angle), b - 0.086, 0.931 + 0.382 * Math.sin(angle)],
            0.081,
            zinc,
            4,
          )
        }
        m.tube([x, b - 0.11, 0.931], [x, b - 0.048, 0.931], 0.136, ochre, 7)
      }
      break
    case 'gate':
    case 'rail': {
      const gate = item === 'gate'
      for (const s of [-1, 1]) box(s * (a - 0.068), 0, 0.005, 0.116, 0.148, 1.429, bark)
      for (const z of [0.291, 0.806, 1.246]) box(0, 0, z, w - 0.108, 0.103, 0.132, cedar)
      if (gate) {
        m.tube([-0.797, 0.043, 0.407], [0.797, 0.043, 1.257], 0.066, larch, 4)
        box(0.74, 0, 1.328, 0.236, 0.15, 0.082, iron)
      }
      break
    }
    case 'feeder':
      legs(0.572, bark)
      slab(0.531, 0.16, cedar)
      for (const s of [-1, 1]) {
        box(0, s * (b - 0.061), 0.691, w, 0.109, 0.337, larch)
        box(s * (a - 0.055), 0, 0.691, 0.11, d - 0.218, 0.337, larch)
      }
      row(w - 0.26, 3, (x, i) => box(x, 0, 0.673, 0.664, d - 0.241, 0.397 - i * 0.052, ochre))
      break
    case 'saddle':
      legs(1.504, bark)
      slab(1.249, 0.104, cedar)
      for (const x of [-0.334, 0.334]) {
        box(x, 0, 1.352, 0.494, 0.528, 0.114, bark)
        for (const s of [-1, 1]) {
          box(x, s * 0.274, 0.953, 0.513, 0.127, 0.457, cedar)
          box(x, s * 0.265, 1.402, 0.319, 0.134, 0.142, bark)
        }
        box(x, 0.287, 0.68, 0.137, 0.092, 0.342, bark)
        box(x, 0.287, 0.666, 0.278, 0.104, 0.084, zinc)
      }
      break
    case 'fleece':
      legs(0.926, iron)
      for (const s of [-1, 1]) box(0, s * 0.457, 0.831, w, 0.073, 0.086, bark)
      row(w, 13, (x) => box(x, 0, 0.91, 0.115, d, 0.043, larch))
      for (const s of [-1, 1]) m.cone(s * 0.335, 0, 0.956, 0.379, 0.327, 0.137, cream, 7)
      m.cone(0.034, -0.061, 0.986, 0.391, 0.31, 0.163, 0xead3a5, 7)
      break
    case 'press':
      slab(0, 0.2, iron)
      for (const s of [-1, 1]) box(s * 0.577, 0, 0.201, 0.182, 0.443, 2.344, teal)
      box(0, 0, 2.348, w, 0.55, 0.279, teal)
      m.cone(0, 0, 1.464, 0.143, 0.143, 0.921, zinc, 9)
      box(0, 0, 1.302, 0.963, 1.076, 0.2, ochre)
      box(0, 0, 0.2, 0.921, 1.002, 0.776, cream)
      break
    case 'wool':
      for (let j = 0; j < 2; j++)
        box(0, 0, 0.564 * j, w - 0.042, d - 0.044, 0.564, j ? cream : 0xd9cbac)
      // A continuous strap wraps the stack and sits proud of the top.
      for (const s of [-1, 1]) box(s * 0.493, 0, 0, 0.052, d, 1.14, blue)
      break
    case 'milker':
      for (const s of [-1, 1]) {
        box(s * 0.918, -0.269, 0, 0.086, 0.113, 1.51, iron)
        box(0, -0.26, s > 0 ? 1.333 : 0.631, w, 0.1, 0.085, zinc)
      }
      m.tube([-0.843, -0.26, 1.123], [0.843, -0.26, 1.123], 0.042, teal, 8)
      for (const x of [-0.327, 0.327]) {
        m.cone(x, 0, 0.103, 0.183, 0.183, 0.438, alloy, 8)
        m.cone(x, 0, 0.541, 0.192, 0.081, 0.134, teal, 8)
        m.tube([x, 0, 0.65], [x, -0.267, 1.131], 0.034, rubber, 6)
      }
      break
    default:
      throw Error('Unknown machine ' + item)
  }
}
