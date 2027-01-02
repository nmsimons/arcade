import { Mesh } from './geometry.ts'
import { form, shell, type Section } from './forms.ts'
import type { Point } from './flight.ts'

// Blue merle, with copper points, one dark mask and a narrow blaze.
// Keep colour breaks in the silhouette mesh, including the uneven
// boundary between the saddle and the white collar.
const snow = 0xfff5df,
  pearl = 0xe7dfce
const ink = 0x20293a,
  slate = 0x485870,
  fog = 0x8c9bb3,
  silver = 0xbcc9d2
const copper = 0xd27a3c,
  gold = 0xefa85c,
  black = 0x191f28
const orange = 0xf76424
function part() {
  const m = new Mesh()
  m.material = 26
  return m
}

function saddle() {
  const m = part()
  m.transform = ([x, y, z]) => {
    if (x <= -0.33 || x >= 0.2) return [x, y, z]
    const twist = 0.245 * Math.sin(20 * x + 4 * z) + 0.083 * Math.sin(29 * y + 11 * z)
    const c = Math.cos(twist),
      s = Math.sin(twist)
    return [x + 0.146 * y + 0.028 * Math.sin(19 * x + 23 * y + 26 * z), y * c - z * s, y * s + z * c]
  }
  // From the right flank over the back, down the left and under the belly.
  const pattern = [
    [ink, ink, ink, slate, fog, slate, ink, copper, slate, ink, ink, ink],
    [slate, slate, ink, ink, ink, fog, slate, copper, copper, copper, ink, ink],
    [slate, silver, fog, fog, ink, ink, slate, slate, pearl, pearl, copper, fog],
    [ink, slate, slate, fog, fog, fog, ink, ink, pearl, snow, slate, fog],
    [ink, ink, fog, fog, silver, fog, silver, fog, snow, snow, fog, slate],
    [slate, fog, fog, ink, ink, slate, slate, ink, snow, snow, ink, ink],
    [slate, ink, ink, ink, slate, fog, slate, pearl, snow, snow, pearl, ink],
  ]
  form(
    m,
    [
      [-0.387, 0, 0.033, 0.068, 0.096],
      [-0.326, 0, 0.012, 0.151, 0.168],
      [-0.245, 0, 0.004, 0.174, 0.184],
      [-0.153, 0, 0.016, 0.151, 0.159],
      [-0.078, 0, 0.023, 0.142, 0.163],
      [0.004, 0, 0.008, 0.159, 0.178],
      [0.093, 0, -0.001, 0.179, 0.194],
      [0.151, 0, -0.012, 0.18, 0.21],
      [0.229, 0, 0.005, 0.189, 0.224],
      [0.321, 0, 0.013, 0.165, 0.204],
      [0.389, 0, 0.044, 0.095, 0.137],
    ],
    (i, j) => pattern[i]?.[j] ?? (j === 7 || j === 10 ? pearl : snow),
    12,
    true,
  )
  return m
}

