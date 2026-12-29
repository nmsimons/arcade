import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import type { ResidentId } from './residents.ts'
import { tint, type Appearance } from './cast.ts'
import { form, shell } from './forms.ts'

const cream = 0xfff4cf,
  dark = 0x253641,
  brass = 0xf8b33b,
  teal = 0x277584,
  gauze = 0xfff9e6

function triangle(m: Mesh, a: Point, b: Point, c: Point, color: number) {
  m.vertex(a, color)
  m.vertex(b, color)
  m.vertex(c, color)
}

function helmet(m: Mesh, fit: Appearance, id: ResidentId | undefined, far: boolean) {
  const { hair, style } = fit
  const kit = style === 'dispatch',
    ken = id === 'ken'
  const fire = style === 'fire',
    climbing = style === 'climber'
  const lid = fire
    ? 0xbe3b27
    : climbing
      ? 0x318aaf
      : id === 'leon'
        ? 0xe7672e
        : id === 'ray' || id === 'bo'
          ? brass
          : cream
  const accent = kit
    ? 0xdf542c
    : fire || climbing || style === 'logger'
      ? cream
      : id === 'bo'
        ? dark
        : id === 'ruth'
          ? 0x963e2f
          : teal
  form(
    m,
    [
      [0.041, 0, 0.221, climbing ? 0.16 : 0.204, 0.171],
      [0.041, 0, 0.237, climbing ? 0.163 : 0.202, 0.171],
      [0.008, 0, 0.251, 0.176, 0.158],
      [0.005, 0, 0.279, 0.173, 0.156],
      [0.002, 0, 0.338, 0.131, 0.122],
      [0, 0, 0.369, 0.074, 0.074],
    ],
    [dark, lid, accent, lid, lid],
    far ? 6 : 10,
  )
  if (far) return
  if (fire) {
    m.cone(-0.022, 0, 0.221, 0.246, 0.209, 0.02, lid, 10, 0.95)
    m.box(0.159, -0.044, 0.249, 0.025, 0.088, 0.066, brass)
    m.box(0.179, -0.027, 0.259, 0.008, 0.054, 0.048, dark)
    m.tube([0.137, 0, 0.314], [-0.08, 0, 0.367], 0.024, lid, 6)
    return
  }
  if (climbing) {
    for (const s of [-1, 1]) m.tube([0.006, s * 0.153, 0.238], [0.066, s * 0.095, 0.084], 0.012, dark, 5)
    return
  }
  if (id === 'miho' || id === 'paz') return
  for (const s of [-1, 1]) {
    m.tube([-0.008, s * 0.121, 0.164], [-0.008, s * 0.17, 0.164], kit ? 0.065 : 0.056, dark, 8)
    m.tube([-0.008, s * 0.169, 0.164], [-0.008, s * 0.18, 0.164], kit ? 0.046 : 0.047, kit ? accent : 0x647781, 8)
    if (ken)
      m.quad(
        [0.076, s * 0.131, 0.183],
        [0.094, s * 0.11, 0.124],
        [0.058, s * 0.13, 0.106],
        [0.029, s * 0.144, 0.19],
        0x958379,
      )
    if (kit) triangle(m, [0.116, s * 0.116, 0.224], [0.092, s * 0.113, 0.151], [0.053, s * 0.137, 0.224], hair)
  }
  if (kit) {
    m.tube([0.003, 0.153, 0.144], [0.144, 0.154, 0.08], 0.009, dark, 5)
    m.tube([0.144, 0.154, 0.08], [0.179, 0.087, 0.085], 0.008, dark, 5)
    m.box(0.161, 0.068, 0.067, 0.032, 0.046, 0.031, 0x283638)
    m.quad([0.18, -0.019, 0.278], [0.18, 0.019, 0.278], [0.137, 0.019, 0.339], [0.137, -0.019, 0.339], accent)
    m.quad([0.137, -0.019, 0.339], [0.137, 0.019, 0.339], [0.079, 0.019, 0.371], [0.079, -0.019, 0.371], accent)
  }
}

