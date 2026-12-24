import { Mesh, type LiveMesh, type OverhangGroup } from '../geometry.ts'
import { overhangPart, type Part } from '../foreground.ts'
import type { Point } from '../flight.ts'
import { ease } from '../gait.ts'
import { at, local } from './axes.ts'
import { buildings, type Lot } from './inventory.ts'
import type { Floor, Portal } from './interiors.ts'
import { interiorMesh, jambInset, sill, type DoorHead } from './rooms.ts'
import { drawPanel, partitions } from './privacy.ts'
import { paneGlass, swingingGlass } from '../finishes.ts'
import { indoorLight } from './windowLights.ts'

export type Entrance = { from: number; to: number; pivot: Point; turn: number }
// A night facade also supplies the ground-floor lighting for its open doors.
export type Facade = (mesh: Mesh, lot: Lot) => number | void

// Each panel owns the vertices of its paint, glass, mouldings and handle.
// Store their offsets from the actual hinge so the first moving frame
// coincides with the last closed one, even on a reversed street frontage.
function panel(source: Mesh, e: Entrance, index: number) {
  const { pivot: [x, y, z], turn } = e
  const data = source.data.slice(e.from, e.to)
  let height = 0
  for (let i = 0; i < data.length; i += 5) {
    data[i] -= x
    data[i + 1] -= y
    data[i + 2] -= z
    height = Math.max(height, data[i + 2])
  }
  return { index, x, y, z, turn, height, data }
}

type Box = { lo: Point; hi: Point }
type Polygon = Point[]

// Split a triangle at the planes of a doorway. The outside fragments
// retain the wall's winding and colour. The remaining polygon is the
// part inside the box, also used to fit plaster within the outer shell.
function clip(poly: Polygon, { lo, hi }: Box, outside?: Polygon[]) {
  for (let k = 0; k < 3 && poly.length; k++) {
    if (poly.every(p => p[k] <= lo[k]) || poly.every(p => p[k] >= hi[k])) {
      outside?.push(poly)
      return []
    }
  }
  for (let k = 0; k < 3 && poly.length; k++) {
    for (const edge of [lo[k], hi[k]]) {
      const sign = edge === lo[k] ? 1 : -1
      if (poly.every(p => sign * (p[k] - edge) >= 0)) continue
      const keep: Polygon = [], discard: Polygon = []
      let a = poly[poly.length - 1]
      for (const b of poly) {
        const da = sign * (a[k] - edge), db = sign * (b[k] - edge)
        if (da * db < 0) {
          const t = da / (da - db)
          const p: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
          p[k] = edge
          keep.push(p)
          discard.push(p)
        }
        if (db >= 0) keep.push(b)
        if (db <= 0) discard.push(b)
        a = b
      }
      if (discard.length >= 3) outside?.push(discard)
      poly = keep
    }
  }
  return poly
}

function emit(m: Mesh, poly: Polygon, paint: number, material: number) {
  m.material = material
  for (let j = 2; j < poly.length; j++) {
    m.vertex(poly[0], paint)
    m.vertex(poly[j - 1], paint)
    m.vertex(poly[j], paint)
  }
}

