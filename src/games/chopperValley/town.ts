import { awning, flatRoof, type AwningMark } from './roofs.ts'
import { deliveries } from './access.ts'
import {
  streets,
  bends,
  flares,
  zebra,
  footpaths,
  pathDepth,
  kerbTop,
  drivewayLevel,
  streetLevel,
} from './townPaving.ts'
import type { Cell } from './geometry.ts'
import { blocks, canopyPlan, condensers, liftCab, produceStand, shopCover, shopFront } from './valley.ts'

const wood = 0xa56736,
  steel = 0x394b50,
  glass = 0x27434d,
  cream = 0xf3e2b8,
  white = 0xfdf3d6,
  amber = 0xf2b734,
  brick = 0xa95837,
  teal = 0x268476
const shopPaint: Record<string, number> = {
  bakery: 0xc8462a,
  produce: 0x658733,
  hardware: 0x366489,
  hotel: 0x933f31,
  flats: 0x97774d,
}

function tradeMark(use: string, paint: number): AwningMark | undefined {
  if (use === 'hospital' || use === 'ward')
    return {
      half: 2.17,
      ground: white,
      rows: [
        [0.19],
        [0.414, [-0.39, 0.39, teal]],
        [0.586, [-1.41, 1.41, teal]],
        [0.81, [-0.39, 0.39, teal]],
        [1],
      ],
    }
  const paper = { half: 1.6, ground: paint }
  if (use === 'hardware')
    return { ...paper, rows: [[0.2], [0.42, [-0.76, 0.76, white]], [0.82, [-0.16, 0.16, amber]], [1]] }
  if (use === 'produce')
    return {
      ...paper,
      rows: [
        [0.085],
        [0.235, [0.17, 0.51, white, 0.005, 0.285]],
        [0.27],
        [0.4, [-0.41, 0.41, white, -0.61, 0.61]],
        [0.63, [-0.61, 0.61, white, -0.54, 0.54]],
        [0.86, [-0.54, 0.54, white, -0.25, 0.25]],
        [1],
      ],
    }
  if (use === 'bakery') {
    const loaf = 0xffb544
    return {
      ...paper,
      rows: [
        [0.24],
        [0.37, [-0.86, 0.86, loaf, -1.12, 1.12]],
        [
          0.63,
          [-1.12, -0.48, loaf, -1.12, -0.69],
          [-0.48, -0.35, cream, -0.69, -0.56],
          [-0.35, 0.04, loaf, -0.56, -0.17],
          [0.04, 0.17, cream, -0.17, -0.04],
          [0.17, 0.56, loaf, -0.04, 0.35],
          [0.56, 0.69, cream, 0.35, 0.48],
          [0.69, 1.12, loaf, 0.48, 1.12],
        ],
        [0.76, [-1.12, 1.12, loaf, -0.86, 0.86]],
        [1],
      ],
    }
  }
}

