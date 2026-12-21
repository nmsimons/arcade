import type { Tray } from './motorPool.ts'
import { roadFrame } from './roadFrame.ts'
import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import type { Vehicle } from './traffic.ts'
import { panels, type Deck } from './forms.ts'

const ivory = 0xffedc5,
  steel = 0x475357,
  rubber = 0x202327,
  glass = 0x213845,
  teal = 0x268476,
  chrome = 0xd1c4a4

type Wheel = { mesh: Mesh; distant: Mesh; x: number; y: number; r: number }
export function runningGear(MeshType: new () => Mesh, mode: 'driving' | 'empty' | 'far' = 'driving') {
  return {
    MeshType,
    distant: mode === 'far',
    occupied: mode === 'driving',
    wheels: [] as Wheel[],
    wheelbase: 0,
    tail: 0,
    lamps: 0,
  }
}
type Gear = ReturnType<typeof runningGear>

// Only separate the wheels on mobile models. Parked vehicles remain part
// of the static terrain batch, right down to their tyres.
function wheels(body: Mesh, axles: number[], width: number, r: number, gear?: Gear) {
  if (gear && !gear.occupied) return
  if (gear) gear.wheelbase = axles[axles.length - 1] - (axles[0] + axles[axles.length - 2]) * 0.5
  for (const s of [-1, 1])
    for (const x of axles) {
      const m = gear ? new gear.MeshType() : body
      if (gear) {
        const y = s * (width - 0.102)
        const distant = new gear.MeshType()
        distant.material = body.material
        for (let i = 0; i < 8; i++) {
          const point = (j: number, depth: number, size: number): Point => [
            Math.sin((j * Math.PI) / 4) * size,
            s * depth,
            -Math.cos((j * Math.PI) / 4) * size,
          ]
          distant.quad(
            point(i, -0.13, r),
            point(i + 1, -0.13, r),
            point(i + 1, 0.134, r),
            point(i, 0.134, r),
            rubber,
          )
          distant.quad(
            point(i, 0.134, r),
            point(i + 1, 0.134, r),
            point(i + 1, 0.139, r * 0.5),
            point(i, 0.139, r * 0.5),
            rubber,
          )
          distant.vertex(point(i, 0.139, r * 0.5), chrome)
          distant.vertex(point(i + 1, 0.139, r * 0.5), chrome)
          distant.vertex([0, s * 0.139, 0], chrome)
        }
        gear.wheels.push({ mesh: m, distant, x, y, r })
        m.material = body.material
        m.transform = ([u, v, h]) => [u - x, v - y, h - r]
      }
      // Rounded shoulders tuck into the arch. A deep steel dish reads at
      // walking distance, with three openings for judging wheel rotation.
      const count = gear ? 12 : 10
      const ring = (y: number, radius: number) =>
        Array.from({ length: count }, (_, i): Point => {
          const a = (i * Math.PI * 2) / count
          return [x + Math.sin(a) * radius, s * (width + y), r - Math.cos(a) * radius]
        })
      const back = ring(-0.24, r),
        tread = ring(0.012, r),
        side = ring(0.045, 0.846 * r)
      const lip = ring(0.045, 0.567 * r),
        dish = ring(0.024, 0.43 * r),
        cap = ring(0.056, 0.23 * r)
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count
        const band = (a: Point[], b: Point[], color: number) => m.quad(a[i], a[j], b[j], b[i], color)
        band(back, tread, rubber)
        if (gear) {
          band(tread, side, 0x292c30)
          band(side, lip, 0x1f2126)
        } else band(tread, lip, rubber)
        if (gear) {
          band(lip, dish, chrome)
          band(dish, cap, i % 4 === 0 ? steel : 0xa79e89)
        } else band(lip, cap, chrome)
        for (const a of [cap, back])
          if (i > 0 && j !== 0) {
            const color = a === cap ? ivory : rubber
            m.vertex(a[0], color)
            m.vertex(a[i], color)
            m.vertex(a[j], color)
          }
      }
    }
}

