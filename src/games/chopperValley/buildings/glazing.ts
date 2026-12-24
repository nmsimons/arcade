import { paneGlass } from '../finishes.ts'
import type { Envelope, Pane } from './inventory.ts'

// Vite's Node-side story validator reads the window layout. Keep it
// independent of the WebGL renderer and its browser-only dependencies.
type Corner = [number, number, number]
type LeafMesh = {
  material: number
  box(x: number, y: number, z: number, w: number, d: number, h: number, paint: number): void
  quad(a: Corner, b: Corner, c: Corner, d: Corner, paint: number): void
}

// One sheet of glass between solid rails and stiles. It has to be a
// real opening when a leaf swings out over the pavement.
export function glazedLeaf(
  m: LeafMesh, x: number, y: number, z: number, w: number, d: number, h: number, paint: number,
  inset: number, bottom: number, height: number, glass: number,
) {
  const top = bottom + height
  m.box(x,y,z,w,d,bottom-z,paint)
  m.box(x,y,top,w,d,z+h-top,paint)
  for (const side of [x,x+w-inset]) m.box(side,y,bottom,inset,d,height,paint)
  const material = m.material
  const l = x+inset, r = x+w-inset, mid = y+d/2
  m.material = paneGlass
  m.quad([l,mid,bottom],[r,mid,bottom],[r,mid,top],[l,mid,top],glass)
  m.material = material
}

export const porchDoor = (use: string) =>
  ['cottage', 'bunkhouse', 'surgery', 'bakery', 'store', 'mess', 'ferryman', 'wharf'].includes(use)

// Measured in the local frame of the occupied building. A cutaway sill,
// a complete interior and the street-facing glass use the same openings.
export function riversidePanes(use: string, width: number, depth: number, rear: number, height: number) {
  const panes: Pane[] = []
  const bays = width >= 15 ? 6 : 3
  const span = Math.min(2.1, width / bays - 0.59)
  for (let i = 0; i < bays; i++) {
    const x = width * ((i + 0.5) / bays - 0.5)
    if (Math.abs(x) < span / 2 + 1.04) continue
    // A low sill at home. Borrow light above the tack hooks, storage
    // racks and coat rail wherever they occupy a veranda bay.
    const raised =
      (x < 0 && ['sawmill', 'stable', 'orchard', 'grange', 'pump'].includes(use)) ||
      (x > 0 && use === 'harvester')
    const z = raised ? 2.01 : 1
    panes.push({
      x,
      y: depth / 2,
      z,
      w: span,
      h: Math.min(raised ? .866 : 1.34, height - 1.48 - z),
      transom: use === 'surgery',
      turn: 0,
    })
  }
  for (let u = -width / 2 + 0.13; u < width / 2 - 1.58; u += 2.1) {
    if (Math.abs(u + 1 - rear) < 1.82) continue
    const x = u + 0.97
    // Clerestories keep daylight over the cabinets. The low dispatch
    // eave has no room for one behind the daily flight board.
    if (use === 'hangar' && x < 0) continue
    const high =
      ['bunkhouse', 'kiln', 'mess', 'wharf', 'surgery', 'cottage'].includes(use) ||
      (x < 0 && ['grange', 'bakery', 'harvester'].includes(use)) ||
      (x > 0 && ['packing', 'orchard', 'store'].includes(use))
    const z = high ? (use === 'bunkhouse' ? 2.22 : 2.08) : 1.14
    panes.push({
      x,
      y: -depth / 2,
      z,
      w: 1.3,
      h: high ? Math.min(0.811, height - 1.48 - z) : 1.09,
      turn: Math.PI,
    })
  }
  if (porchDoor(use)) {
    // A partition meets the middle of the hood in these two houses.
    // Give each room its own pane clear of the wall end.
    const pair = use === 'cottage' || use === 'bunkhouse'
    for (const y of pair ? [-.37, .37] : [0])
      panes.push({ x: width / 2, y, z: 1.11, w: pair ? .4 : .88, h: .91, turn: -Math.PI / 2 })
  }
  if (use === 'sawmill') {
    // The four high windows alongside the loading gantry belong to the
    // mill wall, so they cut away with the hall and light the sorting floor.
    for (let i = 0; i < 4; i++)
      panes.push({ x: width / 2, y: -depth / 2 + 1.38 + i * 1.28, z: 3.44, w: 1.1, h: 1.22, turn: -Math.PI / 2 })
    for (const side of [-1, 1])
      for (let u = -7; u < 8; u += 3)
        panes.push({
          x: u + 1.05,
          y: (side * depth) / 2,
          z: 3.36,
          w: 2.1,
          h: 1.42,
          turn: side < 0 ? Math.PI : 0,
        })
  }
  return panes
}

export function outpostPanes({ width, depth, use }: Envelope) {
  // Cabins and hangars already have glazing in the building kit.
  if (!use || !['watch', 'hoist', 'freight', 'signal', 'tower', 'rescue'].includes(use)) return
  const panes: Pane[] = []
  const end = (x: number, z: number, w: number, h: number, rear = false) =>
    panes.push({ x, y: rear ? -depth / 2 : depth / 2, z, w, h, turn: rear ? Math.PI : 0 })
  for (const s of [-1, 1]) {
    const flank = (y: number, z: number, w: number, h: number) =>
      panes.push({ x: (s * width) / 2, y, z, w, h, turn: (-s * Math.PI) / 2 })
    if (use === 'watch' || use === 'hoist') {
      const watch = use === 'watch'
      const z = watch ? 0.99 : 1.44
      const h = watch ? 1.48 : 1.72
      flank(0, z, depth - 0.44, h)
      for (const rear of [false, true]) end(s * (watch ? 1.39 : 1.76), z, watch ? 1.32 : 1.65, h, rear)
    } else if (use === 'tower') {
      for (const y of [-2.25, -0.75, 0.75, 2.25]) flank(y, 0.94, 1.36, 1.56)
      for (const x of [1.13, 2.25])
        for (const rear of [true, false]) end(s * x, 0.94, x < 2 ? 0.58 : 1.36, 1.56, rear)
    } else if (use === 'rescue') {
      for (let i = -8; i <= 8; i += 2) {
        flank(i, 1.8, 1.82, 1.32)
        if (s > 0 && Math.abs(i) >= 4 && i !== 6) end(i, 1.8, 1.82, 1.32)
        if (s < 0 && i) end(i, 1.8, 1.82, 1.32, true)
        // The upper band continues across the shutter and both entrances.
        flank(i, 5.2, 1.82, 1.32)
        end(i, 5.2, 1.82, 1.32, s < 0)
      }
    } else if (use === 'freight') {
      for (const y of [-3.61, 0, 3.61]) {
        const rack = s > 0 || y === 0
        flank(y, rack ? 2.061 : 1.18, 2.86, rack ? 0.98 : 1.36)
      }
      for (const x of [3, 6]) end(x * s, 2.35, 2.18, 0.96, true)
    } else if (use === 'signal') {
      flank(0, 1.02, s > 0 ? 1.58 : 4.68, 1.31)
      end(2.32 * s, 1.02, 2.46, 1.31)
    }
  }
  if (use === 'freight') for (const x of [4.4, 7.11]) end(x, 1.23, 2.19, 1.3)
  // The airfield's full-height posts already divide the long window bands.
  if (use === 'tower' || use === 'rescue') for (const pane of panes) pane.mullion = false
  return panes
}