function building(cell: Cell, b: (typeof blocks)[number]) {
  const { x, y, w, d, h, use } = b
  const m = cell(x, y)
  m.material = 8
  const north = y < 121,
    sign = north ? 1 : -1
  const left = x - w / 2,
    top = y - d / 2,
    front = y + (sign * d) / 2
  const medical = use === 'hospital' || use === 'ward',
    service = use === 'depot' || use === 'station'
  const paint = medical ? teal : (shopPaint[use] ?? (use === 'station' ? 0xaa3825 : 0x356481))
  const wall = medical ? 0xd4d7c2 : service ? 0xa64d34 : use === 'hotel' ? brick : 0xd8b37e
  m.box(left - 0.18, top - 0.18, 0, w + 0.36, d + 0.36, 0.61, 0x877869)
  // Keep the outside edge flush with the surface used by hands,
  // boots and ladders. The fascia sits just below the walking plane.
  const roof = medical
    ? 0x89918d
    : service
      ? 0x6e8081
      : use === 'hotel'
        ? 0x866f5d
        : use === 'produce'
          ? 0x879085
          : 0x746f64
  // Continuous strips over the service bays, solar glass over the
  // bedrooms and a single rooflight above each shop stairwell.
  const light = service
    ? {
        left: left + 2,
        top: top + 2,
        width: 0.94,
        depth: d - 4,
        columns: Math.ceil((w - 3) / 3),
        spacing: 3,
        rows: Math.round((d - 4) / 2),
        glass: 0x98b4b8,
        trim: 0xcfd2bb,
        rail: 0.1,
      }
    : use === 'ward' || use === 'flats'
      ? {
          left: left + 2,
          top: y - 0.6,
          width: 2.16,
          depth: 6.34,
          columns: medical ? 8 : 5,
          spacing: 2.26,
          rows: 2,
          glass: 0x3d6071,
          trim: roof,
          rail: 0.14,
        }
      : use === 'hotel' || use === 'hardware'
        ? {
            left: left + w - 3.4,
            top: y - d * 0.29,
            width: 2.1,
            depth: d * 0.59,
            columns: 1,
            spacing: 0,
            rows: 5,
            glass: 0x8caaab,
            trim: roof,
            rail: 0.14,
          }
        : undefined
  flatRoof(m, left, top, w, d, h, roof, light)
  for (const s of [-1, 1]) {
    const side = x + (s * w) / 2,
      back = y + (s * d) / 2
    for (const [base, cap, color] of [
      [0.61, h - 0.23, wall],
      [h - 0.23, h, cream],
    ]) {
      m.quad([side, top, base], [side, top + d, base], [side, top + d, cap], [side, top, cap], color)
      m.quad([left, back, base], [left + w, back, base], [left + w, back, cap], [left, back, cap], color)
    }
  }
  // One glass surface per colour band. Stacking the upper pane
  // on a full-height box leaves their top and end faces coplanar.
  function glazing(
    x: number,
    y: number,
    z: number,
    width: number,
    split: number,
    height: number,
    low: number,
    high: number,
  ) {
    const pane = (base: number, top: number, paint: number) =>
      m.quad([x, y, base], [x + width, y, base], [x + width, y, top], [x, y, top], paint)
    pane(z, z + split, low)
    pane(z + split, z + height, high)
  }
  // Parapets, stacked sash windows and rear delivery shutters.
  for (const s of [-1, 1]) {
    const side = x + (s * w) / 2,
      back = y + (s * d) / 2
    m.box(left - 0.18, back - 0.12, h - 0.62, w + 0.36, 0.24, 0.32, paint)
    for (let level = service ? 8 : 3.65; level < h - 1.75; level += 3.02) {
      for (let a = 1; a < w - 2; a += 3.1) {
        glazing(left + a, back + s * 0.075, level, 2.07, 1.07, 1.62, glass, 0x476674)
        m.box(left + a - 0.08, back - 0.18, level - 0.09, 2.23, 0.36, 0.14, white)
        if (use === 'flats' && s === sign && level > 4) {
          m.box(left + a - 0.19, front - 1.28, level - 0.22, 2.5, 1.3, 0.23, 0xd7c7a7)
          m.box(left + a - 0.19, front - 1.28, level + 0.58, 2.5, 0.1, 0.09, steel)
          for (let k = 0; k < 6; k++)
            m.box(left + a - 0.14 + k * 0.46, front - 1.28, level, 0.073, 0.09, 0.62, steel)
        }
      }
      for (let a = 1; a < d - 1.8; a += 3.3) {
        // Keep the side elevations legible on the last turn toward the pad.
        // A single outward panel per pane avoids building five hidden faces.
        const pane = (u: number, v: number, width: number, height: number, depth: number, color: number) => {
          const wall = side + s * depth
          m.quad(
            [wall, u, v],
            [wall, u + width, v],
            [wall, u + width, v + height],
            [wall, u, v + height],
            color,
          )
        }
        const u = top + a
        pane(u, level, 1.84, 1.07, 0.08, glass)
        pane(u, level + 1.07, 1.84, 0.56, 0.08, 0x42616b)
        if (Math.sin(a * 83 + level * 11 + x) > 0.38) pane(u, level + 0.84, 0.91, 0.78, 0.1, 0xadad96)
        m.box(side - 0.19, u - 0.09, level - 0.1, 0.38, 2.02, 0.12, white)
      }
    }
  }
  m.box(left + 0.82, y - (sign * d) / 2 - 0.12, 0, 3.4, 0.24, 2.94, steel)
  for (let j = 0; j < 7; j++)
    m.box(left + 0.82, y - (sign * d) / 2 - 0.14, 0.38 * j, 3.4, 0.28, 0.062, 0x717c76)
  if (service) {
    const n = use === 'depot' ? 4 : 3
    for (let i = 0; i < n; i++) {
      const u = left + ((i + 0.5) * w) / n
      m.box(u - 2.25, front - 0.21, 0.03, 4.5, 0.14, 4.26, paint)
      for (let j = 0; j < 4; j++) m.box(u - 2 + j * 1.06, front - 0.23, 2.22, 0.83, 0.13, 0.79, glass)
      for (const t of [-1, 1]) m.cone(u + t * 2.53, front - 0.64, 0, 0.112, 0.12, 0.96, amber)
      m.sheet(u - 2.44, front - 7, 0.058, 0.12, 7, amber)
    }
  } else {
    // Daylight over the displays. Keep both door pulls visible under the awning.
    const span = w / 2 - 1.86,
      bays = Math.round(span / 2.3)
    for (const side of [-1, 1]) {
      for (let i = 0; i < bays; i++) {
        const width = span / bays
        const a = x + side * (1.35 + (i + 0.5) * width) - width / 2
        glazing(a, front + sign * shopFront.glass, 0.62, width - 0.14, 1.43, 2.14, 0x345264, 0x668b97)
      }
      const a = x + ((side - 1) * shopFront.half) / 2
      m.box(a, front - 0.2, 0.1, shopFront.half, 0.4, 2.65, paint)
      m.box(a + 0.1, front + sign * (shopFront.door - 0.025) - 0.025, 0.65, 1.08, 0.05, 1.8, 0x3e6574)
      m.box(
        x + side * shopFront.handle - 0.044,
        front + sign * (shopFront.pull - 0.068) - 0.068,
        0.98,
        0.088,
        0.136,
        0.57,
        white,
      )
    }
    const cover = canopyPlan(b)
    const colors = use === 'bakery' || use === 'produce' ? [paint, white, paint, white] : [paint]
    awning(
      m,
      x,
      cover.width,
      front,
      front + cover.depth * sign,
      shopCover.back,
      shopCover.lip,
      shopCover.fascia,
      colors,
      tradeMark(use, paint),
    )
    if (medical) {
      for (const s of [-1, 1]) m.box(x + 5 * s, front + 4, 0, 0.29, 0.29, 3, cream)
    }
  }
  if (use === 'produce') {
    const stand = produceStand
    for (let i = 0; i < stand.count; i++) {
      const a = stand.left + i * stand.spacing
      m.box(a, stand.front, 0.07, stand.width, stand.depth, 0.71, 0x945833)
      for (let j = 0; j < 3; j++)
        m.cone(a + 0.13 + j * 0.22, stand.front + 0.6, 0.74, 0.114, 0.084, 0.18, i % 2 ? amber : brick, 6)
    }
  }
  if (use === 'hospital') {
    for (const s of [-1, 1])
      for (let i = -11; i < 12; i += 2) m.sheet(x + i, y + 10 * s, h + 0.035, 1, 0.46, amber)
    m.box(left + 0.5, top + 0.5, h, 3.1, 4, 2.8, teal)
    const cap = liftCab
    m.box(cap.x - cap.w, cap.y - cap.d, h + 2.8, cap.w * 2, cap.d * 2, cap.h - h - 2.8, cream)
    m.box(left + 1.24, top + 4.5, h, 1.44, 0.074, 2.19, steel)
    for (const side of [-1, 1]) m.box(left + 2 + side * 0.04, top + 4.55, h, 0.04, 0.048, 2.19, cream)
    m.sheet(left + 1.05, top + 1.81, h + 3.04, 1.98, 1.47, white)
    m.sheet(left + 1.34, top + 2.33, h + 3.06, 1.4, 0.42, teal)
    m.sheet(left + 1.83, top + 1.9, h + 3.06, 0.42, 1.28, teal)
    // The retrieval crew parks the folded stretcher beside the lift.
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) m.box(349 + s * 0.78, 83 + t * 0.26, h, 0.15, 0.12, 0.2, steel)
      m.tube([348.2, 83 + s * 0.25, h + 0.16], [349.8, 83 + s * 0.25, h + 0.69], 0.046, amber, 5)
      m.tube([349.8, 83 + s * 0.25, h + 0.16], [348.2, 83 + s * 0.25, h + 0.69], 0.046, amber, 5)
    }
    m.box(348, 82.62, h + 0.68, 2, 0.78, 0.12, amber)
    m.box(348.06, 82.67, h + 0.8, 1.88, 0.68, 0.1, white)
    m.box(348.09, 82.72, h + 0.9, 0.38, 0.56, 0.08, teal)
    return
  }
  // Cold store condensers and bakery flues.
  const unit = condensers.find((u) => u.building === b)
  if (unit) {
    m.box(unit.x - unit.w, unit.y - unit.d, h, 2 * unit.w, 2 * unit.d, unit.h - h, 0xaaa99d)
    for (let i = 0; i < unit.fans; i++) {
      const cx = unit.x + (i - (unit.fans - 1) / 2) * 2.4
      m.cone(cx, unit.y, unit.h, 0.73, 0.7, 0.012, steel, 12)
      m.cone(cx, unit.y, unit.h + 0.012, 0.22, 0.19, 0.012, 0x969989, 8)
    }
    if (use === 'bakery' || use === 'hotel')
      for (const a of [0, 1.64]) {
        m.box(x + a, y, h, 0.88, 0.83, 1.93, brick)
        m.box(x + a - 0.1, y - 0.1, h + 1.92, 1.08, 1.03, 0.16, cream)
        m.cone(x + a + 0.42, y + 0.4, h + 2, 0.32, 0.32, 0.49, steel)
      }
  }
}

