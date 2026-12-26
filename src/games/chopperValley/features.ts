import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import { tint, type Appearance } from './cast.ts'
import type { Expression } from './portraits.ts'

// The world is drawn small: a head is about 17 art pixels across when you walk
// up to someone. Eyes, brows and mouth are the only dark marks, each at least a
// pixel or two thick. The nose is warmer than the skin, never darker, or it
// runs into the mouth. Judge changes in the game, not in a large render.
// Mouths sit a little off centre.

export type Setting = {
  jaw: number
  width: number
  eye: number
  arch: number
  brow: number
  low: number
}
type Height = (u: number) => number

const dark = 0x3a2322,
  inside = 0x5a1f28,
  tongue = 0xd4644f,
  teeth = 0xfff1d6

// Length, half width, height of the tip and how far it turns up.
const noses: Record<Appearance['shape'], [number, number, number, number]> = {
  heart: [0.037, 0.019, 0.121, 0.006],
  square: [0.054, 0.029, 0.116, 0],
  oval: [0.049, 0.021, 0.118, 0.002],
  long: [0.065, 0.022, 0.111, -0.004],
  round: [0.038, 0.024, 0.122, 0.006],
  broad: [0.054, 0.035, 0.118, 0.002],
  taper: [0.045, 0.019, 0.12, 0.005],
}

// How far the corners turn up, and the slant of the brows.
const manners: Record<Appearance['smile'], [curl: number, slant: number]> = {
  beam: [0.01, -0.007],
  grin: [0.008, 0.008],
  friendly: [0.007, -0.007],
  reserved: [0.0035, -0.004],
  steady: [0.0025, 0.002],
  stern: [-0.003, 0.014],
  laugh: [0.011, -0.007],
  warm: [0.007, -0.009],
}

// Half width, curl, opening and tilt.
type Mouth = [number, number, number, number]
const distress: Record<Appearance['hurt'], Mouth> = {
  grit: [0.032, -0.004, 0.013, 0],
  gasp: [0.018, -0.002, 0.025, 0],
  wince: [0.034, -0.006, 0.012, 0.01],
  uneasy: [0.028, -0.005, 0, -0.011],
  worried: [0.03, -0.012, 0, 0],
}

function mix(a: number, b: number, t: number) {
  const part = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift
  return part(16) + part(8) + part(0)
}

export const lipColor = (skin: number) => mix(skin, 0x3a1622, 0.8)

// Where a cup or a bite should meet the face.
export const mouthHeight = (fit: Appearance) => (fit.beard || fit.stache ? 0.087 : 0.088)

function mouthFor(fit: Appearance, feeling: Expression): Mouth {
  const [curl] = manners[fit.smile]
  switch (feeling) {
    case 'bandaged':
    case 'hurt':
      return distress[fit.hurt]
    case 'anxious':
      return distress.worried
    case 'grumpy':
      return [0.029, -0.01, 0, 0.002]
    case 'cool':
      return [0.026, 0, 0, 0.002]
    case 'awkward':
      return [0.03, 0.003, 0, 0.011]
    case 'happy':
    case 'laugh':
    case 'wink': {
      const open = fit.beard || fit.stache || fit.smile === 'reserved' ? 0.014 : 0.021
      return [0.039, Math.max(0.007, curl + 0.004), open + (feeling === 'laugh' ? 0.004 : 0), 0.0035]
    }
    default:
      return [0.031, curl * 1.25, 0, 0.004]
  }
}