// Press each side as one continuous strip, cutting real wheel wells
// into it before the doors are separated. The flares return inwards so
// the sun can catch the lip without lighting the chassis underneath.
function bodywork(
  m: Mesh,
  l: number,
  w: number,
  z: number,
  paint: number,
  axles: number[],
  r: number,
  open: boolean,
) {
  const belt = z - 0.1
  const end = l - 0.13

  const ring = (s: number, x: number, h: number, width = w): Point => [x, s * width, h]
  for (const s of [-1, 1]) {
    const p = (x: number, h: number, width = w) => ring(s, x, h, width)
    let last = -end
    function sill(x: number) {
      m.quad(p(last, 0.4, w), p(x, 0.4, w), p(x, belt), p(last, belt), paint)
      m.quad(p(last, 0.4, w), p(x, 0.4, w), p(x, 0.31, w - 0.1), p(last, 0.31, w - 0.1), steel)
    }
    for (const x of axles) {
      const clearance = r + 0.062
      const flare = clearance + 0.056
      sill(x - flare)
      const rim = (i: number, rad: number, width: number): Point => {
        const a = (i * Math.PI) / 6
        return p(x - rad * Math.cos(a), 0.4 + (r + rad - 0.4) * Math.sin(a), width)
      }
      for (let i = 0; i < 6; i++) {
        const a = rim(i, flare, w),
          b = rim(i + 1, flare, w)
        const u = rim(i, clearance, w + 0.068),
          v = rim(i + 1, clearance, w + 0.068)
        m.quad(a, b, p(b[0], belt), p(a[0], belt), paint)
        m.quad(a, b, v, u, paint)
        m.quad(u, v, rim(i + 1, clearance, w - 0.29), rim(i, clearance, w - 0.29), 0x302c29)
      }
      last = x + flare
    }
    sill(end)
    m.quad(p(-end, belt), p(end, belt), p(l - 0.258, z, w - 0.082), p(-l + 0.227, z, w - 0.082), paint)
    const x = s * l
    const face = (y: number, h: number, dx = 0): Point => [x - s * dx, y, h]
    const setback = s < 0 ? 0.085 : 0.116
    m.quad(face(-w + 0.13, 0.4), face(w - 0.13, 0.4), face(w - 0.13, belt), face(-w + 0.13, belt), paint)
    m.quad(
      face(-w + 0.13, belt),
      face(w - 0.13, belt),
      face(w - 0.224, z, setback),
      face(-w + 0.224, z, setback),
      paint,
    )
    for (const t of [-1, 1]) {
      const a = face(t * (w - 0.13), 0.4),
        b = face(t * (w - 0.13), belt)
      const c = ring(t, s * end, belt),
        d = ring(t, s * end, 0.4, w)
      m.quad(a, b, c, d, paint)
      m.quad(c, b, face(t * (w - 0.224), z, setback), ring(t, s * (l - setback - 0.142), z, w - 0.082), paint)
    }
    if (!open)
      m.quad(
        face(-w + 0.224, z, setback),
        face(w - 0.224, z, setback),
        face(w - 0.082, z, setback + 0.142),
        face(-w + 0.082, z, setback + 0.142),
        paint,
      )
  }
  if (!open) m.sheet(-l + 0.227, -w + 0.082, z, 2 * l - 0.485, 2 * (w - 0.082), paint)
}