// A ball cap with a pale front panel. The bill curves down at both sides,
// so the way someone faces still reads from behind and above.
function ballCap(m: Mesh, far: boolean) {
  const orange = 0xf76012, ivory = 0xfff0cc, under = 0xb8430f
  const front = far ? 2 : 6, back = far ? 4 : 8, n = front + back
  // Use a few extra panels between the temples for the curve of the bill.
  const ring = (x: number, z: number, depth: number, width: number) =>
    Array.from({ length: n }, (_, i): Point => {
      const t = (i < front ? 2 * i / front - 1 : 1 + 4 * (i - front) / back) * Math.PI / 3
      return [x + depth * Math.cos(t), width * Math.sin(t), z]
    })
  const seam = ring(0.012, 0.228, 0.166, 0.16)
  const curve = (y: number) => (y / seam[0][1]) ** 2
  for (const p of seam.slice(0, front + 1)) p[2] = 0.244 - 0.025 * curve(p[1])
  const crown = [
    seam, ring(0.012, 0.258, 0.169, 0.163), ring(0.006, 0.301, 0.157, 0.151),
    ring(-0.004, 0.343, 0.112, 0.109), ring(-0.008, 0.358, 0.05, 0.05),
  ]
  // The bound edge runs from the back of the cap all the way around
  // the bill, including the two short sides at the temples.
  const below = ([x, y, z]: Point): Point => [x, y, z - 0.014]
  const bind = (a: Point, b: Point) => m.quad(below(a), below(b), b, a, orange)
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n
    for (let j = 1; j < crown.length; j++) {
      const a = crown[j - 1], b = crown[j]
      m.quad(a[i], a[k], b[k], b[i], !far && i < front && j <= 3 ? ivory : orange)
    }
    if (i >= front) bind(seam[i], seam[k])
    triangle(m, [0, 0, 0.214], below(seam[k]), below(seam[i]), under)
  }
  const top = crown[crown.length - 1]
  for (let i = 2; i < n; i++) triangle(m, top[0], top[i - 1], top[i], orange)

  // Keep the tip clear of a passenger when the pilot lifts his chin.
  const tip = (y: number): Point => {
    const u = curve(y)
    return [0.288 - u * (0.065 + 0.049 * u), y, 0.235 - 0.026 * u]
  }
  bind(seam[0], tip(seam[0][1]))
  for (let i = 1; i <= front; i++) {
    const a = seam[i - 1], b = seam[i]
    const c = tip(a[1]), d = tip(b[1])
    m.quad(a, c, d, b, orange)
    m.quad(below(a), below(b), below(d), below(c), under)
    bind(c, d)
  }
  bind(tip(seam[front][1]), seam[front])
  if (!far) m.tube([-0.008, 0, 0.354], [-0.008, 0, 0.368], 0.018, ivory, 6)
}

// Worn over the cap in the helicopter.
export function headset(m: Mesh) {
  const dark = 0x253641, ivory = 0xfff0cc
  const band = Array.from({ length: 9 }, (_, i): Point => {
    const t = (i * Math.PI) / 8
    return [-0.012, 0.176 * Math.cos(t), 0.19 + 0.19 * Math.sin(t)]
  })
  for (let i = 1; i < band.length; i++) m.tube(band[i - 1], band[i], 0.013, dark, 5)
  for (const s of [-1, 1]) {
    m.tube([0.002, s * 0.128, 0.16], [0.002, s * 0.176, 0.16], 0.064, dark, 8)
    m.tube([0.002, s * 0.175, 0.16], [0.002, s * 0.187, 0.16], 0.046, ivory, 8)
  }
  m.tube([0.01, 0.17, 0.142], [0.153, 0.105, 0.094], 0.009, dark, 5)
  m.box(0.146, 0.07, 0.081, 0.032, 0.042, 0.028, dark)
}

