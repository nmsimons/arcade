import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import type { Mood } from './sentiment.ts'
import type { Conversation } from './conversation.ts'
import type { Injury } from './injury.ts'
import type { ResidentId } from './residents.ts'
import { tint, type Appearance } from './cast.ts'
import { form, shell } from './forms.ts'
import { hairAndHat } from './headwear.ts'

export type Expression = Mood | 'rest' | 'hurt' | 'bandaged' | 'wink' | 'laugh'

export function expressionFor(
  injury: Injury | undefined,
  reply: Conversation | undefined,
  elapsed: number,
): Expression {
  if (injury) return injury.kind === 'head' ? 'bandaged' : 'hurt'
  if (!reply || elapsed < 0 || elapsed > reply.end - reply.reply) return 'rest'
  if (reply.mood === 'happy') {
    if (reply.id === 'kit' && elapsed > 0.19 && elapsed < 0.47) return 'wink'
    if (reply.id === 'lucia' && elapsed > 0.15 && elapsed < 0.62) return 'laugh'
  }
  return reply.mood
}

const flash = 0xfff9dc,
  white = 0xfff4cf,
  ink = 0x28191d
const faces = {
  heart: { jaw: 0.091, width: 0.121, chin: 0.067, eye: 0.046, iris: 0.018, arch: 0.014, brow: 0.01, low: 0.186 },
  square: { jaw: 0.13, width: 0.139, chin: 0.045, eye: 0.053, iris: 0.017, arch: 0.005, brow: 0.017, low: 0.185 },
  oval: { jaw: 0.102, width: 0.123, chin: 0.059, eye: 0.047, iris: 0.018, arch: 0.012, brow: 0.011, low: 0.188 },
  long: { jaw: 0.093, width: 0.122, chin: 0.046, eye: 0.047, iris: 0.015, arch: 0.008, brow: 0.012, low: 0.194 },
  round: { jaw: 0.105, width: 0.129, chin: 0.059, eye: 0.046, iris: 0.018, arch: 0.009, brow: 0.012, low: 0.186 },
  broad: { jaw: 0.127, width: 0.144, chin: 0.051, eye: 0.055, iris: 0.018, arch: 0.009, brow: 0.016, low: 0.188 },
  taper: { jaw: 0.086, width: 0.126, chin: 0.052, eye: 0.048, iris: 0.017, arch: 0.014, brow: 0.012, low: 0.184 },
}

// Width, curve, opening and tilt. Positive curves raise both corners.
type Mouth = [number, number, number, number]
const smiles: Record<Appearance['smile'], Mouth> = {
  beam: [0.045, 0.012, 0.014, 0],
  grin: [0.036, 0.009, 0.001, 0.007],
  friendly: [0.037, 0.009, 0.007, 0.003],
  reserved: [0.028, 0.006, 0, 0],
  steady: [0.035, 0.004, 0, 0],
  stern: [0.031, -0.002, 0, 0],
  laugh: [0.052, 0.014, 0.02, 0],
  warm: [0.035, 0.009, 0, 0],
}
const distress: Record<Appearance['hurt'], Mouth> = {
  grit: [0.028, -0.006, 0.012, 0],
  gasp: [0.025, -0.01, 0.021, 0],
  wince: [0.038, -0.009, 0.013, 0.011],
  uneasy: [0.025, -0.006, 0, -0.012],
  worried: [0.034, -0.014, 0, 0],
}
function mouthShape(fit: Appearance, feeling: Expression): Mouth {
  const [width, curve] = smiles[fit.smile]
  switch (feeling) {
    case 'bandaged':
    case 'hurt':
      return distress[fit.hurt]
    case 'anxious':
      return distress.worried
    case 'grumpy':
      return [0.034, -0.009, 0, 0]
    case 'cool':
      return [0.027, 0.001, 0, 0]
    case 'awkward':
      return [0.031, 0.006, 0.004, 0.005]
    case 'wink':
    case 'laugh':
    case 'happy':
      return [
        Math.min(0.054, width + 0.014),
        Math.max(0.009, curve),
        fit.stache || fit.beard ? 0.016 : fit.smile === 'reserved' ? 0.014 : 0.025,
        0,
      ]
    default:
      return smiles[fit.smile]
  }
}
function triangle(m: Mesh, a: Point, b: Point, c: Point, color: number) {
  m.vertex(a, color)
  m.vertex(b, color)
  m.vertex(c, color)
}