function cabin(
  m: Mesh,
  base: Deck,
  top: Deck,
  paint: number,
  roof: number,
  posts: number[] = [],
  clear = false,
  occupied = false,
) {
  const [a, b, w, z] = top
  const material = m.material
  m.material = 5 // the same sky reflections as the flight deck
  if (occupied) {
    // Only the top of the seats and the driver's profile break the
    // reflected sky. Bake them once, ahead of the transparent windows.
    const floor = base[3],
      h = z - floor
    const coach = b - a > 5
    const driverX = Math.min(b - 0.28, base[1] - 0.79)
    const eye = z - (coach ? 0.438 : Math.min(0.285, h * 0.38))
    const y = coach ? -0.534 : -w * 0.5
    m.material = 0
    m.sheet(
      base[0] + 0.07,
      -base[2] + 0.043,
      floor + 0.013,
      base[1] - base[0] - 0.14,
      base[2] * 2 - 0.086,
      0x293435,
    )
    const rows = coach ? 6 : posts.length ? 2 : 1
    for (let i = 0; i < rows; i++) {
      const x = driverX - 0.203 - i * (coach ? 1.203 : 0.753)
      for (const side of [-1, 1])
        m.box(x, w * side * 0.5 - 0.232, floor, 0.133, 0.464, Math.max(0.153, eye - floor - 0.063), 0x354752)
    }
    const occupant = (x: number, y: number, head: number, jacket: number, hair: number) => {
      m.box(x - 0.114, y - 0.193, floor, 0.279, 0.386, Math.max(0.113, head - floor - 0.086), jacket)
      m.cone(x, y, head - 0.13, 0.112, 0.128, 0.216, 0xd19668, 7)
      m.cone(x - 0.017, y, head + 0.012, 0.143, 0.104, 0.108, hair, 7)
    }
    m.material = 26
    occupant(driverX, y, eye, 0x356872, 0x403631)
    if (coach) {
      occupant(driverX - 1.203, 0.62, eye - 0.027, 0xe69237, 0x50332a)
      occupant(driverX - 3.609, -0.62, eye + 0.045, 0x29928c, 0x463327)
      occupant(driverX - 4.812, 0.62, eye - 0.082, 0xcb5237, 0xc58948)
    }
    m.material = 0
    m.box(driverX + 0.25, -w + 0.084, floor, 0.175, 2 * w - 0.168, 0.103, 0x273539)
  }
  if (clear || occupied) {
    // Leave the floor and ceiling to the footwell and roof. Only
    // the four raked panes transmit the interior.
    const ring = ([rear, nose, r, h, d]: Deck): Point[] => [
      [rear + d, -r, h],
      [nose - d, -r, h],
      [nose, -r + d, h],
      [nose, r - d, h],
      [nose - d, r, h],
      [rear + d, r, h],
      [rear, r - d, h],
      [rear, -r + d, h],
    ]
    const lo = ring(base),
      hi = ring(top)
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8
      m.material = i % 2 ? material : 6
      m.quad(lo[i], lo[j], hi[j], hi[i], i % 2 ? paint : 0x426374)
    }
  } else panels(m, [base, top], [glass], paint)
  m.material = material
  panels(
    m,
    [
      [a - 0.04, b + 0.04, w + 0.04, z, 0.105],
      [a - 0.035, b + 0.025, w + 0.028, z + 0.046, 0.11],
      [a + 0.08, b - 0.075, w - 0.082, z + 0.109, 0.14],
    ],
    [roof],
  )
  for (const s of [-1, 1]) {
    for (const x of posts) {
      const y = s * (base[2] + 0.012),
        v = s * (w + 0.012)
      m.quad([x, y, base[3]], [x + 0.083, y, base[3]], [x + 0.065, v, z], [x - 0.018, v, z], paint)
    }
    m.box(base[1] - 0.28, s * (base[2] + 0.038) - 0.072, base[3] + 0.036, 0.111, 0.144, 0.109, steel)
  }
}