function otherHat(m: Mesh, style: Appearance['style'], id: ResidentId | undefined, far: boolean) {
  const n = far ? 6 : 10
  if (style === 'range' || style === 'ranger' || id === 'lou') {
    const hat = style === 'ranger' ? 0x738055 : id === 'art' ? 0xb07843 : id === 'lou' ? 0xd3b378 : 0xefd49b
    const braid = id === 'willa' ? teal : id === 'joy' ? 0xb33624 : 0x603c2d
    const brim = id === 'lou' ? 0.196 : 0.237
    form(
      m,
      [
        [0.018, 0, 0.22, brim, brim],
        [0.018, 0, 0.241, brim * 0.96, brim * 0.96],
        [0.006, 0, 0.244, 0.167, 0.156],
        [0.005, 0, 0.278, 0.165, 0.151],
        [-0.007, 0, 0.345, 0.128, 0.115],
        [-0.009, 0, 0.359, 0.08, 0.092],
      ],
      [tint(hat, 0.84), hat, braid, hat, hat],
      n,
    )
  } else if (style === 'medic' || id === 'sylvie') {
    const cap = style === 'medic' ? cream : 0xd75940
    form(
      m,
      [
        [0.018, 0, 0.222, 0.155, 0.151],
        [0.018, 0, 0.25, 0.158, 0.154],
        [0.008, 0, 0.299, 0.153, 0.148],
        [0, 0, 0.35, 0.099, 0.085],
      ],
      [style === 'medic' ? teal : cream, cap, cap],
      n,
    )
    if (!far) {
      m.box(0.117, -0.103, 0.223, 0.126, 0.206, 0.012, cap)
      if (style === 'medic') {
        m.box(0.169, -0.029, 0.271, 0.012, 0.058, 0.019, teal)
        m.box(0.17, -0.01, 0.252, 0.011, 0.02, 0.057, teal)
      }
    }
  } else if (id === 'robin') {
    form(
      m,
      [
        [0, 0, 0.221, 0.17, 0.168],
        [0, 0, 0.265, 0.178, 0.169],
        [0, 0, 0.278, 0.164, 0.156],
        [-0.012, 0, 0.335, 0.143, 0.145],
        [-0.049, 0, 0.386, 0.069, 0.074],
      ],
      [0x255565, brass, 0x3a8790, 0x347783],
      n,
    )
  }
}

// The kerchief goes on with June's apron at the bakery.
export function kerchief(m: Mesh) {
  form(
    m,
    [
      [0.01, 0, 0.226, 0.17, 0.164],
      [0.01, 0, 0.278, 0.169, 0.163],
      [-0.001, 0, 0.337, 0.141, 0.13],
      [-0.038, 0, 0.376, 0.092, 0.081],
    ],
    [0xc63620, cream, cream],
    10,
  )
  for (const s of [-1, 1]) m.tube([-0.15, 0, 0.25], [-0.206, s * 0.062, 0.147], 0.032, 0xd04423, 5)
}

