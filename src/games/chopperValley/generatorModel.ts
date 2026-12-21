import { sweep } from './cord.ts'
import type { Flight, Point } from './flight.ts'
import type { Mesh } from './geometry.ts'
import { dropRadius, eyeHeight, hookHeight, type Cargo } from './tether.ts'

export function drawGenerator(m: Mesh, f: Flight, q: Cargo) {
  m.material = 5
  m.transform = (p) => p
  if (!q.delivered) {
    const point = (i: number, r: number): Point => [
      q.to.x + r * Math.cos(i * Math.PI / 24),
      q.to.y + r * Math.sin(i * Math.PI / 24), q.to.z + 0.065,
    ]
    for (let i = 0; i < 48; i++) {
      if (i % 3 === 2) continue
      m.quad(point(i, dropRadius), point(i + 1, dropRadius),
        point(i + 1, dropRadius - 0.3), point(i, dropRadius - 0.3), 0xffd258)
    }
  }
  const iron = 0x263337, steel = 0x8c9995, paint = 0xffb722
  const line = q.line ?? f.pilot.rappel?.tether
  if (line) {
    m.tube([f.x, f.y, f.z + 0.94], [f.x, f.y, f.z + hookHeight], 0.11, iron)
    sweep(m, line, Math.max(0.033, Math.min(0.14, 0.94 / m.pixelsPerMetre)), 0xff7026)
    if (!q.line) {
      const [x, y, z] = line.p[line.n]
      m.cone(x, y, z, 0.12, 0.08, 0.26, iron)
      m.tube([x, y, z], [x, y, z - 0.13], 0.047, steel)
      m.tube([x, y, z - 0.13], [x + 0.1, y, z - 0.08], 0.047, steel)
    }
  }
  // Skid frame, fork pockets, vented engine cover and lifting bridle.
  m.transform = ([x, y, z]) => [q.x + x, q.y + y, q.z + z]
  m.box(-1.2, -0.8, 0.13, 2.4, 1.6, 0.19, iron)
  m.box(-1.1, -0.7, 0.32, 2.2, 1.4, 1.1, paint)
  m.box(-1.14, -0.74, 1.42, 2.28, 1.48, 0.1, 0xffd15c)
  for (const s of [-1, 1]) {
    m.box(-1.2, s * 0.6 - 0.09, 0, 2.4, 0.18, 0.14, iron)
    m.box(s * 1.1 - 0.02, -0.56, 0.47, 0.04, 1.12, 0.8, iron)
    for (let i = 0; i < 6; i++) m.box(s * 1.13 - 0.02, -0.54, 0.52 + i * 0.13, 0.04, 1.08, 0.025, steel)
    m.box(-0.84, s * 0.7 - 0.02, 0.52, 0.61, 0.04, 0.63, iron)
    m.box(0.14, s * 0.71 - 0.02, 0.79, 0.59, 0.04, 0.21, 0xfff5d7)
    for (const t of [-1, 1]) {
      m.box(s * 1.09 - 0.055, t * 0.7 - 0.055, 0.3, 0.11, 0.11, 1.25, iron)
      m.box(s * 0.53 - 0.13, t * 0.8 - 0.02, 0.16, 0.26, 0.04, 0.12, steel)
      m.tube([s * 1.08, t * 0.7, 1.54], [0, 0, eyeHeight], 0.036, iron, 5)
    }
  }
  m.cone(0, 0, eyeHeight - 0.09, 0.14, 0.09, 0.18, q.line ? 0x79efad : 0xf3521e)
  m.transform = (p) => p
  m.material = 0
}