function chassis(
  m: Mesh,
  l: number,
  w: number,
  z: number,
  paint: number,
  axles: number[],
  r: number,
  gear?: Gear,
  open = false,
) {
  if (gear?.distant) {
    // Keep the bonnet and light clusters at air scale. The road wheels
    // are still animated from the full chassis, even on the simple shell.
    panels(
      m,
      [
        [-l, l, w, 0.356, 0.13],
        [-l, l, w, z - 0.09, 0.13],
        [-l + 0.085, l - 0.116, w - 0.082, z, 0.142],
      ],
      [paint],
    )
    m.box(l - 0.012, -w * 0.79, z * 0.63, 0.034, w * 1.58, 0.15, ivory)
    m.box(l + 0.022, -w * 0.51, z * 0.63, 0.018, w * 1.02, 0.15, steel)
    for (const side of [-1, 1]) m.box(-l - 0.018, side * w * 0.72 - 0.105, 0.612, 0.042, 0.21, 0.16, 0xda391c)
    return
  }
  bodywork(m, l, w, z, paint, axles, r, open)
  const pickup = r === 0.397
  const coach = l > 4
  m.box(-l + 0.22, -w + 0.258, 0.247, l * 2 - 0.44, w * 2 - 0.516, 0.25, rubber)
  const lamp = z * (coach ? 0.532 : 0.711)
  const span = pickup ? 0.704 : 0.723 * w
  const grill = pickup ? 0.756 : w * 0.55
  const height = pickup ? 0.292 : coach ? 0.165 : 0.122
  m.box(l - 0.035, -grill, lamp - height / 2, 0.063, grill * 2, height, 0x293338)
  if (!pickup) m.box(l + 0.025, -0.069, lamp - 0.037, 0.018, 0.138, 0.074, chrome)
  if (pickup) {
    m.box(l + 0.028, -0.456, lamp - 0.018, 0.028, 0.912, 0.043, chrome)
    m.box(l + 0.047, -0.102, lamp - 0.052, 0.019, 0.204, 0.108, 0xcb5a2d)
  }
  for (const s of [-1, 1]) {
    if (pickup) {
      const y = s * 0.601
      m.tube([l + 0.02, y, lamp], [l + 0.065, y, lamp], 0.135, chrome, gear ? 10 : 7)
      m.tube([l + 0.066, y, lamp], [l + 0.076, y, lamp], 0.105, 0xfff4c9, gear ? 10 : 7)
      m.box(l - 0.01, y - 0.082, 0.539, 0.04, 0.164, 0.055, 0xfca427)
    } else {
      const size = coach ? 0.16 : 0.125
      m.box(l - 0.036, s * span - size, lamp - 0.074, 0.076, size * 2, 0.148, 0xffedbd)
      m.box(l + 0.033, s * span - size, lamp + 0.016, 0.014, size * 2, 0.052, ivory)
      m.box(-l - 0.021, s * span - 0.134, 0.617, 0.057, 0.268, 0.127, 0xc3351e)
      m.box(-l - 0.024, s * span - 0.134, 0.744, 0.061, 0.268, 0.048, 0xed8d24)
    }
    const width = w - 0.061
    if (!gear) m.box(s * l - 0.066, -width, 0.359, 0.132, 2 * width, 0.128, chrome)
    else
      panels(
        m,
        [
          [s * l - 0.067, s * l + 0.067, width - 0.048, 0.338, 0.04],
          [s * l - 0.092, s * l + 0.092, width, 0.388, 0.069],
          [s * l - 0.092, s * l + 0.092, width, 0.493, 0.069],
        ],
        [steel, chrome],
      )
    m.box(s * l - 0.077, -0.224, 0.399, 0.154, 0.448, 0.114, steel)
  }
  if (!pickup) m.box(-l - 0.029, -0.223, 0.537, 0.051, 0.446, 0.124, ivory)
  if (gear) {
    gear.tail = -l - 0.026
    gear.lamps = span
  }
  wheels(m, axles, w, r, gear)
}

function cross(m: Mesh, x: number, z: number, size: number) {
  m.sheet(x - 0.5 * size, -0.129 * size, z, size, 0.258 * size, teal)
  for (const y of [-0.5, 0.129]) m.sheet(x - 0.129 * size, y * size, z, 0.258 * size, 0.371 * size, teal)
}

const fleetPaint = [0x527893, 0x417b73, 0x798352, 0x8d9999, 0x476177]
export const wagonPaint = 0x953c4b
type Utility = number | 'player' | {color:number;tray?:Tray}
export function utilityPaint(x: Utility) {
  if(typeof x==="object") return x.color
  if (x === 'player') return 0xd44b21
  return fleetPaint[Math.floor(Math.abs(x)) % fleetPaint.length]
}

// Span at least one sample across the body. At ordinary scales this
// plane would sit inside the bodywork so there is nothing extra to draw.
export function distantPaint(m: Mesh, paint: number) {
  if (m.pixelsPerMetre >= 0.7) return
  const w = 0.58 / m.pixelsPerMetre,
    l = Math.max(1.68, 0.92 / m.pixelsPerMetre)
  const material = m.material
  m.material = 0
  m.sheet(-l, -w, 0.78, 2 * l, 2 * w, paint)
  m.material = material
}