function face() {
  const m = part()
  // A broad wedge, full cheek, a stop, then a much narrower bridge.
  // Taper the blaze and round the forehead out to the ear folds.
  m.transform = ([x, y, z]) => {
    if (z > 0.095 && Math.abs(y) < 0.087) {
      return [x, y * (x < 0.05 ? 0.18 : 0.27) + 0.005, z + 0.2 * Math.abs(y)]
    }
    if (x < 0.1 && z > 0.07 && Math.abs(y) > 0.09) return [x, y * 0.85, z + 0.044]
    return [x, y, z]
  }
  form(
    m,
    [
      [-0.136, 0, -0.016, 0.075, 0.08],
      [-0.085, 0, -0.004, 0.143, 0.142],
      [0.01, 0, 0.018, 0.158, 0.166],
      [0.082, 0, 0.019, 0.145, 0.155],
      [0.151, 0, 0.014, 0.126, 0.129],
      [0.165, 0, -0.034, 0.078, 0.075],
      [0.228, 0, -0.042, 0.073, 0.059],
      [0.263, 0, -0.052, 0.054, 0.042],
    ],
    (i, j) => {
      if (i >= 5 || j === 8 || j === 9 || (i > 0 && (j === 2 || j === 3))) return snow
      if (j === 7 || j === 10 || (i >= 2 && (j === 6 || j === 11))) return j === 7 || j === 10 ? gold : copper
      if (j <= 1 || j === 11 || (i === 0 && j <= 3)) return i === 1 && j === 1 ? slate : ink
      if (j === 4 && i >= 2) return fog
      return i === 1 || (i === 3 && j === 5) ? slate : silver
    },
    12,
    true,
  )
  m.transform = (p) => p
  for (const side of [-1, 1]) {
    const cheek = side > 0 ? ink : fog
    // Cheek feathering sweeps back into the ruff.
    form(
      m,
      [
        [-0.131, 0.146 * side, -0.112, 0.021, 0.028],
        [-0.032, 0.108 * side, -0.042, 0.065, 0.087],
        [0.066, 0.108 * side, -0.033, 0.047, 0.072],
        [0.116, 0.093 * side, -0.024, 0.014, 0.043],
      ],
      (i, j) => (j === 4 || j === 5 || (i >= 1 && j === (side > 0 ? 0 : 2)) ? copper : cheek),
      6,
      true,
    )
    form(
      m,
      [
        [0.096, 0.104 * side, 0.093, 0.012, 0.01],
        [0.145, 0.074 * side, 0.101, 0.021, 0.014],
        [0.154, 0.062 * side, 0.103, 0.01, 0.01],
      ],
      [copper, gold],
      6,
      true,
    )
    form(
      m,
      [
        [-0.089, 0.105 * side, 0.037, 0.063, 0.05],
        [-0.052, 0.095 * side, 0.121, 0.077, 0.057],
        [-0.038, 0.098 * side, 0.158, 0.049, 0.038],
      ],
      [side > 0 ? ink : slate, ink],
      6,
    )
  }
  // The dark mouth is recessed into the underside of the muzzle.
  form(
    m,
    [
      [0.116, 0, -0.055, 0.059, 0.019],
      [0.186, 0, -0.085, 0.069, 0.029],
      [0.243, 0, -0.088, 0.055, 0.012],
    ],
    [ink, black],
    7,
    true,
  )
  nose(m)
  return m
}

// The nose leather rolls over the muzzle, broad at the wings and
// narrowing under the nostrils. Keep the short lower edge rounded.
function nose(m: Mesh) {
  const outline = [
    [0, 0.036], [0.026, 0.033], [0.041, 0.02], [0.045, 0.004],
    [0.038, -0.016], [0.021, -0.035], [0, -0.039], [-0.021, -0.035],
    [-0.038, -0.016], [-0.045, 0.004], [-0.041, 0.02], [-0.026, 0.033],
  ]
  const ring = (x: number, z: number, scale: number) =>
    outline.map(([y, h]): Point => [x + 0.08 * h * scale, y * scale, z + h * scale])
  shell(
    m,
    [ring(0.237, -0.023, 0.72), ring(0.262, -0.029, 1), ring(0.283, -0.032, 0.82)],
    (i, j) => (j === 1 || j === 10 ? (i ? 0x2e333c : 0x3a3f48) : black),
  )
  for (const side of [-1, 1]) {
    const rim: Point[] = [
      [0.283, 0.011 * side, -0.039],
      [0.285, 0.014 * side, -0.03],
      [0.285, 0.022 * side, -0.027],
      [0.285, 0.03 * side, -0.028],
      [0.278, 0.039 * side, -0.035],
      [0.277, 0.038 * side, -0.04],
      [0.284, 0.026 * side, -0.039],
      [0.284, 0.017 * side, -0.042],
    ]
    for (let i = 0; i < rim.length; i++) {
      m.vertex([0.285, side * 0.022, -0.034], 0x0b0f17)
      m.vertex(rim[i], 0x0b0f17)
      m.vertex(rim[(i + 1) % rim.length], 0x0b0f17)
    }
  }
  m.quad([0.284, -0.0018, -0.035], [0.284, 0.0018, -0.035],
    [0.281, 0.001, -0.062], [0.281, -0.001, -0.062], 0x141923)
}

