import type { Mesh } from '../geometry.ts'
import { at } from '../buildings/structure.ts'
import { stone } from '../scenery.ts'
import { randomStream } from '../valley.ts'
import { crossings, parking, widths, type XY } from './plan.ts'
import { acrossHighway, acrossStreet, fixtures, rails, segments, sample, town, nearJunction } from './roads.ts'
import { terrainHeight } from './survey.ts'

type Add = (x: number, y: number, draw: (m: Mesh) => void) => void
const white = 0xf1ead0,
  steel = 0x7f8888,
  dark = 0x354043
export function roadside(add: Add) {
  for (const { a, b } of rails) {
    add(a[0], a[1], (m) => {
      const z = terrainHeight(...a),
        h = terrainHeight(...b)
      m.material = 0
      m.box(a[0] - 0.065, a[1] - 0.065, z - 0.1, 0.13, 0.13, 0.94, steel)
      for (const [lift, c] of [
        [0.58, 0x6c7474],
        [0.71, 0xcad0c5],
      ])
        m.tube([...a, z + lift], [...b, h + lift], 0.095, c, 5)
    })
  }
  for (const { x, y, kind, side, angle } of fixtures) {
    add(x, y, (m) => {
      const z = Math.max(0, terrainHeight(x, y))
      m.material = 0
      at(m, x, y, z, angle, () => {
        if (kind === 'guide') {
          m.box(-0.044, -0.071, 0, 0.088, 0.142, 1.03, white)
          m.box(-0.05, -0.077, 0.68, 0.1, 0.154, 0.23, dark)
          m.box(-0.056, -0.055, 0.735, 0.112, 0.11, 0.12, side === 1 ? 0xf14b24 : white)
        } else if (kind === 'arrow') {
          m.box(-0.044, -0.044, 0, 0.088, 0.088, 1.6, steel)
          m.box(-0.057, -0.34, 1, 0.114, 0.68, 0.76, 0xffc331)
          for (const u of [-0.061, 0.061])
            for (const t of [-1, 1]) {
              m.quad(
                [u, 0.32 * side, 1.38 + 0.345 * t],
                [u, 0.05 * side, 1.38 + 0.345 * t],
                [u, -0.29 * side, 1.38],
                [u, -0.02 * side, 1.38],
                0x20292a,
              )
            }
        } else if (kind === 'giveWay') {
          m.box(-0.043, -0.043, 0, 0.086, 0.086, 2.3, steel)
          for (const [u, r, c] of [
            [0, 0.48, 0xd64027],
            [0.008, 0.356, white],
          ]) {
            for (const sign of [-1, 1]) {
              m.vertex([sign * (u + 0.055), -r, 2.1 + r * 0.58], c)
              m.vertex([sign * (u + 0.055), r, 2.1 + r * 0.58], c)
              m.vertex([sign * (u + 0.055), 0, 2.1 - r * 1.15], c)
            }
          }
          // A short holding line across the approaching lane, left-hand traffic.
          const line = town(x, y) ? -2.4 : 1
          for (let j = 0; j < 4; j++) m.sheet(line, -1.41 - j * 0.69, 0.061, 0.24, 0.46, white)
        } else {
          m.cone(0, 0, 0, 0.14, 0.1, 0.57, dark, 8)
          m.cone(0, 0, 0.57, 0.088, 0.05, 4.56, steel, 8)
          m.tube([0, 0, 4.95], [0, -1.04 * side, 5.24], 0.06, steel, 6)
          m.box(-0.16, -1.25 * side - 0.4, 5.19, 0.32, 0.8, 0.15, dark)
          m.box(-0.13, -1.25 * side - 0.35, 5.15, 0.26, 0.7, 0.05, white)
        }
      })
    })
  }
  // Sparse gravel and grass tufts stand just outside the wheel tracks.
  for (const s of segments) {
    if (s.kind === 'street' && s.name !== 'Snowgum Road') continue
    const rand = randomStream(Math.round(s.offset * 31 + s.a[0] * 97))
    for (let t = rand() * 5; t < s.length; t += 4 + rand() * 5) {
      const side = rand() < 0.5 ? -1 : 1
      const [x, y] = sample(s, t, side * (widths[s.kind] / 2 + 0.6 + rand() * 1.2))
      if (
        town(x, y) ||
        nearJunction(x, y, 14) ||
        crossings.some((p) => Math.abs(p.y - y) < 5 && Math.abs(p.x - x) < 46)
      )
        continue
      const seed = rand() * 1e8
      add(x, y, (m) => {
        const r = randomStream(seed),
          z = terrainHeight(x, y)
        if (z < 0) return
        for (let i = 0; i < 3; i++) {
          const u = x + r() - 0.5,
            v = y + r() - 0.5,
            h = terrainHeight(u, v)
          if (r() < 0.54) stone(m, u, v, h - 0.014, 0.052 + r() * 0.095, 0.035 + r() * 0.056, 0x94826a, r)
          else {
            // This mesh is baked in world space. The lowland grass shader
            // would mistake the elevation of the pass for blade height.
            m.material = 0
            for (let blade = 0; blade < 6; blade++) {
              const a = blade * 2.4,
                dx = 0.14 * Math.cos(a),
                dy = 0.14 * Math.sin(a)
              const c = blade % 2 ? 0xa39d46 : 0x857e35
              m.vertex([u + dy * 0.23, v - dx * 0.23, h - 0.015], c)
              m.vertex([u - dy * 0.23, v + dx * 0.23, h - 0.015], c)
              m.vertex([u + dx, v + dy, h + 0.1 + r() * 0.22], c)
            }
          }
        }
      })
    }
  }
}