export function utility(m: Mesh, x: Utility, gear?: Gear, open = false) {
  m.material = 27
  const paint = utilityPaint(x)
  const tray=typeof x==="object"? x.tray : typeof x==="number"? (x%2?"canvas":"tools") : undefined
  chassis(m, 2.148, 0.897, 1.085, paint, [-1.386, 1.407], 0.397, gear, open)
  cabin(m, [-0.512, 1.19, 0.815, 1.08, 0.104], [-0.426, 0.849, 0.759, 1.735, 0.102], paint, x === 'player' ? ivory : paint, [], open)
  if (open) {
    // Close the two ends of the body, leaving a real seat well.
    for (const side of [-1, 1]) {
      const end = side > 0 ? 2.032 : 2.063
      const inner = side > 0 ? 0.986 : 0.49
      const a = side * inner,
        b = side * (end - 0.142),
        c = side * end
      m.quad([a, -0.815, 1.085], [b, -0.815, 1.085], [b, 0.815, 1.085], [a, 0.815, 1.085], paint)
      m.quad([b, -0.815, 1.085], [c, -0.673, 1.085], [c, 0.673, 1.085], [b, 0.815, 1.085], paint)
    }
  }
  for (const s of [-1, 1]) {
    m.box(-0.824, 0.91 * s - 0.068, 0.288, 1.704, 0.136, 0.084, steel)
    if (!open) m.box(-0.428, 0.896 * s - 0.014, 0.874, 0.201, 0.028, 0.047, chrome)
    if (x === 'player' || tray === 'flight' || tray === 'medical')
      m.box(-2.014, 0.896 * s - 0.009, 0.916, 4.025, 0.018, 0.062, tray === 'flight' ? 0xd54a1a : ivory)
  }
  if (tray === 'medical') {
    panels(
      m,
      [
        [-2.146, -0.492, 0.914, 1, 0.11],
        [-2.146, -0.492, 0.914, 1.735, 0.11],
        [-2.037, -0.567, 0.82, 1.847, 0.12],
      ],
      [ivory],
    )
    for (const s of [-1, 1]) m.box(-2.045, s * 0.919 - 0.015, 1.331, 1.45, 0.03, 0.161, teal)
    cross(m, -1.31, 1.859, 1.158)
  } else {
    m.sheet(-2.062, -0.741, 1.094, 1.57, 1.482, 0x624b3c)
    for (const y of [-0.48, -0.24, 0, 0.24, 0.48]) m.sheet(-2.035, y - 0.039, 1.099, 1.448, 0.078, 0x816854)
    // End the painted tray sides where the chrome caps begin.
    const railZ = 1.336
    for (const side of [-1, 1]) {
      const railY = side * 0.777 - 0.052
      m.box(-2.114, railY, 1.06, 1.624, 0.104, railZ - 1.06, paint)
      m.box(-2.118, railY, railZ, 1.632, 0.104, 0.052, chrome)
      m.box(-1.678, side * 0.621 - 0.11, 1.095, 0.646, 0.22, 0.133, 0x754537)
      // Stack the lenses so only amber covers the top and upper sides.
      const lensY = side * 0.704 - 0.084, seam = 0.84
      m.box(-2.17, lensY, 0.526, 0.064, 0.168, seam - 0.526, 0x9a2214)
      m.box(-2.174, lensY, seam, 0.068, 0.168, 0.943 - seam, 0xfc922e)
      m.box(-2.175, side * 0.704 - 0.075, 0.53, 0.041, 0.15, 0.083, 0xe6c89d)
    }
    m.box(-2.12, -0.17, 1.222, 0.013, 0.34, 0.071, chrome)
    m.box(-2.165, -0.207, 0.582, 0.042, 0.414, 0.137, ivory)
    m.box(-2.153, -0.59, 0.886, 0.042, 1.18, 0.067, ivory)
    // Leave 1 mm clearance at the hinge and against each tray rail.
    m.box(-2.114, -0.724, 1.07, 0.081, 1.448, 0.301, paint)
    m.box(-0.564, -0.76, 1.085, 0.064, 1.52, 0.33, paint)
    if (tray === 'flight') {
      panels(
        m,
        [
          [-1.265, -0.599, 0.658, 1.095, 0.038],
          [-1.265, -0.599, 0.658, 1.493, 0.038],
          [-1.229, -0.631, 0.621, 1.54, 0.051],
        ],
        [0xb33b19, 0xfb742a],
      )
      for (const a of [-1.878, -1.584]) {
        m.box(a, -0.61, 1.09, 0.247, 0.446, 0.477, 0xffaa24)
        m.box(a + 0.063, -0.52, 1.56, 0.112, 0.269, 0.071, steel)
      }
    } else if (x !== 'player') {
      // Farm utilities carry a cab guard and either a strapped canvas
      // load or a cross-bed toolbox. Leave the player's timber tray open.
      for (const s of [-1, 1]) m.box(-0.672, s * 0.702 - 0.036, 1.1, 0.072, 0.072, 0.67, steel)
      m.box(-0.672, -0.74, 1.71, 0.072, 1.48, 0.065, steel)
      if (tray === 'canvas') {
        m.box(-1.926, -0.652, 1.1, 1.21, 1.304, 0.38, 0x747552)
        for (const a of [-1.72, -0.98]) m.box(a, -0.664, 1.1, 0.061, 1.328, 0.393, 0x483e32)
      } else {
        m.box(-1.237, -0.7, 1.1, 0.53, 1.4, 0.407, steel)
        m.box(-1.256, -0.717, 1.507, 0.563, 1.434, 0.056, chrome)
        m.box(-1.251, -0.106, 1.403, 0.02, 0.212, 0.091, chrome)
      }
    }
  }
}