function eyes(detail: boolean) {
  const m = part()
  // Seat each eye in the stop alongside the blaze. The rim, iris,
  // pupil and glint share edges so they read as one curve in profile.
  for (const side of [-1, 1]) {
    const iris = side > 0 ? 0xa36a37 : 0x649fbe
    // Lower the upper lid and let the outer corner fall slightly.
    m.transform = ([x, y, z]) => [
      x - 0.24 * y - 0.15 * z,
      side * (0.073 + y),
      (z > 0 ? 0.7 * z : z) - 0.1 * y,
    ]
    const rows: Section[] = [
      [0.129, 0, 0, 0.026, 0.025],
      [0.157, 0, 0, 0.026, 0.025],
    ]
    if (detail) {
      rows.push(
        [0.161, 0, -0.001, 0.021, 0.021],
        [0.163, 0, 0.003, 0.017, 0.0165],
        [0.165, -0.005 * side, 0.009, 0.0055, 0.007],
        [0.166, -0.005 * side, 0.009, 0.0045, 0.006],
      )
    }
    form(m, rows, [black, black, iris, 0x0e1720, snow], detail ? 8 : 6, true)
  }
  m.transform = (p) => p
  return m
}

// High-set ears break forward at the fold. The last few centimetres
// can move independently of the skull as she bounds and listens.
function ear() {
  const m = part()
  form(
    m,
    [
      [-0.039, 0, -0.022, 0.044, 0.02],
      [0.005, -0.009, -0.004, 0.054, 0.024],
      [0.047, 0.014, -0.042, 0.058, 0.035],
      [0.088, 0.035, -0.108, 0.049, 0.037],
      [0.11, 0.05, -0.173, 0.012, 0.015],
    ],
    [ink],
    6,
    true,
  )
  return m
}

function bib() {
  const m = part()
  form(
    m,
    [
      [0.09, 0, -0.249, 0.034, 0.05],
      [0.066, 0, -0.149, 0.124, 0.125],
      [0.03, 0, -0.061, 0.162, 0.159],
      [-0.008, 0, 0.047, 0.186, 0.171],
      [0.01, 0, 0.147, 0.135, 0.14],
      [0.035, 0, 0.205, 0.094, 0.107],
    ],
    (i, j) => (i < 2 && j > 2 && j < 6 ? pearl : snow),
    10,
  )
  return m
}

// A folded lock tapers to a point. The long edges overlap the
// undercoat so the ruff keeps its shape through turns and head tilts.
function ruff() {
  const m = part()
  const lock = (root: Section, middle: Section, tip: Point, colour: number, shade: number) => {
    form(m, [[...tip, 0.012, 0.009], middle, root], (_, j) => (j === 2 ? shade : colour), 5)
  }
  for (const s of [-1, 1]) {
    const dark = s > 0 ? ink : slate
    const mask = s > 0 ? ink : fog
    lock([-0.034, s * 0.103, 0.21, 0.092, 0.047],
      [-0.06, s * 0.151, 0.085, 0.111, 0.05], [-0.156, s * 0.18, -0.012], dark, ink)
    lock([0.024, s * 0.125, 0.191, 0.101, 0.048],
      [0.027, s * 0.151, 0.074, 0.098, 0.047], [-0.083, s * 0.189, -0.038], mask, dark)
    lock([0.071, s * 0.108, 0.192, 0.069, 0.044],
      [0.102, s * 0.137, 0.067, 0.071, 0.05], [0.048, s * 0.164, -0.061], dark, ink)
    lock([0.087, s * 0.079, 0.155, 0.064, 0.035],
      [0.137, s * 0.109, 0.084, 0.046, 0.034], [0.151, s * 0.121, -0.021], mask, dark)
    lock([0.083, s * 0.08, 0.137, 0.056, 0.046],
      [0.13, s * 0.103, -0.052, 0.058, 0.053], [0.075, s * 0.138, -0.138], snow, pearl)
    lock([0.123, s * 0.051, 0.127, 0.043, 0.044],
      [0.156, s * 0.058, -0.068, 0.045, 0.059], [0.142, s * 0.085, -0.19], snow, pearl)
  }
  lock([0.118, 0, 0.153, 0.042, 0.052],
    [0.159, 0, -0.089, 0.051, 0.075], [0.137, 0.012, -0.246], snow, pearl)
  return m
}

