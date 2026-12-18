import type { V3 } from '../../model3d'
import type { Operation } from './operation'
import { serviceSeconds } from './garages.ts'
import { deckHeight } from './camera.ts'

type Face = (points: V3[], paint: number, material?: number) => void

// Work from opposite corners of the chassis so the silhouettes read from above.
// Service time is simulation time. Pausing or losing contact also stops the tools.
export function repairCrew(s: Pick<Operation, 'jeep' | 'serviceTime' | 'dock'>, face: Face) {
  const { jeep, serviceTime: t } = s
  if (!s.dock || t <= 0 || t >= serviceSeconds || jeep.state !== 'active') return
  const a = jeep.angle
  const c = Math.cos(a),
    sn = Math.sin(a)
  const floor = deckHeight(jeep.pos) + 1.7
  for (const side of [-1, 1]) {
    const phase = t + (side === 1 ? 0.07 : 0)
    const travel = Math.min(1, phase / 0.38, (serviceSeconds - t) / 0.31)
    const reach = travel * travel * (3 - 2 * travel)
    const stride = Math.sin(phase * 28) * (1 - reach)
    const work = reach === 1
    const stroke = work ? Math.sin(phase * 19) : 0
    // +X points in toward the jeep, +Y along the fender.
    const at = (x: number, y: number, z: number): V3 => {
      const u = side * (y + 5 * reach - 5 * (1 - reach)),
        v = side * (27 - 8 * reach - x)
      return [jeep.pos.x + c * u - sn * v, jeep.pos.y + sn * u + c * v, floor + z]
    }
    function box(x: number, y: number, z: number, l: number, w: number, h: number, paint: number) {
      const ring = (z: number) => [at(x, y, z), at(x + l, y, z), at(x + l, y + w, z), at(x, y + w, z)]
      const bottom = ring(z),
        top = ring(z + h)
      face(top, paint)
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4
        face([bottom[i], bottom[j], top[j], top[i]], paint)
      }
    }
    const shoulder = 12 - 2 * reach + Math.abs(stride)
    for (const hand of [-1, 1]) {
      box(-3 + hand * stride * 2, hand * 2.5 - 1.4, 0, 5, 2.8, 3, 0x242d31)
      box(-2 + hand * stride, hand * 2.4 - 1.5, 2, 3.6, 3, 5, 0x345165)
      box(-1, hand * 4.2 - 1.7, shoulder - 3, 4.6, 3.4, 3.5, 0x3e6e7e)
      const arm = reach * (2 + hand * stroke)
      box(2, hand * 4.2 - 1.3, shoulder - 4.3, 2 + arm, 2.6, 2.8, 0xff852e)
      box(3.5 + arm, hand * 4.2 - 1.3, shoulder - 4.4, 2.2, 2.6, 3, 0x202f35)
    }
    box(-2.8, -3.8, 5, 5.7, 7.6, shoulder - 4, 0xed6929)
    box(-2.5, -3.8, shoulder + 1.1, 1.4, 7.6, 0.3, 0xffec9c)
    // Visor, hard hat with a short projecting brim and raised center ridge.
    const head = 2 * reach + 0.4 * stroke
    box(head, -2.8, shoulder, 4, 5.6, 3, 0x19313b)
    box(head + 2, -2.9, shoulder + 3, 2.5, 5.8, 0.7, 0xf49c24)
    const ring = (r: number, z: number) =>
      Array.from({ length: 8 }, (_, i) =>
        at(head + r * Math.cos((i * Math.PI) / 4), r * Math.sin((i * Math.PI) / 4), shoulder + z),
      )
    const brim = ring(3.8, 3),
      cap = ring(2.85, 5.2)
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8
      face([brim[i], brim[j], cap[j], cap[i]], 0xffb321)
    }
    face(cap, 0xffda4a)
    box(head - 2.4, -0.7, shoulder + 5.25, 5, 1.4, 0.35, 0xfff3af)
    if (!work) continue
    const tool = 4.2 + stroke
    box(5 + stroke, tool - 0.9, 7, 4, 1.8, 1.5, 0xbfc9b9)
    if (Math.sin(phase * 19) < -0.3) continue
    // A blue welding arc and short ballistic trails of hot metal.
    face([at(6, tool, 10), at(9, tool - 3, 10), at(13, tool, 10), at(9, tool + 3, 10)], 0xaffaff, 5)
    for (let i = 0; i < 7; i++) {
      const age = (phase * 6 + i * 0.37) % 1
      const spark = (f: number, y: number) =>
        at(9 - f * (3 + i * 1.1), tool + y + f * (i % 2 ? 16 : -17), 10 + f * 11 - 16 * f * f)
      face([spark(age, -1.1), spark(age, 1.1), spark(age + 0.33, 0)], i % 2 ? 0xffb33c : 0xfffaaf, 5)
    }
  }
}
