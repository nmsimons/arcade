import type { Flight } from './flight.ts'
import type { Mesh } from './geometry.ts'
import type { View } from './view.ts'
import { ease } from './gait.ts'
import { terrainHeight } from './relief.ts'
import { inFrame, localScale } from './visibility.ts'

// A soft surface on the high walking benches. Bare vertical granite,
// including the climbing holds, cannot collect loose powder.
export function powder(x: number, y: number, z: number) {
  if (z <= 103 || Math.abs(z - terrainHeight(x, y)) > .035) return 0
  const dx = terrainHeight(x + .24, y) - terrainHeight(x - .24, y)
  const dy = terrainHeight(x, y + .24) - terrainHeight(x, y - .24)
  return ease((z - 103) / 20) * ease((.26 - Math.hypot(dx, dy)) / .11)
}

type Print = { x: number; y: number; z: number; time: number; depth: number; vertices: number[] }
const life = 34, capacity = 144

// Follow the planted sole. Project each corner of the heel and the
// tapered toe onto the same triangles that support the walker.
function imprint(x: number, y: number, z: number, yaw: number, time: number, depth: number): Print {
  const c = Math.cos(yaw), s = Math.sin(yaw), vertices: number[] = []
  function point(a: number, b: number, color: number) {
    const u = x + a * c - b * s, v = y + a * s + b * c
    vertices.push(u, v, terrainHeight(u, v) + .009, color)
  }
  function tread(back: number, front: number, heel: number, toe: number) {
    point(back, -heel, 0x70859b)
    point(front, -toe, 0x405673)
    point(front, toe, 0x405673)
    point(front, toe, 0x405673)
    point(back, heel, 0x70859b)
    point(back, -heel, 0x70859b)
  }
  tread(-.091, .012, .056, .071)
  tread(.044, .172, .079, .076)
  tread(.172, .216, .076, .04)
  return { x, y, z, time, depth, vertices }
}

// Keep tracks local to the renderer like the other transient scenery.
// No changes to the walker, the simulation clock or a saved flight.
export function bootTrail(m: Mesh) {
  const prints: Print[] = []
  const last: (Print | undefined)[] = []
  let previous: Flight | undefined
  let time = 0
  return (f: Flight, v: View) => {
    const p = f.pilot
    if (f !== previous || f.time < time) {
      previous = f
      prints.length = last.length = 0
    }
    time = f.time
    if (f.region) return
    if (p.mode === 'walking' && p.travel.mode === 'ground' && p.z > 102) {
      for (const foot of p.feet) {
        if (foot.start || foot.lift > .01) continue
        const { x, y, z, yaw } = foot
        const i = foot.side > 0 ? 1 : 0
        const old = last[i]
        if (old && (x - old.x) ** 2 + (y - old.y) ** 2 < .07 ** 2) continue
        const depth = powder(x, y, z)
        if (!depth) continue
        const mark = imprint(x, y, z, yaw, f.time, depth)
        last[i] = mark
        prints.push(mark)
      }
    }
    while (prints.length && (prints.length > capacity || time - prints[0].time >= life)) prints.shift()
    for (let i = 0; i < prints.length; i++) {
      const mark = prints[i]
      const { x, y, z, depth, vertices } = mark
      if (!inFrame(v, x, y, z, .32)) continue
      const size = m.pixelsPerMetre * localScale(v, x, y, z)
      const fade = ease((life - time + mark.time) / 8) * ease((capacity - prints.length + i) / 16)
      const strength = depth * fade * ease((size - 5) / 13)
      if (strength < .01) continue
      for (let j = 0; j < vertices.length; j += 4)
        m.write(vertices[j], vertices[j + 1], vertices[j + 2], vertices[j + 3], 7 + .39 * strength)
    }
  }
}