// A plain leather collar, until someone buys her a scarf.
function collar() {
  const m = part()
  m.transform = ([x, y, z]) => [x, y, z - 0.169 * x + 0.042 * y]
  form(m, [[0, 0, -0.02, 0.213, 0.183], [0, 0, 0.003, 0.214, 0.184]], [0x6d4226], 16)
  return m
}

function dandelion() {
  const m = part()
  m.tube([.126, -.173, -.098], [.171, -.162, .018], .012, 0x629234, 5)
  for (let i = 0; i < 9; i++) {
    const a = 2 * Math.PI * i / 9
    const r = .046 * Math.cos(a)
    m.tube([.172, -.164, .016], [.19 + r, -.187 + r, .016 + .063 * Math.sin(a)],
      .024, i % 2 ? 0xffd32a : 0xffed46, 5)
  }
  m.tube([.18, -.178, .015], [.215, -.212, .016], .041, 0xffad16, 7)
  return m
}

function scarf(colour = orange, fold = 0xe44b18) {
  const m = part()
  m.transform = ([x, y, z]) => [x, y, z - 0.169 * x + 0.095 * y]
  form(
    m,
    [
      [0, 0, -0.042, 0.213, 0.212],
      [0, 0, 0.018, 0.219, 0.213],
      [0.01, 0, 0.029, 0.191, 0.196],
    ],
    [colour],
    10,
  )
  form(
    m,
    [
      [0.213, -0.023, -0.159, 0.017, 0.014],
      [0.207, -0.011, -0.045, 0.032, 0.112],
      [0.193, -0.007, 0.006, 0.023, 0.103],
    ],
    [fold, colour],
    6,
  )
  return m
}

function piece(rows: Section[], colours: Parameters<typeof form>[2], sides = 6, along = false) {
  const m = part()
  form(m, rows, colours, sides, along)
  return m
}