export function drawHead(m: Mesh, fit: Appearance, id: ResidentId | undefined, far: boolean, feeling: Expression) {
  const { skin, hair, collar } = fit
  const { jaw, width, chin, eye, iris, arch, brow, low } = faces[fit.shape]
  const nina = id === 'nina',
    hugh = id === 'hugh',
    lucia = id === 'lucia',
    ken = id === 'ken'
  const bandaged = feeling === 'bandaged'
  const hurt = bandaged || feeling === 'hurt' || feeling === 'anxious'
  const happy = feeling === 'happy' || feeling === 'laugh' || feeling === 'wink'
  const beard = fit.beard ? tint(hair, 1.12) : skin
  const eyes = fit.hairStyle === 'coils' ? 0x211723 : ink
  const whiskers = fit.beard || fit.stache
  const specs = fit.squareSpecs || fit.roundSpecs
  form(
    m,
    [
      [0.001, 0, -0.042, collar * 1.03, collar * 1.02],
      [0.014, 0, 0.048, collar * 0.96, collar * 0.95],
      [0.014, 0, 0.096, collar * 1.09, collar],
    ],
    [skin, tint(skin, 0.91)],
    far ? 5 : 8,
  )
  function row(z: number, x: number, w: number, back: number): Point[] {
    return [
      [x, 0, z],
      [x - 0.168 * w, 0.7 * w, z],
      [x - 0.054, 0.945 * w, z],
      [0.021, w, z],
      [-0.045, 0.844 * w, z],
      [back, 0.471 * w, z],
      [back - 0.009, 0, z],
      [back, -0.471 * w, z],
      [-0.045, -0.844 * w, z],
      [0.021, -w, z],
      [x - 0.054, -0.945 * w, z],
      [x - 0.168 * w, -0.7 * w, z],
    ]
  }
  if (far)
    form(
      m,
      [
        [0.033, 0, chin, 0.091, jaw],
        [0.036, 0, 0.137, 0.12, width],
        [0.018, 0, 0.249, 0.125, width],
      ],
      [skin],
      6,
    )
  else {
    shell(
      m,
      [
        row(chin, 0.115, jaw * 0.67, -0.032),
        row(0.079, 0.151, jaw, -0.071),
        row(0.137, 0.151, width, -0.107),
        row(0.215, 0.151, width, -0.112),
        row(0.255, 0.119, width * 0.91, -0.105),
        row(0.293, 0.078, width * 0.61, -0.069),
      ],
      (b, k) =>
        b === 0
          ? beard
          : b === 1 && fit.beard && k !== 0 && k !== 11
            ? beard
            : b === 4 && fit.hairStyle !== 'receding'
              ? hair
              : skin,
    )
    // Decals follow the two front cheek facets. The centre seam stays
    // closed when the person is seen from the side or tips their head.
    const point = (y: number, z: number, lift = 0.0016): Point => [0.151 - 0.24 * Math.abs(y) + lift, y, z]
    const curve = (
      a: number,
      b: number,
      bottom: (u: number) => number,
      top: (u: number) => number,
      color: number,
      z = 0.002,
      n = 6,
    ) => {
      const p = (i: number, height: (u: number) => number) => point(a + ((b - a) * i) / n, height(i / n), z)
      for (let i = 0; i < n; i++) m.quad(p(i, bottom), p(i + 1, bottom), p(i + 1, top), p(i, top), color)
    }
    function dot(y: number, z: number, w: number, h: number, color: number, lift = 0.002, n = 9) {
      const p = (i: number) =>
        point(y + Math.cos((i * 2 * Math.PI) / n) * w, z + Math.sin((i * 2 * Math.PI) / n) * h, lift)
      const center = point(y, z, lift)
      for (let i = 0; i < n; i++) triangle(m, center, p(i), p(i + 1), color)
    }
    for (const s of [-1, 1]) {
      const v = width * s
      if (!(s < 0 && bandaged)) {
        form(
          m,
          [
            [0.019, v, 0.109, 0.014, 0.015],
            [0.026, v, 0.121, 0.026, 0.025],
            [0.024, v, 0.154, 0.027, 0.023],
            [0.018, v, 0.166, 0.013, 0.014],
          ],
          [skin],
          7,
        )
        if (nina || lucia) {
          const e = 0.023 + (nina ? 0 : 0.016)
          m.tube(
            [0.038, s * (width + 0.013), 0.13 - e * 0.5],
            [0.051, s * (width + 0.019), 0.13 - e * 0.5],
            nina ? 0.01 : 0.012,
            nina ? 0xfbc459 : 0x56c6be,
            7,
          )
        }
      }
      const f = s * eye,
        h = 0.151 + (lucia ? 0.003 : 0) + (hugh ? -0.002 : 0)

      const wince = hurt && fit.hurt === 'wince' && s > 0 && !bandaged
      const wink = feeling === 'laugh' || (feeling === 'wink' && s < 0)
      if (wince) {
        curve(
          f - 0.019,
          f + 0.019,
          (u) => h - 0.007 - 0.005 * u,
          (u) => h + 0.002 - 0.003 * u,
          eyes,
        )
        curve(
          f + 0.005,
          f + 0.022,
          (u) => h - 0.004 + 0.008 * u,
          (u) => h + 0.001 + 0.009 * u,
          eyes,
        )
      } else if (wink) {
        curve(
          f - 0.019,
          f + 0.019,
          (u) => h - 0.005 + 0.011 * Math.sin(u * Math.PI),
          (u) => h - 0.001 + 0.017 * Math.sin(u * Math.PI),
          eyes,
        )
      } else {
        dot(f, h, iris, iris * (specs ? 1.04 : 1.18), eyes, 0.002, 12)
        dot(f - 0.0047, h + 0.007, iris * 0.303, iris * 0.317, flash, 0.004, 7)
        if (fit.lashes) {
          const start = point(f + s * 0.004, h + iris, 0.0025)
          triangle(
            m,
            start,
            point(f + s * (iris + 0.008), h + iris - 0.002, 0.0025),
            point(f + s * (iris - 0.002), h + 0.004, 0.0025),
            eyes,
          )
        }
      }

      // Leave room for the brow to animate under the hat or dressing.
      const shape = (u: number) => {
        const bend = Math.sin(Math.PI * u)
        if (hurt)
          return (
            (bandaged ? 0.172 : low) + (bandaged ? 0.011 : ken ? 0.009 : 0.018) * (1 - u) - 0.005 * u + 0.003 * bend
          )
        if (feeling === 'grumpy') return 0.172 + 0.025 * u + 0.004 * bend
        if (feeling === 'cool') return 0.181 + 0.004 * bend
        const rise = happy
          ? hugh && s < 0
            ? 0.015
            : lucia
              ? 0.003
              : 0.006
          : feeling === 'awkward' && s < 0
            ? 0.011
            : 0
        const tilt = fit.smile === 'stern' ? 0.011 : fit.smile === 'grin' ? 0.009 : specs ? 0.003 : -0.004
        return low + rise + arch * bend + (hugh && s > 0 ? 0.009 : 0) + tilt * (u - 0.5)
      }
      const col = tint(hair, fit.silver || id === 'evie' ? 0.62 : 0.88)
      curve(
        s * (eye - 0.026),
        s * (eye + 0.026),
        shape,
        (u) => shape(u) + (bandaged ? 0.007 : brow) * (1 - 0.71 * u * u),
        col,
        0.003,
      )
      if (fit.beard) {
        const edge = s * width * 0.66
        curve(
          0,
          edge,
          () => 0.078,
          (u) => 0.081 + 0.056 * u ** 3,
          beard,
          0.002,
          9,
        )
        m.quad(
          point(edge, 0.137),
          [0.094, s * width * 0.96, 0.148],
          [0.076, s * jaw, 0.089],
          point(edge, 0.079),
          beard,
        )
      }
    }
    const [mouth, smile, opening, slope] = mouthShape(fit, feeling)
    const height = hurt
      ? whiskers
        ? 0.103
        : fit.hurt === 'gasp'
          ? 0.113
          : 0.108
      : whiskers
        ? happy
          ? 0.102
          : 0.093
        : specs
          ? 0.099
          : 0.103
    const lip = (u: number) => height + (2 * u - 1) ** 2 * smile + (u - 0.5) * slope
    const base = (u: number) => lip(u) - opening * 4 * u * (1 - u)
    curve(
      -mouth,
      mouth,
      (u) => base(u) - 0.004,
      (u) => lip(u) + 0.0045,
      ink,
      0.004,
      10,
    )
    if (opening > 0.006 && !(fit.hurt === 'gasp' && hurt))
      curve(
        -mouth * 0.86,
        mouth * 0.86,
        (u) => lip(0.07 + 0.86 * u) - Math.min(0.009, opening * 0.67) * (1 - (2 * u - 1) ** 2),
        (u) => lip(0.07 + 0.86 * u) + 0.0004,
        white,
        0.005,
        8,
      )
    if (opening > 0.017)
      curve(
        -mouth * 0.42,
        mouth * 0.42,
        (u) => base(0.5 + (u - 0.5) * 0.42) - 0.0002,
        (u) => base(0.5 + (u - 0.5) * 0.42) + 0.006 * Math.sin(u * Math.PI),
        0xd4543f,
        0.0055,
        6,
      )

    if (whiskers) {
      for (const s of [-1, 1]) {
        const height = hurt ? 0.006 : 0
        const span = fit.beard ? 0.059 : 0.052
        curve(
          0,
          s * span,
          (u) => 0.114 + height - 0.011 * u ** 2,
          (u) => 0.117 + height + (fit.stache ? 0.016 : 0.012) * Math.sin(0.35 + Math.PI * 0.86 * u),
          hair,
          0.005,
        )
        triangle(
          m,
          point(s * (span - 0.016), 0.112 + height, 0.006),
          point(s * (span + 0.009), fit.stache ? 0.098 : 0.087, 0.006),
          point(s * span, 0.117 + height, 0.006),
          hair,
        )
      }
    }
    if (specs) spectacles(m, eye, width, !!fit.roundSpecs, point)
  }
  hairAndHat(m, fit, id, width, far, bandaged)
}