export function features(
  m: Mesh,
  fit: Appearance,
  feeling: Expression,
  { jaw, width, eye, arch, brow, low }: Setting,
  point: (y: number, z: number, lift?: number) => Point,
) {
  const { skin, hair } = fit
  const bandaged = feeling === 'bandaged'
  const hurt = bandaged || feeling === 'hurt' || feeling === 'anxious'
  const happy = feeling === 'happy' || feeling === 'laugh' || feeling === 'wink'
  const flushed = mix(skin, 0xe0452c, 0.31)
  const shade = mix(skin, 0xa02c28, 0.42)

  function triangle(a: Point, b: Point, c: Point, color: number) {
    m.vertex(a, color)
    m.vertex(b, color)
    m.vertex(c, color)
  }
  function strip(a: number, b: number, bottom: Height, top: Height, color: number, lift: number, n = 8) {
    const p = (i: number, height: Height) => point(a + ((b - a) * i) / n, height(i / n), lift)
    for (let i = 0; i < n; i++) m.quad(p(i, bottom), p(i + 1, bottom), p(i + 1, top), p(i, top), color)
  }
  // An oval, with its top cut level for a heavy lid.
  function oval(y: number, z: number, w: number, h: number, color: number, lift: number, lid = 1) {
    const n = 12
    const p = (i: number) => {
      const angle = (i * 2 * Math.PI) / n
      return point(y + Math.cos(angle) * w, z + Math.min(lid, Math.sin(angle)) * h, lift)
    }
    const centre = point(y, z, lift)
    for (let i = 0; i < n; i++) triangle(centre, p(i), p(i + 1), color)
  }

  function nose() {
    const [out, wide, z, up] = noses[fit.shape]
    const bridge = (s: number): Point => [0.15, s * 0.005, 0.163]
    // A blunt end, so nobody has a beak from the side.
    const tip = (s: number): Point => [0.151 + out * 0.82, s * 0.0096, z + up + 0.004]
    const end = (s: number): Point => [0.151 + out * 0.74, s * 0.0085, z + up - 0.009]
    const wing = (s: number): Point => [0.151 - 0.267 * wide, s * wide, z - 0.006]
    const under: Point = [0.15, 0, z - 0.013]
    m.quad(bridge(-1), bridge(1), tip(1), tip(-1), tint(flushed, 1.1))
    m.quad(tip(-1), tip(1), end(1), end(-1), flushed)
    for (const s of [-1, 1]) {
      const side = tint(flushed, s > 0 ? 0.86 : 0.95)
      triangle(bridge(s), tip(s), wing(s), side)
      triangle(tip(s), end(s), wing(s), side)
      triangle(end(s), wing(s), under, shade)
    }
    triangle(end(-1), end(1), under, shade)
  }

  function eyes(s: number) {
    const glance = feeling === 'awkward' ? 0.005 : 0
    const y = s * eye + glance,
      z = 0.147
    if (hurt && fit.hurt === 'wince' && s > 0 && !bandaged) {
      strip(y - 0.018, y + 0.018, (u) => z - 0.01 + 0.01 * u, (u) => z - 0.003 + 0.01 * u, dark, 0.0024, 1)
      strip(y - 0.018, y + 0.018, (u) => z + 0.007 - 0.007 * u, (u) => z + 0.014 - 0.007 * u, dark, 0.0024, 1)
    } else if (happy && (feeling !== 'wink' || s < 0)) {
      strip(
        y - s * 0.0195,
        y + s * 0.0195,
        (u) => z - 0.007 + 0.011 * Math.sin(Math.PI * u),
        (u) => z - 0.001 + 0.0175 * Math.sin(Math.PI * u) ** 0.8,
        dark,
        0.0024,
      )
    } else {
      const heavy = feeling === 'cool' || feeling === 'grumpy'
      oval(y, z, 0.0135, hurt ? 0.0215 : 0.0205, dark, 0.0024, heavy ? 0.3 : 1)
      if (heavy) strip(y - 0.017, y + 0.017, () => z + 0.004, () => z + 0.0095, dark, 0.0026, 1)
      else if (fit.lashes)
        strip(
          y,
          y + s * 0.0235,
          (u) => z + 0.0125 + 0.005 * u,
          (u) => z + 0.0195 + 0.006 * u * (1 - u),
          dark,
          0.0026,
          4,
        )
    }
  }

  function brows(s: number) {
    const [, slant] = manners[fit.smile]
    // u runs from the nose to the temple.
    const shape = (u: number) => {
      const bend = Math.sin(Math.PI * u)
      // Leave room under the hat or the dressing.
      if (hurt) return (bandaged ? 0.17 : low - 0.008) + (bandaged ? 0.009 : 0.017) * (1 - u) - 0.004 * u + 0.004 * bend
      if (feeling === 'grumpy') return 0.169 + 0.02 * u + 0.004 * bend
      if (feeling === 'cool') return 0.176 + 0.005 * bend
      const raised = happy ? 0.009 : feeling === 'awkward' && s < 0 ? 0.011 : 0
      const crooked = fit.crooked && s > 0 ? 0.008 : 0
      return low - 0.006 + raised + crooked + 1.25 * arch * bend + slant * (u - 0.5)
    }
    const thick = bandaged ? 0.009 : brow * 1.5
    strip(
      s * (eye - 0.022),
      s * (eye + 0.032),
      shape,
      (u) => shape(u) + thick * (1 - 0.4 * u * u),
      tint(hair, fit.silver ? 0.7 : 0.86),
      0.0042,
    )
  }

  nose()
  for (const s of [-1, 1]) {
    eyes(s)
    brows(s)
    oval(s * (eye + 0.025), 0.117, 0.0165, 0.0105, mix(skin, 0xd84a34, happy ? 0.26 : 0.16), 0.0014)
    if (fit.beard) {
      const beard = tint(hair, 1.12),
        edge = s * width * 0.7
      strip(0, edge, () => 0.072, (u) => 0.079 + 0.058 * u ** 3, beard, 0.0022, 9)
      // Join it to the sideburn round the corner of the jaw.
      m.quad(point(edge, 0.137), [0.094, s * width * 0.96, 0.148], [0.076, s * jaw, 0.089], point(edge, 0.072), beard)
    }
  }

  const whiskers = fit.beard || fit.stache
  const [half, curl, opening, tilt] = mouthFor(fit, feeling)
  const middle = 0.005,
    height = mouthHeight(fit) + (hurt ? 0.004 : 0)
  // A smile climbs further on one side. A frown droops evenly.
  const bow = (u: number) => (curl < 0 ? (2 * u - 1) ** 2 : 1.1 * (1.5 * u - 0.45) ** 2)
  const lip = (u: number) => height + curl * bow(u) + tilt * u
  const depth = (u: number) => opening * Math.sin(Math.PI * u) ** 0.8
  const across = (part: number) => [middle - half * part, middle + half * part] as const
  const along = (part: number, u: number) => 0.5 + (u - 0.5) * part
  if (opening) {
    strip(...across(1), (u) => lip(u) - depth(u), (u) => lip(u) + 0.0012, inside, 0.0046, 10)
    if (hurt && fit.hurt !== 'gasp')
      // Clenched teeth.
      strip(
        ...across(0.8),
        (u) => lip(along(0.8, u)) - depth(along(0.8, u)) * 0.8,
        (u) => lip(along(0.8, u)) - 0.0008,
        teeth,
        0.005,
      )
    else
      strip(
        ...across(0.55),
        (u) => lip(along(0.55, u)) - opening + 0.001 + 0.003 * (1 - Math.sin(Math.PI * u)),
        (u) => lip(along(0.55, u)) - opening + 0.001 + 0.0055 * Math.sin(Math.PI * u),
        tongue,
        0.005,
        6,
      )
  } else {
    strip(
      ...across(1),
      (u) => lip(u) - 0.0105 * Math.sin(Math.PI * u) ** 0.8,
      (u) => lip(u) + 0.0012,
      lipColor(skin),
      0.0046,
      9,
    )
  }

  if (whiskers)
    for (const s of [-1, 1])
      strip(
        0,
        s * (fit.beard ? 0.05 : 0.047),
        (u) => 0.0975 - 0.013 * u ** 2,
        (u) => 0.1015 + (fit.stache ? 0.0135 : 0.009) * Math.sin(0.35 + Math.PI * 0.86 * u),
        hair,
        0.0068,
      )
}