export function vehicle(m: Mesh, length: number, paint: number, gear?: Gear) {
  const l = length / 2
  m.material = 27
  const wagon = paint === wagonPaint || paint === 0xf0d49d || paint === 0x557f75
  if (length <= 5) {
    chassis(m, l, 0.888, 0.949, paint, [-1.286, 1.228], 0.344, gear)
    cabin(
      m,
      [wagon ? -1.831 : -1.59, 1.102, 0.807, 0.945, 0.103],
      [wagon ? -1.657 : -1.024, 0.497, 0.697, wagon ? 1.52 : 1.453, 0.112],
      paint,
      wagon ? ivory : paint,
      wagon ? [-1.13, -0.346] : [-0.369],
      false,
      gear?.occupied,
    )
    for (const s of [-1, 1]) {
      if (wagon) m.box(-1.811, 0.888 * s - 0.013, 0.789, 3.612, 0.026, 0.049, chrome)
      if (wagon && gear) m.box(-1.534, s * 0.523 - 0.021, 1.628, 1.924, 0.042, 0.066, steel)
      if (!gear?.distant) m.box(-0.277, 0.89 * s - 0.017, 0.841, 0.18, 0.034, 0.036, steel)
    }
  } else if (length > 8) {
    chassis(m, l, 1.152, 1.424, paint, [1.63 - l, l - 1.685], 0.46, gear)
    const posts = []
    for (let i = -l + 1.272; i < l - 1.55; i += 1.207) posts.push(i)
    cabin(
      m,
      [-l + 0.084, l - 0.093, 1.095, 1.414, 0.14],
      [-l + 0.193, l - 0.316, 1.036, 2.841, 0.173],
      paint,
      ivory,
      posts,
      false,
      gear?.occupied,
    )
    for (const s of [-1, 1]) {
      m.box(-l + 0.148, s * 1.154 - 0.012, 1.091, length - 0.296, 0.024, 0.154, ivory)
      m.box(-l + 0.148, s * 1.154 - 0.012, 0.965, length - 0.296, 0.024, 0.066, 0x983b1e)
    }
    m.quad(
      [l - 0.081, -0.051, 1.424],
      [l - 0.081, 0.051, 1.424],
      [l - 0.301, 0.051, 2.841],
      [l - 0.301, -0.051, 2.841],
      steel,
    )
    for (const x of [-2.16, 1.24]) {
      panels(
        m,
        [
          [x - 0.718, x + 0.718, 0.671, 2.941, 0.087],
          [x - 0.61, x + 0.61, 0.591, 3.156, 0.087],
        ],
        [0xbab9a5],
      )
      for (let j = 0; j < 5; j++) m.sheet(x - 0.433 + j * 0.18, -0.443, 3.17, 0.091, 0.886, steel)
    }
    m.box(l - 1.299, 1.082, 0.441, 1.023, 0.099, 2.33, steel)
    for (const x of [l - 1.23, l - 0.765]) m.box(x, 1.168, 0.713, 0.383, 0.029, 1.934, glass)
  } else {
    const medical = paint === teal
    chassis(m, l, 1.005, 1.206, paint, [-l + 1.103, l - 0.846], 0.412, gear)
    cabin(
      m,
      [l - 2.438, l - 0.238, 0.941, 1.2, 0.116],
      [l - 2.363, l - 0.806, 0.872, 2.268, 0.128],
      paint,
      ivory,
      [],
      false,
      gear?.occupied,
    )
    panels(
      m,
      [
        [-l, l - 2.383, 1.032, 0.912, 0.11],
        [-l, l - 2.383, 1.032, 2.296, 0.11],
        [-l + 0.111, l - 2.481, 0.921, 2.443, 0.106],
      ],
      [medical ? 0xfff5dc : paint, ivory],
    )
    for (const s of [-1, 1]) {
      m.box(-l + 0.117, 1.03 * s - 0.017, 1.128, length - 2.629, 0.034, 0.244, medical ? teal : ivory)
      m.box(-l - 0.021, 0.461 * s - 0.269, 1.635, 0.039, 0.538, 0.468, glass)
      if (!medical) m.box(-l + 0.202, 1.038 * s - 0.017, 1.542, length - 2.814, 0.034, 0.567, chrome)
    }
    m.box(-l - 0.017, -0.022, 1.008, 0.032, 0.044, 1.305, steel)
    m.box(l - 1.574, -0.727, 2.374, 0.412, 1.454, 0.114, steel)
    for (const s of [-1, 1])
      m.box(l - 1.51, 0.412 * s - 0.253, 2.488, 0.29, 0.506, 0.118, s > 0 ? 0xc12e1b : 0x277fc4)
    if (medical) cross(m, -1.188, 2.457, 1.52)
    else {
      for (const s of [-1, 1]) m.box(-l + 0.188, s * 0.414 - 0.043, 2.453, 4.566, 0.086, 0.161, steel)
      for (let j = 0; j < 13; j++) m.box(-l + 0.301 + j * 0.352, -0.397, 2.492, 0.085, 0.794, 0.087, chrome)
    }
  }
  return length > 8 ? 'bus' : length > 5 ? 'rescue' : wagon ? 'wagon' : 'car'
}