export function township(cell: Cell) {
  const m = cell(341, 121)
  m.material = 3
  // Separate loading aprons and service courts leave room for shade trees,
  // a drainage verge and the small public square behind the shops.
  m.sheet(286, 89, 0.006, 52, 69, 0x99917e)
  m.sheet(343, 80, 0.006, 63, 78, 0x9d9a88)
  m.sheet(286, 80, 0.01, 12, 14, 0x898577)
  m.sheet(324, 80, 0.01, 14, 14, 0x898577)
  for (const [x, y, w, d] of [
    [298, 88, 26, 1.1],
    [298, 80, 26, 1.1],
    [287, 132, 5.7, 23],
    [370, 145, 6, 12],
  ]) {
    m.box(x, y, 0.01, w, d, 0.18, 0xb6ad97)
    m.sheet(x + 0.22, y + 0.2, 0.21, w - 0.44, d - 0.4, 0x617741)
  }
  // Paving joints, zebra crossings, curb paint, drains and coach bays.
  for (let x = 290; x < 405; x += 11) {
    if ((x >= 333 && x < 346) || x < 292 || x > 399) continue
    for (const y of [116.95, 124.44]) {
      m.sheet(x, y, 0.073, 0.97, 0.36, 0x293033)
      for (let i = 0; i < 6; i++) m.sheet(x + i * 0.16, y, 0.077, 0.047, 0.36, 0x656a61)
    }
  }
  for (let j = 0; j < 3; j++) {
    const y = 128 + j * 4.8
    m.sheet(374, y, 0.063, 27, 0.13, amber)
    for (const x of [374, 387, 401]) m.sheet(x, y, 0.065, 0.15, 4.8, amber)
  }
  for (const x of [348, 365])
    for (let j = 0; j < 7; j++) m.sheet(x + j * 0.61, 110.3, 0.064, 0.28, 3.8, amber)
  // Delivery pallets, stacked timber and returns by the rear doors.
  for (const [x, y] of deliveries) {
    for (let j = 0; j < 3; j++) {
      const a = x + j * 1.37
      m.box(a, y, 0.02, 1.29, 1.07, 0.14, wood)
      m.box(a + 0.06, y + 0.06, 0.16, 1.17, 0.95, 0.77, j === 1 ? 0xa7926d : 0xb99660)
      for (const b of [0.22, 0.94]) m.box(a + b, y + 0.046, 0.16, 0.074, 0.99, 0.79, 0x524c40)
    }
  }
  // Share the road plane through the turns. Even a centimetre
  // between adjoining strips flashes a row of dirt as the camera pans.
  const paving = streetLevel,
    tar = 0x464f4f
  for (const [x, y, w, d] of streets) m.sheet(x, y, paving, w, d, tar)
  for (const [a, b, u, v] of flares) {
    for (const [x, y] of [
      [a, b],
      [u, b],
      [a, v],
    ])
      m.vertex([x, y, paving], tar)
  }
  for (const [x, y, s, t, inner, outer] of bends) {
    for (let j = 0; j < 9; j++) {
      const edge = (i: number, r: number, z = paving): [number, number, number] => [
        x + s * r * Math.cos((i * Math.PI) / 18),
        y + t * r * Math.sin((i * Math.PI) / 18),
        z,
      ]
      m.quad(edge(j, inner), edge(j, outer), edge(j + 1, outer), edge(j + 1, inner), tar)
      if (t === 1 && j % 2 === 0)
        m.quad(
          edge(j, 8.67, 0.041),
          edge(j, 8.83, 0.041),
          edge(j + 1, 8.83, 0.041),
          edge(j + 1, 8.67, 0.041),
          amber,
        )
    }
  }
  // A grass verge, staff parking and a loading bay at the ward.
  m.sheet(374, 79, 0.025, 29, 4.5, 0x555852)
  for (let x = 374; x <= 402; x += 6) m.sheet(x, 80, 0.04, 0.1, 3.4, cream)
  for (const [x, y, w] of [
    [358, 76, 30],
    [392, 76, 17],
    [406, 87, 5],
    [347, 155, 20],
  ]) {
    m.sheet(x - w / 2, y, 0.018, w, 2.1, 0x747d45)
    m.box(x - w / 2, y + 2.1, 0, w, 0.24, 0.19, 0xb3ab98)
  }
  for (const { y, slabs, cuts } of footpaths) {
    for (const [a, b] of slabs) {
      m.box(a, y, 0.003, b - a, pathDepth, kerbTop - 0.003, 0xbab39d)
      const count = Math.round((b - a) / 2.45)
      for (let j = 1; j < count; j++)
        m.sheet(
          a + ((b - a) * j) / count - 0.023,
          y + 0.04,
          kerbTop + 0.005,
          0.046,
          pathDepth - 0.08,
          0x797769,
        )
    }
    for (const [a, b] of cuts) m.sheet(a, y, drivewayLevel, b - a, pathDepth, 0x64685f)
  }
  for (const s of [-1, 1]) {
    for (const [a, b] of [
      [292, 336],
      [345, 399],
    ])
      m.sheet(a, 121 + 4 * s, 0.05, b - a, 0.15, 0xfff1ce)
  }
  for (const x of [281.25, 410.75]) {
    for (let y = 132; y < 153; y += 5) m.sheet(x - 0.08, y, 0.04, 0.16, 2.52, amber)
    m.sheet(x + 0.08, 126, 0.043, 3.78, 0.22, cream)
  }
  for (let x = 291; x < 401; x += 5) if (x < 335 || x > 344) m.sheet(x, 162.67, 0.04, 2.5, 0.16, amber)
  m.sheet(337.3, 156.8, 0.044, 3.1, 0.22, cream)
  // The sealed approach widens into the kerbs, keeping the centre line
  // open through the junctions at each end of Main Street.
  for (const [x, d] of [
    [276.9, -1],
    [415.1, 1],
  ]) {
    // Join the curved approaches inside the edge stripes.
    const y = d === -1 ? 120.24 : 120.66
    m.quad(
      [x, 116.8, paving],
      [x, 125.2, paving],
      [x + 4 * d, y + 2.58, paving],
      [x + 4 * d, y - 2.58, paving],
      tar,
    )
    m.sheet(x + (d < 0 ? -1.8 : 1.56), d < 0 ? 120.82 : 118.31, 0.05, 0.24, 2.48, cream)
  }
  for (let x = 288; x < 404; x += 5) if (x < 331 || x > 352) m.sheet(x, 120.91, 0.061, 2.55, 0.18, amber)
  for (const x of [zebra.x, 348.3])
    for (let j = -4; j <= 4; j++)
      m.sheet(x - zebra.halfWidth, zebra.y - 0.23 + j * 0.865, 0.068, 2 * zebra.halfWidth, 0.46, white)
  for (let x = 289; x < 333; x += 6) m.sheet(x, 112, 0.05, 0.1, 1.36, white)
  for (const x of [295, 306, 319, 330, 351, 367, 382, 397]) {
    const lamp = cell(x, 128)
    lamp.material = 8
    lamp.cone(x, 128, 0, 0.19, 0.13, 0.81, steel)
    lamp.cone(x, 128, 0.8, 0.084, 0.059, 4.32, steel)
    lamp.tube([x, 128, 4.8], [x, 126.83, 5.1], 0.07, steel, 5)
    lamp.box(x - 0.18, 126.32, 5, 0.36, 0.79, 0.19, white)
    lamp.box(x - 0.2, 126.31, 5.16, 0.4, 0.81, 0.092, steel)
  }
  for (const x of [299, 323, 370]) {
    m.box(x - 1.53, 128, 0.3, 3, 0.5, 0.19, wood)
    m.box(x - 1.53, 128.43, 0.45, 3, 0.09, 0.42, wood)
    for (const s of [-1, 1]) m.box(x + s, 128, 0.12, 0.11, 0.51, 0.32, steel)
  }
  m.sheet(287, 110, 0.047, 45, 4.48, 0x636359)
  for (const x of [295, 313, 320, 326]) {
    m.sheet(x, 111, 0.057, 0.11, 3.43, white)
  }
  // Covered bus stop across from the shops.
  for (const x of [297.2, 300.8]) {
    for (const y of [127.6, 129]) m.box(x, y, 0, 0.12, 0.12, 2.53, steel)
    m.box(x - 0.04, 127.6, 2.09, 0.17, 1.53, 0.41, 0x356481)
  }
  m.box(296.85, 127.35, 2.5, 4.43, 2.03, 0.19, 0x356481)
  m.sheet(297.28, 127.56, 2.71, 3.55, 1.58, 0x89a3a1)
  // Keep the marked ambulance route clear all the way to the lift.
  for (let j = 0; j < 7; j++) {
    m.sheet(347.5 + j * 0.71, 88 + j * 0.51, 16.035, 0.48, 0.25, amber)
    m.sheet(348.4 + j * 0.71, 87 + j * 0.51, 16.035, 0.48, 0.25, amber)
  }
  for (const b of blocks) building(cell, b)
}