// Round both ends of each block. The gutter, kerb and footway share the
// same cross sections. Lower the kerb at crossings and vehicle entrances.
export function footways(add: Add) {
  function strip(a: XY, b: XY, side: number) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      dx = (b[0] - a[0]) / l,
      dy = (b[1] - a[1]) / l
    const n = Math.ceil(l / 2)
    for (let i = 0; i < n; i++) {
      const u = (l * i) / n,
        v = (l * (i + 1)) / n
      const x = a[0] + dx * u,
        y = a[1] + dy * u
      const midX = x + (dx * (v - u)) / 2,
        midY = y + (dy * (v - u)) / 2
      const ramp =
        dx !== 0
          ? acrossStreet.some((a) => Math.abs(midX - a - 1.3) < 1.86)
          : Math.abs(x - 90) < 4 && acrossHighway.some((a) => Math.abs(midY - a - 1.3) < 1.86)
      const bay = parking.some(
        ([px, py]) => dx !== 0 && Math.abs(py - y) < 2 && Math.abs(px - midX) < 4 && (py - y) * side * dx > 0,
      )
      add(x, y, (m) => {
        m.material = 0
        at(m, x, y, 0, Math.atan2(dy, dx), () => {
          const w = v - u
          if (bay) {
            m.sheet(0, side > 0 ? -0.1 : -2.4, 0.053, w, 2.5, 0x53585a)
            m.sheet(0, side * 2.35, 0.066, w, 0.07, white)
            m.sheet(0, side > 0 ? 2.4 : -4.15, 0.064, w, 1.75, 0xb8ae99)
          } else {
            const depth =
              dx !== 0 &&
              parking.some(([px, py]) => Math.abs(py - y) < 2 && Math.abs(px - midX) < 6 && (py - y) * side > 0)
                ? 4.15
                : 2.15
            m.sheet(0, side > 0 ? 0 : -depth, 0.064, w, depth, 0xb8ae99)
            m.sheet(0, side > 0 ? 0 : -2.15, 0.065, 0.028, 2.15, 0x776f62)
            m.box(0, side > 0 ? -0.21 : 0, 0.038, w, 0.21, ramp ? 0.024 : 0.056, 0xddd3ba)
            if (ramp) m.sheet(0, side > 0 ? 0.12 : -0.52, 0.068, w, 0.4, 0xd7b068)
            m.sheet(0, side > 0 ? -0.44 : 0.21, 0.054, w, 0.23, 0x66686a)
            if (!ramp && i % 11 === 4) {
              for (let j = 0; j < 8; j++)
                m.sheet(0.15 + j * 0.073, side > 0 ? -0.42 : 0.22, 0.057, 0.045, 0.18, 0x30373b)
            }
          }
        })
      })
    }
  }
  // q is distance from the kerb towards the footpath.
  function corner(x: number, y: number, position: (t: number, q: number) => XY) {
    add(x, y, (m) => {
      m.material = 0
      for (let j = 0; j < 12; j++) {
        const a = j / 12,
          b = (j + 1) / 12
        for (const [inner, outer, z, c] of [
          [-0.44, -0.21, 0.054, 0x66686a],
          [-0.21, 0, 0.094, 0xddd3ba],
          [0, 2.15, 0.064, 0xb8ae99],
        ]) {
          m.quad(
            [...position(a, inner), z],
            [...position(b, inner), z],
            [...position(b, outer), z],
            [...position(a, outer), z],
            c,
          )
        }
      }
    })
  }
  function inside(x: number, y: number, sx: number, sy: number) {
    corner(x, y, (t, q) => [x + sx * (q + (3.6 - q) * (1 - t) ** 2), y + sy * (q + (3.6 - q) * t * t)])
  }
  const hw = widths.highway / 2,
    sw = widths.street / 2
  for (const [x0, x1] of [
    [-112, 90],
    [90, 284],
  ])
    for (const [y0, y1] of [
      [1136, 1210],
      [1210, 1320],
    ]) {
      const l = x0 + (x0 === 90 ? hw : sw),
        r = x1 - (x1 === 90 ? hw : sw),
        t = y0 + sw,
        b = y1 - sw
      for (const s of [-1, 1]) {
        const y = s > 0 ? t : b,
          x = s > 0 ? l : r
        strip([l + 3.6, y], [r - 3.6, y], s)
        strip([x, t + 3.6], [x, b - 3.6], -s)
        for (const v of [-1, 1]) inside(v > 0 ? l : r, y, v, s)
      }
    }
  // Follow the two perimeter streets around the outside of town.
  // Turn in at the highway and the two hospital entrances.
  for (const sy of [-1, 1]) {
    const y = sy < 0 ? 1136 : 1320,
      edge = y + sy * sw
    let x = -112
    for (const [cx, w] of sy < 0
      ? [
          [90, hw],
          [117, sw],
          [265, sw],
        ]
      : [[90, hw]]) {
      strip([x, edge], [cx - w - 3.6, edge], sy)
      for (const sx of [-1, 1]) inside(cx + sx * w, edge, sx, sy)
      x = cx + w + 3.6
    }
    strip([x, edge], [284, edge], sy)
    for (const sx of [-1, 1]) {
      const cx = sx < 0 ? -112 : 284
      if (sy < 0) strip([cx + sx * sw, 1136], [cx + sx * sw, 1320], -sx)
      corner(cx, y, (t, q) => [
        cx + sx * (sw + q) * Math.cos((t * Math.PI) / 2),
        y + sy * (sw + q) * Math.sin((t * Math.PI) / 2),
      ])
    }
  }
}