export function timber(m: Mesh, gear?: Gear, freight = false) {
  m.material = 27
  const paint = freight ? 0x206454 : 0xc74421
  m.box(-3.418, -0.789, 0.554, 6.741, 1.578, 0.405, steel)
  if (gear) {
    gear.tail = -3.465
    gear.lamps = 0.686
  }
  for (const s of [-1, 1]) m.box(-3.465, s * 0.686 - 0.096, 0.566, 0.069, 0.192, 0.194, 0xbd2718)
  wheels(m, [-2.689, -1.597, 2.482], 0.989, 0.503, gear)
  panels(
    m,
    [
      [1.282, 3.449, 1.016, 0.913, 0.116],
      [1.282, 3.449, 1.016, 1.582, 0.116],
      [1.298, 3.38, 0.951, 1.68, 0.124],
    ],
    [paint],
  )
  cabin(
    m,
    [1.323, 3.381, 0.955, 1.658, 0.103],
    [1.43, 3.112, 0.912, 2.519, 0.129],
    paint,
    ivory,
    [],
    false,
    gear?.occupied,
  )
  m.box(2.293, -0.84, 0.326, 0.279, 1.68, 0.299, rubber)
  m.box(3.125, -0.949, 0.716, 0.323, 1.898, 0.211, paint)
  m.box(3.428, -0.638, 0.909, 0.058, 1.276, 0.542, rubber)
  m.box(3.297, -1.031, 0.601, 0.191, 2.062, 0.222, chrome)
  for (const z of [1.045, 1.209, 1.373]) m.box(3.484, -0.546, z, 0.017, 1.092, 0.041, steel)
  m.box(3.497, -0.135, 1.164, 0.017, 0.27, 0.141, chrome)
  m.box(-3.402, -0.953, 0.32, 0.16, 1.906, 0.148, steel)
  for (const s of [-1, 1]) {
    m.box(3.414, s * 0.791 - 0.122, 1.071, 0.077, 0.244, 0.197, ivory)
    m.box(1.487, s * 0.961 - 0.082, 0.598, 0.405, 0.164, 0.33, paint)
    m.box(3.075, s * 0.961 - 0.082, 0.617, 0.304, 0.164, 0.332, paint)
    for (let j = 0; j < 6; j++) {
      const point = (k: number, rad: number): Point => [
        2.482 + rad * Math.cos((k * Math.PI) / 6),
        s * 1.06,
        0.52 + rad * Math.sin((k * Math.PI) / 6),
      ]
      m.quad(point(j, 0.56), point(j + 1, 0.56), point(j + 1, 0.64), point(j, 0.64), paint)
    }
    m.box(1.392, s * 0.96 - 0.082, 0.426, 0.489, 0.164, 0.102, steel)
    m.box(1.41, s * 1.019 - 0.012, 1.314, 1.901, 0.024, 0.124, ivory)
    if (!freight) for (const x of [-2.842, 0.427]) m.box(x, s * 0.968 - 0.057, 0.864, 0.127, 0.114, 1.35, steel)
  }
  if (freight) {
    m.box(-3.44, -1.05, 0.94, 4.58, 2.1, 2.24, 0xe9e4cf)
    for (const s of [-1, 1]) {
      m.box(-3.44, s * 1.052 - 0.012, 1.33, 4.58, 0.024, 0.33, paint)
      m.box(-3.44, s * 1.052 - 0.012, 1.71, 4.58, 0.024, 0.12, 0xf9a528)
      m.box(-3.46, s * 0.5 - 0.47, 1.08, 0.03, 0.94, 1.96, 0xbcc5bb)
      m.box(-3.49, s * 0.22 - 0.03, 1.14, 0.04, 0.06, 1.84, steel)
    }
    return
  }
  m.box(1.149, -1.019, 0.954, 0.138, 2.038, 1.281, steel)
  for (let i = 0; i < 5; i++) {
    const y = i < 3 ? (i - 1) * 0.624 : (i - 3.5) * 0.624,
      z = i < 3 ? 1.276 : 1.811
    const start = -3.498 + 0.12 * (i % 3)
    m.tube([start, y, z], [1.175, y, z], 0.316, i % 2 ? 0x895132 : 0x693a24, 8)
    m.tube([start - 0.023, y, z], [start, y, z], 0.267, 0xe3b77b, 8)
    if (i >= 3) for (const x of [-2.83, 0.43]) m.tube([x, y, z], [x + 0.115, y, z], 0.333, 0xe39724, 8)
  }
}

