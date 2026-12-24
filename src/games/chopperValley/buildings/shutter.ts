import { paneGlass } from '../finishes.ts'
import type { Mesh } from '../geometry.ts'
import type { Rect } from './interiors.ts'
import type { ServiceBay } from './inventory.ts'
import { wallSpans } from './windows.ts'

function lights(width: number, count: number, margin: number, gap: number, height: number) {
  const w = (width - 2 * margin - (count - 1) * gap) / count
  return Array.from({ length: count }, (_, i) => ({
    x: -width / 2 + margin + i * (w + gap), y: 1.58, w, d: height,
  }))
}

export const sideLights = lights(3, 2, .19, .18, .49)

// A thin shutter carries the glass midway between its two faces. On a
// moving door the top panel must come first so it also caps the cutaway.
export function shutterPanel(
  m: Mesh, x: number, y: number, z: number, w: number, h: number, paint: number,
  panes: Rect[], rail = 0, glass: number | null = paneGlass,
) {
  const high = panes[0].y + panes[0].d
  m.box(x - w / 2, y - .035, z + high, w, .07, h - high, paint)
  wallSpans(-w / 2, w / 2, rail, high, panes, (a, b, lo, height) =>
    m.box(x + a, y - .035, z + lo, b - a, .07, height, paint))
  if (glass === null) return
  const material = m.material
  m.material = glass
  for (const p of panes) {
    const a = x + p.x, b = a + p.w, low = z + p.y
    m.quad([a, y, low], [b, y, low], [b, y, low + p.d], [a, y, low + p.d], 0x365360)
  }
  m.material = material
}

// Record the full panel here. The entrance moves the glass and the
// bottom rail with it, clipping the raised section at the lintel.
export function rollerDoor(m: Mesh, bay: ServiceBay, x: number, y: number, z: number) {
  const w = bay.width, h = bay.height
  const from = m.data.length
  const rail = Math.min(.112, h)
  if (h > 2.2) shutterPanel(m, x, y, z, w, h, bay.panel, lights(w, 3, .27, .14, .62), rail)
  else if (h > rail) m.box(x-w/2,y-.035,z+rail,w,.07,h-rail,bay.panel)
  m.box(x-w/2,y-.061,z,w,.122,rail,0x716651)
  m.hinge(from, [x, y, z], 0)
}