// Bake only the building in use. The distant tile keeps its inexpensive
// solid shell. On approach open the wall, frame backing and stone plinth
// at the surveyed thresholds and put the furnished ground floor behind them.
export function enterable(lot: Lot, floor: Floor, facade: Facade) {
  const source = new Mesh()
  const lighting = facade(source, lot) ?? indoorLight
  const leaves = []
  const heads = new Map<Portal, DoorHead>()
  const skip = new Map<number, number>()
  for (const e of source.entrances ?? []) {
    const p = local(lot, e.pivot[0], e.pivot[1])
    if (Math.abs(e.pivot[2] - lot.z) > .1) continue
    const i = floor.doors.findIndex(d => d.outside && Math.abs(d.y - p.y) < .35 &&
      (e.turn ? Math.abs(Math.abs(d.x - p.x) - d.width / 2) < .01
        : d.y > 0 && d.x === floor.shutter?.x && Math.abs(d.x - p.x) < .01))
    if (i < 0) continue
    const leaf = panel(source, e, i)
    leaves.push(leaf)
    const door = floor.doors[i]
    heads.set(door, { height: leaf.z + leaf.height - lot.z, offset: p.y - door.y })
    skip.set(e.from, e.to)
  }

  const mesh = new Mesh()
  for (const { from, to } of source.overhangs ?? []) skip.set(from, to)
  const ceiling = Math.min(floor.height - .05, (lot.envelope?.eaves ?? Infinity) - (floor.veranda ? 1.08 : .05))
  const rooms: Box[] = floor.slabs.map((r, i) => ({
    lo: [r.x - r.w / 2 + .006, r.y - r.d / 2 + .006, sill - .01],
    hi: [r.x + r.w / 2 - .006, r.y + r.d / 2 - .006, i ? Math.min(3.15, ceiling) : ceiling],
  }))
  // The farmhouse kitchen and the lodge vestibule share a wall with
  // the main slab. Cut across the seam to leave the connecting hall open.
  const cuts = rooms.map(({ lo, hi }, i) => {
    const start: Point = [...lo]
    if (i) start[floor.slabs[i].x > 0 ? 0 : 1] -= .03
    return { lo: start, hi }
  })
  for (const [d, { height: head }] of heads) {
    cuts.push({ lo: [d.x - d.width / 2, d.y - .3, sill], hi: [d.x + d.width / 2, d.y + .3, head] })
  }
  at(mesh, lot.x, lot.y, lot.z, lot.turn, () => {
    const data = source.data
    const windows = new Map(source.recesses?.map(({ from, to }) => [from, to]))
    function point(k: number): Point {
      const p = local(lot, data[k], data[k + 1])
      return [p.x, p.y, data[k + 2] - lot.z]
    }
    for (let i = 0; i < data.length;) {
      const end = skip.get(i)
      if (end) {
        i = end
        continue
      }
      // The glass and returns are already fitted to the opening. Cutting
      // them back to the room boundary would remove the recessed pane.
      const windowEnd = windows.get(i)
      if (windowEnd) {
        for (; i < windowEnd; i++) mesh.data.push(data[i])
        continue
      }
      let fragments = [[point(i), point(i + 5), point(i + 10)]]
      for (const box of cuts) {
        const remaining: Polygon[] = []
        for (const poly of fragments) clip(poly, box, remaining)
        fragments = remaining
      }
      for (const poly of fragments) emit(mesh, poly, data[i + 3], data[i + 4])
      i += 15
    }
    const room = interiorMesh(floor, false, { heads })
    for (const leaf of partitions(floor)) drawPanel(room, leaf, false)
    const lining = 8 + lighting
    const v = room.data
    const inside = (k: number): Point => [v[k], v[k + 1], v[k + 2] + sill]
    for (let i = 0; i < v.length; i += 15) {
      const tri = [inside(i), inside(i + 5), inside(i + 10)]
      for (const box of rooms) emit(mesh, clip(tri, box), v[i + 3], lining)
    }
    // Looking in from a low doorstep can expose the back of the roof
    // above the plaster. Close the ceiling of each occupied slab.
    mesh.material = lining
    for (const {lo,hi} of rooms) {
      mesh.sheet(lo[0],lo[1],hi[2]-.008,hi[0]-lo[0],hi[1]-lo[1],0xbfb49c)
    }
    // Return the lining over the thickness of the wall to the doorstop.
    mesh.material = 8
    for (const [d, { height: head }] of heads) {
      const start = d.x - d.width / 2, face = d.y > 0 ? d.y - .02 : d.y - .11
      const paint = buildings[lot.id].trim
      for (const x of [start, start + d.width - jambInset])
        mesh.box(x, face, sill, jambInset, .13, head - sill, paint)
      mesh.box(start, face, head, d.width, .13, .035, paint)
      mesh.sheet(start, face, sill + .022, d.width, .13, 0x936543)
    }
  })
  mesh.parts.length = 0
  mesh.part(0, lot)
  // Keep the original world vertices, including paint and trim. Gather
  // each awning or post into one range, matching the closed building.
  const canopies: Partial<Record<OverhangGroup, Part>> = {}
  const covers = source.overhangs ?? []
  for (const group of new Set(covers.map(cover => cover.group))) {
    const start = mesh.data.length
    for (const cover of covers) {
      if (cover.group !== group) continue
      for (let i = cover.from; i < cover.to; i++) mesh.data.push(source.data[i])
    }
    const part = overhangPart(lot, group, start, mesh.data.length)
    mesh.parts.push(part)
    canopies[group] = part
  }
  return { mesh, leaves, canopies, heads }
}

export function drawLeaves(m: LiveMesh, house: ReturnType<typeof enterable>, amounts: Map<number, number>, cut: boolean, floorZ: number, inside = false) {
  for (const { data, index, turn, height, x, y, z } of house.leaves) {
    const opening = amounts.get(index) ?? 0
    const phase = ease(Math.abs(opening))
    const angle = turn * Math.sign(opening) * phase * Math.PI / 2
    const c = Math.cos(angle), s = Math.sin(angle)
    const base = turn ? z : z + height * phase
    const cap = cut ? floorZ + .72 : z + height
    if (base >= cap) continue
    for (let i = 0; i < data.length; i += 15) {
      // The upper face of the panel caps the low cutaway. Glazing and
      // handles above the cut, or rolled behind the lintel, disappear.
      if (base + height > cap && i >= 30 && base + Math.min(data[i + 2], data[i + 7], data[i + 12]) >= cap) continue
      for (let j = i; j < i + 15; j += 5) {
        const u = data[j], v = data[j + 1]
        const h = Math.min(cap, base + data[j + 2])
        // Once the pane leaves the wall, the world behind it can be the
        // pavement, a passer-by or the open room. Blend with that depth.
        const kind = data[j + 4]
        const glass = (inside || phase > 0) && Math.floor(kind) === paneGlass
        m.write(x + u * c - v * s, y + u * s + v * c, cut ? Math.max(floorZ, h) : h,
          data[j + 3], glass ? swingingGlass : kind)
      }
    }
  }
}