// Limb sections run from a joint at 0 down the bone to 1. Fur over
// the thigh and elbow tapers into a finer wrist and a broad white paw.
export function shepherd() {
  return {
    body: saddle(),
    head: face(),
    eyes: eyes(true),
    smallEyes: eyes(false),
    ear: ear(),
    bib: bib(),
    ruff: ruff(),
    scarf: scarf(),
    collar: collar(),
    dandelion: dandelion(),
    jaw: piece(
      [
        [-0.012, 0, 0.004, 0.036, 0.028],
        [0.046, 0, -0.018, 0.061, 0.036],
        [0.105, 0, -0.023, 0.054, 0.021],
        [0.125, 0, -0.013, 0.043, 0.015],
      ],
      [snow, pearl, snow],
      6,
      true,
    ),
    tongue: piece(
      [
        [0.19, 0, 0, 0.026, 0.031],
        [0.242, 0, -0.014, 0.025, 0.037],
        [0.273, 0, -0.035, 0.014, 0.036],
        [0.281, 0, -0.069, 0.01, 0.029],
        [0.28, 0, -0.081, 0.006, 0.014],
      ],
      [0xb54a4c, 0xdc6269, 0xe87576, 0xf38e86],
      8,
    ),
    bob: piece(
      [
        [-0.15, 0, 0.025, 0.016, 0.018],
        [-0.109, 0, 0.026, 0.057, 0.058],
        [-0.053, 0, 0.017, 0.079, 0.087],
        [0.012, 0, 0.005, 0.061, 0.064],
      ],
      [snow, slate, ink],
      7,
      true,
    ),
    thigh: piece(
      [
        [0, 0, -0.52, 0.069, 0.048],
        [-0.029, 0, -0.055, 0.146, 0.094],
        [-0.038, 0, 0.45, 0.134, 0.091],
        [-0.027, 0, 0.86, 0.102, 0.073],
        [0, 0, 1.27, 0.056, 0.056],
      ],
      [ink, slate, slate, fog],
      8,
    ),
    shin: piece(
      [
        [0, 0, -0.17, 0.068, 0.061],
        [-0.008, 0, 0.36, 0.089, 0.066],
        [-0.011, 0, 0.8, 0.054, 0.047],
        [0, 0, 1.14, 0.041, 0.038],
      ],
      [slate, copper, gold],
      6,
    ),
    upper: piece(
      [
        [0, 0, -0.35, 0.062, 0.058],
        [0, 0, 0.13, 0.104, 0.082],
        [-0.013, 0, 0.77, 0.087, 0.066],
        [-0.032, 0, 1.39, 0.04, 0.034],
      ],
      [snow, snow, pearl],
      7,
    ),
    fore: piece(
      [
        [0, 0, -0.19, 0.06, 0.053],
        [-0.011, 0, 0.24, 0.071, 0.058],
        [0, 0, 1.1, 0.041, 0.04],
      ],
      [snow, snow],
      6,
    ),
    wrist: piece(
      [
        [0, 0, -0.23, 0.043, 0.042],
        [0, 0, 1.14, 0.049, 0.046],
      ],
      [snow, pearl],
      6,
    ),
    paw: piece(
      [
        [-0.054, 0, 0.033, 0.031, 0.024],
        [-0.008, 0, 0.05, 0.058, 0.052],
        [0.056, 0, 0.036, 0.062, 0.037],
        [0.094, 0, 0.032, 0.037, 0.024],
      ],
      [pearl, snow, snow],
      6,
      true,
    ),
    // Keep the main coat patches, dark nose and bent hocks readable
    // at a distance. The paw contacts still use the full stride.
    smallBody: piece(
      [
        [-0.381, 0, 0.027, 0.091, 0.116],
        [-0.256, 0, 0.004, 0.171, 0.18],
        [-0.116, 0, 0.011, 0.152, 0.16],
        [0.031, 0, 0.012, 0.174, 0.188],
        [0.17, 0, 0, 0.189, 0.208],
        [0.335, 0, 0.021, 0.156, 0.182],
      ],
      (i, j) => {
        if (i === 4 || (j === 6 && i > 1)) return snow
        if (j === 5) return copper
        if (i === 1 || j === 1) return j === 3 || i === 2 ? fog : ink
        return (i + j) % 3 === 0 ? silver : slate
      },
      8,
      true,
    ),
    far: piece(
      [
        [-0.353, 0, 0, 0.095, 0.139],
        [0.083, 0, 0, 0.174, 0.19],
        [0.225, 0, 0.057, 0.184, 0.206],
        [0.32, 0, 0.074, 0.162, 0.198],
      ],
      [slate, snow, orange],
      6,
      true,
    ),
    smallHead: piece(
      [
        [-0.119, 0, 0, 0.121, 0.117],
        [0.024, 0, 0.011, 0.158, 0.168],
        [0.14, 0, 0.014, 0.122, 0.129],
        [0.232, 0, -0.042, 0.07, 0.059],
        [0.284, 0, -0.035, 0.042, 0.035],
      ],
      (i, j) => {
        if (i === 3) return black
        if (i === 2 || j === 1 || j === 4) return snow
        if (i && (j === 3 || j === 5)) return copper
        return j === 0 ? ink : fog
      },
      6,
      true,
    ),
    smallThigh: piece(
      [
        [0, 0, -0.32, 0.079, 0.062],
        [-0.039, 0, 0.18, 0.147, 0.099],
        [0, 0, 1.22, 0.089, 0.066],
      ],
      [ink, slate],
      5,
    ),
    smallShin: piece(
      [
        [0, 0, -0.19, 0.08, 0.064],
        [0, 0, 1.14, 0.053, 0.049],
      ],
      [copper],
      4,
    ),
    smallPaw: piece(
      [
        [-0.052, 0, 0.047, 0.052, 0.043],
        [0.036, 0, 0.044, 0.064, 0.044],
        [0.093, 0, 0.035, 0.032, 0.024],
      ],
      [snow],
      4,
      true,
    ),
    smallBob: piece(
      [
        [-0.152, 0, 0.025, 0.029, 0.024],
        [-0.074, 0, 0.016, 0.069, 0.079],
        [0.01, 0, 0.005, 0.067, 0.06],
      ],
      [snow, ink],
      4,
      true,
    ),
    smallLeg: piece(
      [
        [0, 0, 0, 0.071, 0.066],
        [0, 0, 1, 0.044, 0.048],
      ],
      [snow],
      4,
    ),
  }
}