const contact = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [1, 1],
  [-1, 1],
  [-1, -1],
]

// The sprung shell and its lights lean together. Wheels remain on the
// road plane, steering about their own contact patches.
export function drawGear(
  m: Mesh,
  gear: Gear,
  car: Pick<
    Vehicle,
    | 'x'
    | 'y'
    | 'z'
    | 'c'
    | 's'
    | 'slope'
    | 'steer'
    | 'braking'
    | 'distance'
    | 'frontLeft'
    | 'frontRight'
    | 'turn'
    | 'lift'
  > & { grade?: number; gear?: number; signal?: number },
  zoom = Infinity,
  time = 0,
) {
  const body = m.transform
  if (car.signal && Math.sin(time * 8 + gear.tail) > 0) {
    const y = car.signal * gear.lamps
    m.box(gear.tail - 0.052, y - 0.12, 0.746, 0.052, 0.24, 0.092, 0xffcc39)
    m.box(-gear.tail + 0.024, y - 0.105, 0.68, 0.038, 0.21, 0.114, 0xffb628)
  }
  if (car.gear === -1) {
    for (const side of [-1, 1])
      m.box(gear.tail - 0.027, side * gear.lamps - 0.092, 0.55, 0.05, 0.184, 0.103, 0xffffdd)
  }
  if (car.braking) {
    for (const side of [-1, 1]) {
      const y = side * gear.lamps
      m.box(gear.tail - 0.029, y - 0.108, 0.621, 0.055, 0.216, 0.121, 0xff3010)
      m.box(gear.tail - 0.037, y - 0.082, 0.666, 0.057, 0.164, 0.052, 0xff6341)
    }
  }
  const { c, s, slope, distance } = car
  const road = roadFrame(car, false)
  const tangent = Math.tan(car.steer)
  for (const wheel of gear.wheels) {
    const { x, y, r } = wheel
    // Small contact patches tie the tyre to the deck even under a
    // pitched body. They share the existing soft particle material.
    if (zoom * r >= 8) {
      for (const [u, v] of contact) {
        const a = x + u * 0.45,
          b = y + v * 0.25
        m.write(
          car.x + c * a - s * b,
          car.y + s * a + c * b,
          car.z + car.lift + a * slope + b * (car.grade ?? 0) + 0.012,
          0x241d1a,
          13.54 + (u + 1) * 8 + (v + 1) * 16,
        )
      }
    }
    const travel = x > 0 ? (y < 0 ? car.frontLeft : car.frontRight) : distance - y * car.turn
    const u = Math.cos(travel / r),
      v = Math.sin(travel / r)
    // Both front wheels point around the same instantaneous turn centre.
    const steer = x > 0 ? Math.atan2(tangent, 1 - (y * tangent) / gear.wheelbase) : 0
    const a = Math.cos(steer),
      b = Math.sin(steer)
    m.transform = ([l, t, h]) => {
      const forward = l * u + h * v
      const dx = x + a * forward - b * t
      const dy = y + b * forward + a * t
      return road.place([dx, dy, r + h * u - l * v])
    }
    m.stamp(zoom * r < 8 ? wheel.distant : wheel.mesh)
  }
  m.transform = body
}
