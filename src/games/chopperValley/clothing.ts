import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import { form, type Section } from './forms.ts'
import type { ResidentId } from './residents.ts'
import { tint, type Appearance } from './cast.ts'
import { kerchief } from './headwear.ts'
import { drawHead, type Expression } from './portraits.ts'

const navy = 0x213443,
  canvas = 0xffedb3,
  ochre = 0xc58239
const aprons = {
  june: { shop: 'bakery', cloth: 0xffedc7, braid: 0xb53723 },
  martin: { shop: 'hardware', cloth: 0xb7763f, braid: 0x513631 },
  nina: { shop: 'produce', cloth: 0x66904a, braid: 0x513631 },
}

export function clothing(
  Clothing: new () => Mesh,
  id: ResidentId | undefined,
  fit: Appearance,
  color: number,
  far: boolean,
) {
  const { skin, shirt, pants, boots, hip, chest, waist, depth, sleeve: r, style } = fit
  const jacket = fit.jacket ?? color
  const crew = style === 'dispatch' || style === 'safety' || style === 'logger' || style === 'fire'
  const heavy = style === 'trade' && waist > 0.21,
    linen = style === 'scarf',
    denim = style === 'blouse'
  const bib = style === 'cook' || (style === 'range' && id !== 'art')
  const trail = style === 'trail' || style === 'climber',
    medical = style === 'doctor' || style === 'medic'
  const vest = new Clothing(),
    boot = new Clothing(),
    hand = new Clothing()
  const belt = crew ? navy : heavy ? 0x51382c : 0x815033
  const seam = tint(jacket, 0.78),
    light = tint(jacket, 1.15)
  const belly = waist > chest * 0.92 ? depth * 1.1 : depth * 0.89
  const front = heavy ? 0.033 : linen ? 0.009 : 0.017
  const shoulder = fit.shoulder + 0.016
  const body: Section[] = [
    [0, 0, -0.088, 0.101, hip * 0.684],
    [0, 0, -0.009, 0.142, hip],
    [0.005, 0, 0.056, 0.137, hip * 0.98],
    [0.006, 0, 0.09, 0.136, hip * 0.943],
    [front * 0.55, 0, 0.137, belly * 0.95, waist],
    [front, 0, 0.208, belly, waist * 1.018],
    [0.025, 0, 0.344, depth, chest],
    [0.019, 0, 0.412, depth * 0.972, chest * 0.995],
    [0.012, 0, 0.481, depth * 0.83, shoulder],
    [0.008, 0, 0.53, fit.collar * 1.34, fit.collar * 1.68],
  ]

  const reflective = style === 'dispatch' || style === 'fire' || style === 'medic' || style === 'logger'
  const trim = style === 'fire' ? 0xe1e977 : canvas
  const waistBand = linen || crew ? seam : belt
  form(
    vest,
    body,
    (band) => {
      if (reflective && band === 4) return trim
      if (style === 'doctor' && band > 3) return 0xfff2ce
      if (style === 'fire' && (band === 3 || band === 5)) return navy
      if (style === 'cook' && band < 5 && band > 1) return shirt
      return band <= 1 ? pants : band === 2 ? waistBand : jacket
    },
    far ? 6 : 12,
  )
  // Fold each stripe onto the actual polygonal chest, including the shoulder roll.
  function fabricPoint(y: number, z: number, back = false, off = 0.0025): Point {
    const i = Math.min(
      body.length - 1,
      Math.max(
        1,
        body.findIndex((b) => b[2] >= Math.min(z, 0.53)),
      ),
    )
    const a = body[i - 1],
      b = body[i],
      t = (z - a[2]) / (b[2] - a[2])
    const edge = (q: typeof a) => {
      const u = Math.abs(y) / q[4]
      const r = q[3] * Math.min(1 - 0.26795 * u, 1.3660254 - u, 3.732 * (1 - u))
      return q[0] + (back ? -1 : 1) * (r + off)
    }
    return [edge(a) * (1 - t) + edge(b) * t, y, z]
  }
  function stripe(
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    color: number,
    back = false,
    off = 0.0025,
    mesh = vest,
  ) {
    if (y0 * y1 < 0) {
      stripe(y0, 0, z0, z1, color, back, off, mesh)
      stripe(0, y1, z0, z1, color, back, off, mesh)
      return
    }
    const ys = [z0, ...body.map((row) => row[2]).filter((z) => z > z0 && z < z1), z1]
    for (let i = 1; i < ys.length; i++) {
      const a = ys[i - 1],
        b = ys[i]
      mesh.quad(
        fabricPoint(y0, a, back, off),
        fabricPoint(y1, a, back, off),
        fabricPoint(y1, b, back, off),
        fabricPoint(y0, b, back, off),
        color,
      )
    }
  }

  const shop = id === 'nina' || id === 'martin' || id === 'june' ? aprons[id] : undefined
  const apron =
    shop && !far
      ? { shop: shop.shop, bib: new Clothing(), hat: id === 'june' ? new Clothing() : undefined }
      : undefined
  if (apron && shop) {
    if (apron.hat) kerchief(apron.hat)
    const { cloth, braid } = shop
    const panel = (a: number, b: number, z: number, top: number, color: number, lift = 0.024) =>
      stripe(a, b, z, top, color, false, lift, apron.bib)
    const w = fit.chest * 0.55
    panel(-w, w, 0.076, 0.391, cloth)
    panel(-w, w, 0.391, 0.416, braid)
    panel(-hip * 0.69, hip * 0.69, -0.042, 0.077, cloth)
    panel(-hip * 0.73, hip * 0.73, 0.068, 0.099, cloth, 0.026)
    panel(-0.083, 0.083, 0.099, 0.193, braid, 0.03)
    panel(-0.083, 0.083, 0.193, 0.209, 0xffce78, 0.03)
    for (const s of [-1, 1]) {
      panel((w - 0.027) * s, w * s, 0.416, 0.492, cloth)
      apron.bib.tube(fabricPoint((w - 0.014) * s, 0.49, false, 0.024), [-0.058, w * s, 0.524], 0.016, cloth, 5)
    }
  }
  const pack = trail ? new Clothing() : undefined
  if (pack) {
    // The pack stays inside the space used by the carrier's rear hand.
    form(
      pack,
      [
        [-0.163, 0, 0.093, 0.077, 0.126],
        [-0.169, 0, 0.16, 0.126, 0.159],
        [-0.172, 0, 0.457, 0.111, 0.171],
        [-0.153, 0, 0.527, 0.087, 0.135],
      ],
      [navy, style === 'climber' ? 0xa54e2f : 0x376979, 0xebb64b],
      6,
    )
  }
  if (!far) {
    if (!linen && !crew && !medical && style !== 'cook') {
      stripe(-0.039, 0.039, 0.049, 0.094, ochre, false, 0.009)
      stripe(-0.026, 0.026, 0.06, 0.084, belt, false, 0.012)
    }
    if (crew || linen || medical || trail || style === 'cardigan') {
      for (const side of [-1, 1]) {
        if (crew || style === 'medic')
          for (const back of [true, false]) {
            const a = id === 'ken' ? 0.091 : 0.088
            stripe(side * a, side * (a + 0.047), reflective ? 0.213 : 0.108, 0.483, trim, back, 0.01)
          }
        if (trail) {
          stripe(side * 0.088, side * 0.128, 0.177, 0.487, navy, false, 0.009)
          vest.tube(fabricPoint(side * 0.109, 0.482), [-0.049, side * 0.109, 0.524], 0.021, navy, 5)
          stripe(side * 0.085, side * 0.132, 0.353, 0.378, ochre, false, 0.012)
        }
        if (linen || style === 'safety' || style === 'cardigan' || style === 'doctor') {
          stripe(0, side * 0.029, 0.092, 0.526, style === 'doctor' ? jacket : shirt, false, 0.004)
          stripe(side * 0.028, side * 0.036, 0.092, 0.474, seam, false, 0.008)
        } else stripe(0, side * 0.008, 0.091, 0.478, navy)
      }
      if (medical) {
        for (const back of [true, false]) {
          const y = back ? 0 : -0.065,
            u = back ? 0.103 : 0.052
          const patch = (w: number, h: number, c: number, z: number) =>
            stripe(y - u * w, y + u * w, 0.344 - u * h, 0.344 + u * h, c, back, z)
          patch(1, 1, 0xfff2ce, 0.012)
          patch(0.76, 0.22, 0x18766f, 0.015)
          patch(0.22, 0.76, 0x18766f, 0.015)
        }
      }
      if (id === 'kit') {
        vest.box(0.125, -0.151, 0.267, 0.045, 0.092, 0.123, navy)
        vest.box(0.17, -0.136, 0.346, 0.007, 0.062, 0.018, 0x759895)
        vest.box(0.156, -0.141, 0.387, 0.012, 0.012, 0.061, navy)
        for (const z of [0.294, 0.311, 0.328]) vest.box(0.17, -0.14, z, 0.007, 0.07, 0.006, 0x475969)
      } else if (id === 'ken') {
        stripe(-0.071, 0.071, 0.166, 0.202, navy, true, 0.013)
        stripe(-0.055, 0.055, 0.177, 0.19, canvas, true, 0.015)
        stripe(-0.079, -0.038, 0.32, 0.369, navy, false, 0.012)
        stripe(-0.074, -0.043, 0.334, 0.342, canvas, false, 0.015)
      }
    } else {
      if (!bib) {
        stripe(-0.009, 0.009, 0.095, 0.39, seam)
        for (const z of [0.158, 0.231, 0.306, 0.377])
          stripe(-0.008, 0.008, z, z + 0.014, denim ? canvas : navy, false, 0.005)
      }
      for (const s of [-1, 1]) {
        if (heavy || (s > 0 && style !== 'waistcoat' && !bib)) {
          stripe(s * 0.045, s * (heavy ? 0.157 : 0.13), 0.256, 0.359, seam, false, 0.011)
          stripe(s * 0.05, s * (heavy ? 0.15 : 0.125), 0.262, 0.338, jacket, false, 0.014)
          stripe(s * 0.045, s * (heavy ? 0.157 : 0.13), 0.34, 0.363, light, false, 0.016)
        }
        // Open work shirt over a darker undershirt.
        const rows = [
          [style === 'waistcoat' ? 0.274 : heavy ? 0.348 : 0.383, 0.002, 0.004],
          [0.412, heavy ? 0.031 : 0.017, 0.078],
          [0.465, 0.052, 0.114],
          [0.481, 0.063, 0.102],
          [0.51, 0.069, 0.085],
          [0.529, 0.061, 0.074],
        ]
        for (let i = 1; i < rows.length; i++) {
          const [z0, y0, d0] = rows[i - 1],
            [z1, y1, d1] = rows[i]
          const at = (y: number, z: number, lift = 0.009) => fabricPoint(s * y, z, false, lift)
          vest.quad(at(0, z0), at(y0, z0), at(y1, z1), at(0, z1), shirt)
          vest.quad(at(y0, z0), at(d0, z0, 0.014), at(d1, z1, 0.014), at(y1, z1), i === 2 ? jacket : light)
        }
        if (!bib)
          vest.quad(
            fabricPoint(s * 0.061, 0.486, false, 0.014),
            fabricPoint(s * 0.088, 0.416, false, 0.027),
            fabricPoint(s * 0.13, 0.461, false, 0.021),
            fabricPoint(s * 0.083, 0.512, false, 0.012),
            light,
          )
      }
    }
    if (linen) {
      // A short silk neckerchief and the split tails of the knot.
      form(
        vest,
        [
          [0.009, 0, 0.46, 0.136, 0.151],
          [0.006, 0, 0.497, 0.136, 0.153],
          [0.006, 0, 0.553, 0.095, 0.103],
        ],
        [0xb44633, 0xe26038],
        9,
      )
      vest.tube([0.14, -0.038, 0.496], [0.181, -0.081, 0.425], 0.032, 0xe45133, 5)
      vest.tube([0.159, -0.068, 0.451], [0.198, -0.051, 0.35], 0.027, 0xee7242, 5)
    }
    if (id === 'hugh') {
      vest.box(-0.075, 0.173, 0.01, 0.141, 0.067, 0.131, 0x523630)
      vest.box(-0.087, 0.222, 0.066, 0.157, 0.025, 0.062, 0x8b5839)
      vest.box(-0.02, 0.246, 0.08, 0.018, 0.004, 0.019, ochre)
    }
    if (style === 'waistcoat') {
      for (const s of [-1, 1]) {
        const at = (y: number, z: number) => fabricPoint(s * y, z, false, 0.027)
        vest.quad(at(0, 0.444), at(0.058, 0.426), at(0.058, 0.487), at(0, 0.469), navy)
      }
      stripe(-0.014, 0.014, 0.433, 0.474, 0x384e53, false, 0.033)
    } else if (style === 'cook') {
      stripe(-0.118, 0.118, 0.095, 0.395, shirt, false, 0.019)
      stripe(-0.123, 0.123, 0.381, 0.407, navy, false, 0.021)
      for (const s of [-1, 1]) stripe(s * 0.07, s * 0.095, 0.406, 0.49, shirt, false, 0.021)
    } else if (style === 'range' && id !== 'art') {
      for (const s of [-1, 1]) {
        stripe(0, s * 0.094, 0.092, 0.371, pants, false, 0.02)
        stripe(s * 0.063, s * 0.094, 0.371, 0.494, pants, false, 0.02)
        stripe(s * 0.065, s * 0.091, 0.349, 0.374, ochre, false, 0.023)
      }
    } else if (style === 'ranger') {
      stripe(-0.14, -0.071, 0.301, 0.371, navy, false, 0.016)
      stripe(-0.129, -0.08, 0.322, 0.342, ochre, false, 0.019)
    }
  }
  // Keep the tread and toe anchors shared with the walking solver.
  form(
    boot,
    [
      [0.061, 0, 0, 0.158, 0.087],
      [0.061, 0, 0.039, 0.158, 0.087],
      [0.055, 0, 0.086, 0.146, 0.087],
      [0.014, 0, 0.126, 0.091, 0.078],
      [0.003, 0, 0.175, 0.08, 0.076],
    ],
    [0x292524, boots, boots, tint(boots, 0.81)],
    far ? 4 : 7,
  )
  if (!far) {
    form(
      hand,
      [
        [0, 0, -0.078, 0.037, 0.031],
        [0, 0, -0.018, 0.061, 0.048],
        [0, 0, 0.021, 0.046, 0.036],
        [0, 0, 0.072, 0.038, 0.03],
      ],
      [skin],
      6,
    )
    form(
      hand,
      [
        [0.06, 0, -0.026, 0.009, 0.015],
        [0.05, 0, 0.003, 0.024, 0.024],
        [0.025, 0, 0.037, 0.015, 0.018],
      ],
      [skin],
      5,
    )
  }
  const signal = new Clothing()
  if (!far) {
    form(
      signal,
      [
        [0, 0, -0.061, 0.036, 0.032],
        [0.004, 0, -0.012, 0.035, 0.05],
        [0.004, 0.001, 0.036, 0.024, 0.052],
        [0.003, 0.003, 0.055, 0.02, 0.045],
      ],
      [skin],
      8,
    )
    for (const [i, h] of [0.112, 0.121, 0.109, 0.09].entries()) {
      const y = (i - 1.5) * 0.024
      form(
        signal,
        [
          [0.002, y, 0.031, 0.018, 0.014],
          [0.002, y * 1.13, 0.07, 0.014, 0.0125],
          [0.009, y * 1.29, h - 0.007, 0.012, 0.011],
          [0.012, y * 1.3, h, 0.007, 0.006],
        ],
        [skin],
        6,
      )
    }
    form(
      signal,
      [
        [0.007, -0.026, -0.023, 0.021, 0.016],
        [0.016, -0.047, 0.004, 0.019, 0.017],
        [0.018, -0.072, 0.039, 0.013, 0.014],
        [0.02, -0.077, 0.048, 0.008, 0.008],
      ],
      [skin],
      6,
    )
  }
  function limb(rows: [number, number][], scheme: number[]) {
    const mesh = new Clothing()
    if (far) {
      const r = rows[1][1]
      form(
        mesh,
        [
          [0, 0, -0.06, r, r],
          [0, 0, 1.04, r * 0.82, r * 0.82],
        ],
        scheme,
        4,
      )
    } else
      form(
        mesh,
        rows.map(([t, r]) => [0, 0, t, r, r]),
        scheme,
        7,
      )
    return mesh
  }
  const limbColor =
    linen || style === 'waistcoat' || style === 'safety' || style === 'logger'
      ? shirt
      : style === 'doctor'
        ? 0xfff2ce
        : jacket
  const heavyBoot = heavy || crew
  const thighR = Math.min(0.121, hip * 0.5 + 0.008)
  const ankle = linen ? 0.069 : heavyBoot ? 0.082 : 0.071
  const knee = thighR * 0.8
  const folded = denim || style === 'trade' || linen || style === 'cook' || style === 'baker' || style === 'range'
  const sleeve = limb(
    [
      [-0.155, r * 0.36],
      [-0.066, r * 0.88],
      [0.115, r],
      [0.62, r * 0.904],
      [0.695, r * 0.929],
      [0.818, r * 0.91],
      [1.068, r * 0.76],
    ],
    [
      limbColor,
      limbColor,
      limbColor,
      folded ? tint(limbColor, 0.76) : limbColor,
      folded ? tint(limbColor, 1.22) : crew || medical ? trim : limbColor,
      folded ? skin : limbColor,
    ],
  )
  const cuff = limb(
    [
      [-0.072, r * 0.73],
      [0.214, r * 0.779],
      [0.79, r * 0.648],
      [0.836, folded ? r * 0.58 : 0.066],
      [1.048, folded ? r * 0.515 : 0.063],
    ],
    folded ? [skin] : [limbColor, limbColor, navy, navy],
  )
  const thigh = limb(
    [
      [-0.09, thighR * 0.78],
      [0.095, thighR],
      [0.4, thighR * 0.956],
      [0.886, knee],
      [1.053, knee * 0.952],
    ],
    [pants],
  )
  const shin = limb(
    [
      [-0.06, knee * 0.95],
      [0.28, ankle * 1.15],
      [0.7, ankle * 0.955],
      [0.76, 0.095],
      [0.888, 0.09],
      [1.07, ankle * 0.75],
    ],
    [pants, pants, heavyBoot ? belt : tint(pants, 1.16), heavyBoot ? boots : tint(pants, 1.16), boots],
  )

  const splint = limb(
    [
      [-0.06, knee * 0.95],
      [0.28, ankle * 1.15],
      [0.71, 0.071],
      [1.07, 0.061],
    ],
    [pants, pants, boots],
  )

  // A change of expression only needs a new head. Bake it on first use.
  const heads = new Map<Expression, Mesh>()
  function face(feeling: Expression) {
    if (far && feeling !== 'bandaged') feeling = 'rest'
    let head = heads.get(feeling)
    if (!head) {
      head = new Clothing()
      drawHead(head, fit, id, far, feeling)
      heads.set(feeling, head)
    }
    return head
  }
  return { face, vest, hand, boot, sleeve, cuff, thigh, shin, splint, fit, signal, apron, pack }
}