function spectacles(
  m: Mesh,
  eye: number,
  width: number,
  round: boolean,
  point: (y: number, z: number, lift: number) => Point,
) {
  const frame = round ? 0x593426 : 0x303137
  const edge = round
    ? Array.from({ length: 12 }, (_, i) => [0.031 * Math.cos((i * Math.PI) / 6), 0.03 * Math.sin((i * Math.PI) / 6)])
    : [
        [0.03, 0.019],
        [0.024, 0.028],
        [-0.022, 0.028],
        [-0.031, 0.021],
        [-0.029, -0.012],
        [-0.019, -0.024],
        [0.019, -0.024],
        [0.029, -0.013],
      ]
  for (const s of [-1, 1]) {
    const ring = (y: number, z: number) => point((eye + y) * s, 0.151 + z, 0.012)
    const rim = (j: number, d: number) => ring(edge[j][0] * d, edge[j][1] * d)
    for (let j = 0; j < edge.length; j++) {
      const k = (j + 1) % edge.length
      m.quad(rim(j, 1.12), rim(k, 1.12), rim(k, 0.88), rim(j, 0.88), frame)
    }
    const hinge: Point = [0.133, s * width * 0.87, 0.164],
      arm: Point = [0.085, s * (width + 0.01), 0.167]
    m.tube(ring(0.03, 0.01), hinge, 0.0049, frame, 5)
    m.tube(hinge, arm, 0.0056, frame, 5)
    m.tube(arm, [0.012, s * (width + 0.018), 0.16], 0.0058, frame, 5)
  }
  m.tube(point(-eye + 0.03, 0.161, 0.012), point(eye - 0.03, 0.161, 0.012), 0.0049, frame, 5)
}
