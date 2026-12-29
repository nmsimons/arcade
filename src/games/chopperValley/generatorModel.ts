import { sweep } from './cord.ts'
import type { Flight } from './flight.ts'
import type { LiveMesh } from './geometry.ts'
import { footbridge, timberMark } from './footbridge.ts'
import { eyeHeight, hookHeight, type Cargo } from './tether.ts'

// Eight half-metre planks laid on edge, four per bundle. They travel in
// the same lifting cage as the generator, with the same eye and bridle.
function decking(m: LiveMesh) {
  const w = footbridge.w
  for (const side of [-1, 1]) {
    const y = side * .35
    for (const x of [-.77, .77]) m.box(x - .09, y - .29, .32, .18, .58, .17, 0x93532f)
    for (let i = 0; i < 4; i++) {
      m.box(-w, y - .255 + i * .13, .49, w * 2, .12, .5, [0xe4a457, 0xffce7d, 0xd88b44, 0xf0b263][i])
    }
    for (const x of [-.77, .77]) {
      m.box(x - .055, y - .266, .45, .11, .532, .56, timberMark)
      m.box(x - .06, y - .11, 1.01, .12, .14, .03, 0x32464d)
    }
    m.box(-1.13, side * .69 - .05, 1.41, 2.26, .1, .12, 0x364146)
    m.box(side * 1.08 - .05, -.7, 1.42, .1, 1.4, .12, 0x48575c)
  }
}

export function drawGenerator(m: LiveMesh, f: Flight, q: Cargo) {
  m.material = 5
  m.transform = (p) => p
  const iron = 0x263337, steel = 0x8c9995, old = q.lift === 'return'
  const line = q.line ?? q.crewLine ?? f.pilot.rappel?.tether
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
  const start = m.length
  m.transform = ([x, y, z]) => [q.x + x, q.y + y, q.z + z]
  m.box(-1.2, -0.8, 0.13, 2.4, 1.6, 0.19, iron)
  if (q.lift === 'deck' || q.lift === 'timber') decking(m)
  else {
    m.box(-1.1, -0.7, 0.32, 2.2, 1.4, 1.1, old ? 0xb7772e : 0xffb722)
    m.box(-1.14, -0.74, 1.42, 2.28, 1.48, 0.1, old ? 0xca9247 : 0xffd15c)
    if (old) m.box(.18, -.75, 1.52, .34, 1.5, .025, 0xda3020)
    for (const s of [-1, 1]) {
      m.box(s * 1.1 - 0.02, -0.56, 0.47, 0.04, 1.12, 0.8, iron)
      for (let i = 0; i < 6; i++) m.box(s * 1.13 - 0.02, -0.54, 0.52 + i * 0.13, 0.04, 1.08, 0.025, steel)
      m.box(-0.84, s * 0.7 - 0.02, 0.52, 0.61, 0.04, 0.63, iron)
      m.box(0.14, s * 0.71 - 0.02, 0.79, 0.59, 0.04, 0.21, 0xfff5d7)
      if (old) m.box(.18, s * .742 - .016, .52, .34, .032, 1.02, 0xda3020)
    }
  }
  for (const s of [-1, 1]) {
    m.box(-1.2, s * 0.6 - 0.09, 0, 2.4, 0.18, 0.14, iron)
    for (const t of [-1, 1]) {
      m.box(s * 1.09 - 0.055, t * 0.7 - 0.055, 0.3, 0.11, 0.11, 1.25, iron)
      m.box(s * 0.53 - 0.13, t * 0.8 - 0.02, 0.16, 0.26, 0.04, 0.12, steel)
      m.tube([s * 1.08, t * 0.7, 1.54], [0, 0, eyeHeight], 0.036, iron, 5)
    }
  }
  m.cone(0, 0, eyeHeight - 0.09, 0.14, 0.09, 0.18, q.line ? 0x79efad : 0xf3521e)
  m.markSubject(q, start)
  m.transform = (p) => p
  m.material = 0
}