export function hairAndHat(
  m: Mesh,
  fit: Appearance,
  id: ResidentId | undefined,
  width: number,
  far: boolean,
  bandaged: boolean,
) {
  const { hair, style, hairStyle } = fit
  const kit = id === 'kit',
    nina = id === 'nina',
    hugh = id === 'hugh',
    lucia = id === 'lucia'
  const helmeted =
    style === 'safety' || style === 'logger' || style === 'dispatch' || style === 'fire' || style === 'climber'
  const cap =
    helmeted || style === 'ranger' || style === 'range' || style === 'baker' || style === 'medic' || style === 'trail' || style === 'pilot'
  const crop = hairStyle === 'crop' || hairStyle === 'quiff'
  const glint = tint(hair, 1.32)
  const roll = (x: number, y: number, z: number, w: number, d: number, h: number, c: number) => {
    form(
      m,
      [
        [x, y, z - h, w * 0.48, d * 0.45],
        [x + 0.012, y, z - 0.19 * h, w, d],
        [x, y, z + 0.49 * h, w * 0.89, d * 0.93],
        [x - 0.008, y, z + h, w * 0.45, d * 0.5],
      ],
      [c, c, tint(c, 1.11)],
      far ? 5 : 8,
    )
  }
  if (hairStyle === 'pony') {
    m.tube([-0.132, 0, 0.167], [-0.201, 0.017, 0.143], 0.049, kit ? 0x2f3940 : brass, 7)
    form(
      m,
      [
        [-0.24, 0.027, 0.012, 0.027, 0.021],
        [-0.209, 0.019, 0.071, 0.054, 0.062],
        [-0.198, 0.015, 0.157, 0.052, 0.049],
        [-0.18, 0.008, 0.181, 0.027, 0.023],
      ],
      [hair, glint, hair],
      7,
    )
  }

  if (hairStyle === 'braid' || hairStyle === 'plaits') {
    for (const side of hairStyle === 'braid' ? [0] : [-1, 1]) {
      const x = side ? -0.092 : -0.156,
        y = side * 0.126
      if (far) m.tube([x, y, 0.172], [x - 0.035, y, 0.021], 0.049, hair, 5)
      else {
        for (let i = 0; i < 3; i++)
          roll(
            x - i * 0.017,
            y + ((i % 2) - 0.5) * 0.018,
            0.161 - i * 0.062,
            0.053,
            0.051 - i * 0.004,
            0.059,
            i % 2 ? glint : hair,
          )
        m.tube([x - 0.04, y, 0], [x - 0.04, y, 0.03], 0.043, style === 'range' ? 0xb33624 : brass, 6)
      }
    }
  }
  if (bandaged) {
    if (hairStyle === 'bun' || hairStyle === 'puff') roll(-0.113, 0, 0.348, 0.086, 0.098, 0.079, hair)
    if (hairStyle === 'bob') {
      for (const s of [-1, 1]) roll(-0.068, s * 0.101, 0.109, 0.101, 0.066, 0.088, hair)
      roll(-0.107, 0, 0.14, 0.09, 0.143, 0.11, hair)
    }
    if (hugh) roll(0.034, 0.003, 0.3, 0.097, 0.096, 0.059, hair)
    form(
      m,
      [
        [0.023, 0, 0.195, 0.159, 0.15],
        [0.023, 0, 0.225, 0.161, 0.149],
        [0.01, 0, 0.241, 0.169, 0.149],
        [0.002, 0, 0.269, 0.155, 0.142],
        [0.001, 0, 0.304, 0.131, 0.121],
        [0, 0, 0.324, 0.081, 0.074],
      ],
      [gauze, 0xb5cece, gauze, hair, glint],
      10,
    )
    m.box(0.022, -0.156, 0.144, 0.084, 0.052, 0.108, gauze)
    return
  }

  if (far) {
    form(
      m,
      [
        [0, 0, hairStyle === 'bob' ? 0.09 : 0.171, 0.133, width],
        [0.014, 0, 0.241, 0.167, width + 0.017],
        [-0.009, 0, cap ? 0.299 : 0.33, 0.111, 0.113],
      ],
      [hair, glint],
      6,
    )
  } else {
    // Contour the hairline around the temples and tuck it under a hat.
    const high = hairStyle === 'receding'
    const swirl = Array.from({ length: 12 }, (_, i) => {
      const t = (i * Math.PI) / 6,
        f = Math.cos(t),
        side = Math.sin(t)
      const front = i === 0 || i === 1 || i === 11
      const x = high && front ? 0.083 * f : 0.014 + (front ? 0.163 : 0.15) * f
      const height = front
        ? high
          ? 0.292
          : i === 0
            ? hugh
              ? 0.252
              : 0.228
            : lucia && i === 1
              ? 0.197
              : 0.221
        : f > 0.1
          ? hugh || high
            ? 0.211
            : 0.183
          : f > -0.2
            ? 0.145
            : lucia
              ? 0.067
              : nina
                ? 0.136
                : 0.105
      return [x, side * (width + 0.018), height] as Point
    })
    const sweep = (cx: number, cy: number, z: number, rx: number, ry: number, slant: number): Point[] =>
      swirl.map((_, i) => {
        const t = (i * Math.PI) / 6
        return [cx + rx * Math.cos(t), cy + ry * Math.sin(t), z + slant * Math.sin(t)]
      })
    const roots = swirl.map(([x, y, z]): Point => {
      if (!cap || z <= 0.2) return [x, y, z]
      return style === 'pilot' ? [x * 0.68, y * 0.89, 0.245] : [x * 0.91, y * 0.89, z - 0.007]
    })
    const sides = sweep(
      high ? -0.018 : 0.009,
      0,
      high ? 0.281 : 0.269,
      high ? 0.124 : cap ? 0.14 : 0.167,
      cap ? 0.13 : high ? width + 0.002 : width + 0.021,
      cap ? 0 : 0.009,
    )
    // The pilot's hair runs straight up from both temples into the
    // cap band. Keep the fringe tucked behind the forehead.
    if (style === 'pilot') {
      for (const [side, temple, ear] of [[1, 2, 3], [-1, 10, 9]]) {
        sides[temple] = [0.092, side * 0.138, 0.218]
        sides[ear] = [0.012, side * 0.154, 0.225]
      }
    }
    const silver = fit.silver ? 0x948780 : crop ? 0x6a5040 : hair
    shell(
      m,
      [
        roots,
        sides,
        sweep(
          high ? -0.024 : -0.005,
          nina ? 0 : 0.009,
          cap ? 0.28 : 0.309,
          high ? 0.103 : cap ? 0.111 : 0.135,
          cap ? 0.108 : high ? width * 0.836 : width + 0.002,
          cap ? 0 : 0.013,
        ),
        sweep(-0.022, 0.009, cap ? 0.292 : 0.329, 0.091, 0.078, 0),
      ],
      (b, j) => (b === 0 && (j === 2 || j === 9) ? silver : j === 0 || j === 8 ? glint : hair),
    )
  }
  if (hairStyle === 'receding' && !far) {
    const left = id === 'sal' ? 1 : -1
    roll(-0.019, left * 0.034, 0.311, 0.102, 0.084, 0.039, glint)
    roll(-0.021, left * 0.088, 0.285, 0.093, 0.051, 0.044, hair)
  }
  if (hairStyle === 'bun' && !nina) {
    roll(-0.121, 0, 0.27, 0.102, 0.098, 0.103, hair)
    if (!far) roll(0.076, -0.047, 0.278, 0.1, 0.091, 0.062, glint)
  }
  if (nina) {
    if (!far) {
      // Tucked knot, a tie and two small curls framing the temples.
      m.tube([-0.112, 0, 0.302], [-0.094, 0, 0.33], 0.072, 0xe7ad53, 9)
      for (const s of [-1, 1]) {
        roll(0.085, s * 0.109, 0.216, 0.052, 0.031, 0.052, hair)
        triangle(m, [0.126, s * 0.119, 0.234], [0.076, s * 0.119, 0.136], [0.072, s * 0.136, 0.224], glint)
      }
      roll(-0.095, 0, 0.353, 0.097, 0.093, 0.068, hair)
      roll(-0.135, -0.04, 0.362, 0.06, 0.06, 0.064, glint)
      roll(-0.115, 0.047, 0.363, 0.063, 0.066, 0.061, hair)
      m.quad([0.164, -0.076, 0.232], [0.178, 0.014, 0.223], [0.152, 0.073, 0.26], [0.122, -0.079, 0.282], glint)
    } else roll(-0.112, 0, 0.351, 0.098, 0.089, 0.076, hair)
  }
  if (hairStyle === 'quiff' && !cap && !far) {
    form(
      m,
      [
        [0.081, 0, 0.239, 0.07, 0.126],
        [0.074, -0.011, 0.277, 0.099, 0.142],
        [0.051, 0.002, 0.318, 0.105, 0.123],
        [0.026, 0.033, 0.35, 0.063, 0.071],
      ],
      [hair, hair, glint],
      9,
    )
    if (hugh)
      for (const s of [-1, 1]) {
        const g = 0x918079
        m.quad(
          [0.112, s * 0.13, 0.209],
          [0.095, s * 0.143, 0.163],
          [0.026, s * 0.159, 0.192],
          [0.003, s * 0.163, 0.267],
          g,
        )
        triangle(m, [0.121, s * 0.129, 0.226], [0.056, s * 0.15, 0.221], [0.029, s * 0.157, 0.245], 0xb2a297)
        triangle(m, [0.058, s * 0.14, 0.108], [0.098, s * 0.13, 0.127], [0.089, s * 0.127, 0.082], g)
      }
  }
  if (hairStyle === 'bob' && !lucia) {
    roll(-0.108, 0, 0.143, 0.09, 0.146, 0.108, hair)
    if (!far) for (const s of [-1, 1]) roll(-0.044, s * 0.111, 0.158, 0.079, 0.052, 0.107, s > 0 ? glint : hair)
  }
  if (lucia) {
    // The hair sits outside the neck and clears the shirt collar.
    if (!far) {
      for (const s of [-1, 1]) {
        roll(-0.073, s * 0.091, 0.188, 0.118, 0.085, 0.146, hair)
        roll(-0.063, s * 0.123, 0.111, 0.096, 0.051, 0.087, glint)
      }
      roll(-0.113, 0, 0.179, 0.095, 0.144, 0.152, hair)
      roll(0.033, 0.083, 0.265, 0.109, 0.093, 0.092, hair)
      m.quad([0.149, -0.07, 0.276], [0.165, 0.049, 0.222], [0.15, 0.08, 0.268], [0.125, 0.03, 0.313], glint)
      m.quad([0.165, 0.049, 0.222], [0.121, 0.116, 0.184], [0.084, 0.145, 0.249], [0.15, 0.08, 0.268], hair)
      m.tube([-0.119, -0.133, 0.261], [0.044, -0.156, 0.27], 0.021, 0xdb5b37, 7)
    } else roll(-0.097, 0, 0.178, 0.109, 0.168, 0.156, hair)
  }

  if (hairStyle === 'coils' || hairStyle === 'puff') {
    const puff = hairStyle === 'puff'
    const h = puff ? 0.31 : cap ? 0.235 : id === 'val' ? 0.27 : 0.287
    if (puff) roll(-0.08, 0, 0.31, 0.139, 0.152, 0.1, hair)
    const count = id === 'val' ? 11 : 9
    if (!far)
      for (let i = 0; i < count; i++) {
        const t = (i * 2 * Math.PI) / count
        roll(
          (puff ? -0.063 : 0.01) + (cap ? 0.107 : 0.126) * Math.cos(t),
          Math.sin(t) * (width - 0.009),
          h + (cap ? 0.005 : 0.012) * Math.sin(3 * t),
          puff ? 0.076 : 0.056,
          puff ? 0.072 : 0.056,
          puff ? 0.081 : cap ? 0.035 : id === 'val' ? 0.052 : 0.066,
          i % 3 ? hair : glint,
        )
      }
  }
  if (helmeted) helmet(m, fit, id, far)
  else if (style === 'pilot') ballCap(m, far)
  else if (cap) otherHat(m, style, id, far)
}
