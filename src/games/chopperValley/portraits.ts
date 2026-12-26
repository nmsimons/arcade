import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import type { Mood } from './sentiment.ts'
import type { Conversation } from './conversation.ts'
import type { Injury } from './injury.ts'
import type { ResidentId } from './residents.ts'
import { tint, type Appearance } from './cast.ts'
import { features } from './features.ts'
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

// Head shapes are drawn a little wide, then everything but the neck and the
// features is drawn in by this much. Hair, hats and headsets follow.
export const slim = 0.9
const faces = {
  heart: { jaw: 0.091, width: 0.121, chin: 0.067, eye: 0.038, arch: 0.014, brow: 0.01, low: 0.186 },
  square: { jaw: 0.13, width: 0.139, chin: 0.045, eye: 0.045, arch: 0.005, brow: 0.017, low: 0.185 },
  oval: { jaw: 0.102, width: 0.123, chin: 0.059, eye: 0.039, arch: 0.012, brow: 0.011, low: 0.188 },
  long: { jaw: 0.093, width: 0.122, chin: 0.046, eye: 0.039, arch: 0.008, brow: 0.012, low: 0.194 },
  round: { jaw: 0.105, width: 0.129, chin: 0.059, eye: 0.038, arch: 0.009, brow: 0.012, low: 0.186 },
  broad: { jaw: 0.127, width: 0.144, chin: 0.051, eye: 0.047, arch: 0.009, brow: 0.016, low: 0.188 },
  taper: { jaw: 0.086, width: 0.126, chin: 0.052, eye: 0.040, arch: 0.014, brow: 0.012, low: 0.184 },
}

export function slender(m: Mesh, draw: () => void) {
  const full = m.transform
  m.transform = ([x, y, z]) => full([x, y * slim, z])
  draw()
  m.transform = full
}

export function drawHead(m: Mesh, fit: Appearance, id: ResidentId | undefined, far: boolean, feeling: Expression) {
  const { skin, hair, collar } = fit
  const { jaw, width, chin, eye } = faces[fit.shape]
  const nina = id === 'nina',
    lucia = id === 'lucia'
  const bandaged = feeling === 'bandaged'
  const beard = fit.beard ? tint(hair, 1.12) : skin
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
  slender(m, () => {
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
      }
    }
    hairAndHat(m, fit, id, width, far, bandaged)
  })
  if (far) return
  // Decals follow the two front cheek facets. The centre seam stays
  // closed when the person is seen from the side or tips their head.
  const point = (y: number, z: number, lift = 0.0016): Point => [0.151 - (0.24 / slim) * Math.abs(y) + lift, y, z]
  // Eyes, brows and mouth keep their size. They are only a pixel or two across.
  const setting = { ...faces[fit.shape], jaw: jaw * slim, width: width * slim, eye: eye * 0.94 }
  features(m, fit, feeling, setting, point)
  if (fit.squareSpecs || fit.roundSpecs) spectacles(m, setting.eye + 0.005, setting.width, !!fit.roundSpecs, point)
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
