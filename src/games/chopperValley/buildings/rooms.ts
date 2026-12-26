import { timberInterior, ageFittings } from './timber.ts'
import { wallArt } from './wallArt.ts'
import { pendants, type StoreyLight } from './roomDetails.ts'
import { displayStock } from '../shopWindows.ts'
import { Mesh } from '../geometry.ts'
import { at, beam, cream, glass, steel } from './structure.ts'
import { buildings, bays, door, outerWallThickness, palette, type Pane } from './inventory.ts'
import { bayCentres, buildingMesh } from './models.ts'
import { stairCount, type Floor, type Portal, type Room, type Rect, type Wall } from './interiors.ts'
import { furnish } from './furniture.ts'
import { sortingFloor } from './millFixtures.ts'
import { shutterPanel, sideLights } from './shutter.ts'
import { glassDepth, wallSpans, windowBars } from './windows.ts'

// Wrap the wall end past the 18 mm skirting and cap. Flush inner faces
// let the plaster sparkle through the timber when the camera moves.
export const jambInset = 0.024
export const sill = 0.075
const jambWidth = 0.068
const trim = 0.018

// The survey supplies centre lines for collision. Cut the visible lengths
// separately for the plaster and the wider skirting and cap.
export function wallRuns(f: Floor, overhang: number) {
  return f.walls.map((r) => {
    const { side, outer } = r
    const axis = side ? r.x : r.y
    const middle = side ? r.y : r.x
    const half = (side ? r.d : r.w) / 2
    function end(sign: number) {
      const tip = middle + sign * half
      for (const door of f.doors) {
        const along = (side ? door.y : door.x) - tip
        const across = (side ? door.x : door.y) - axis
        if (side === door.side) {
          if (Math.abs(across) < 0.001 && Math.abs(along * sign - door.width / 2) < 0.001)
            return tip - sign * jambWidth
        } else if (Math.abs(along) < 0.001 && Math.abs(across) <= door.width / 2) {
          // A partition can end just inside a wide entrance.
          return tip - sign * 0.13
        }
      }
      for (const other of f.walls) {
        if (other.side === side) continue
        const centre = side ? other.y : other.x
        const width = (side ? other.d : other.w) / 2
        if (Math.abs(tip - centre) > width + trim) continue
        const inset = (side ? other.w : other.d) / 2 - Math.abs(axis - (side ? other.x : other.y))
        if (inset < -0.001) continue
        // At an elbow one wall owns the whole corner. At a T the
        // continuous wall always runs through, even at a stairwell.
        const through = inset < 0.001 && (outer !== other.outer ? outer : !side)
        return centre + sign * (through ? 1 : -1) * (width + overhang)
      }
      return tip + sign * overhang
    }
    const start = end(-1), length = end(1) - start
    const x = side ? axis - r.w / 2 - overhang : start
    const y = side ? start : axis - r.d / 2 - overhang
    return { x, y, w: side ? r.w + 2 * overhang : length, d: side ? length : r.d + 2 * overhang, side, outer }
  })
}

function plaster(m: Mesh, r: Wall, h: number, openings: Rect[] = []) {
  const { x, y, w, d, side } = r
  const color = r.outer ? 0xe9dfc7 : 0xf8efda
  const lo = side ? y : x
  const hi = lo + (side ? d : w)
  wallSpans(lo, hi, .127, h - .06, openings, (start, end, z, height) => {
    if (side) m.box(x, start, z, w, end - start, height, color)
    else m.box(start, y, z, end - start, d, height, color)
  })
}

function floorFinish(m: Mesh, r: Rect, kind: Room['finish'], z: number) {
  const left = r.x - r.w / 2,
    back = r.y - r.d / 2
  if (kind === 'straw') {
    m.sheet(left, back, z, r.w, r.d, 0xcfab66)
    return
  }
  const tile = kind === 'tile',
    concrete = kind === 'concrete'
  const paint = tile ? 0xc8d9d1 : concrete ? 0xaba99e : 0xc99260
  const material = m.material
  if (!tile && !concrete && material > 8) m.material += 32
  m.sheet(left, back, z, r.w, r.d, paint)
  // The cutaway is viewed through the roof. Group boards by value so
  // furniture, stairs and walkable gaps read first at that distance.
  if (!tile && !concrete) {
    for (let i = 0; i < r.d / 0.41; i++) {
      const depth = Math.min(0.41, r.d - i * 0.41)
      if (i % 3 !== 1) m.sheet(left, back + i * 0.41, z + 0.002, r.w, depth, i % 3 ? 0xc38d5d : 0xd29968)
    }
  } else {
    const size = tile ? 1.16 : 3.8
    for (let y = back + size; y < back + r.d - 0.025; y += size)
      m.sheet(left, y, z + 0.002, r.w, 0.024, paint - 0x111112)
    for (let x = left + size; x < left + r.w - 0.025; x += size)
      m.sheet(x, back, z + 0.002, 0.024, r.d, paint - 0x111112)
  }
  m.material = material
}

function flight(m: Mesh, r: Rect, h: number, down: boolean) {
  const n = stairCount(h),
    run = r.d / n
  const y = r.d / 2,
    x = r.x - r.w / 2
  at(m, 0, 0, down ? -h : 0, 0, () => {
    for (let i = 0; i < n; i++) {
      const front = y - i * run,
        z = (h * (i + 1)) / n
      m.box(x, front - run, z - h / n - 0.025, r.w, run, h / n + 0.025, i % 2 ? 0xb78652 : 0xc5935e)
      m.box(x, front - 0.036, z, r.w, 0.036, 0.014, 0xf7d893)
    }
    for (const side of [-1, 1]) {
      const u = r.x + side * (r.w / 2 - 0.05)
      for (let i = 0; i <= n; i += 3)
        m.box(u - 0.029, y - i * run - 0.029, (h * i) / n, 0.058, 0.058, 0.96, steel)
      beam(m, [u, y, 0.96], [u, -y, h + 0.96], 0.052, steel)
    }
  })
}

// On the highest landing the foot of the stair is an open drop.
// Leave this same end clear on intermediate floors for the next flight.
function landingRail(m: Mesh, stair: Rect) {
  const span = stair.w - 0.08
  const y = stair.d / 2 - 0.044
  for (const x of [stair.x - span / 2, stair.x, stair.x + span / 2])
    m.box(x - 0.031, y - 0.031, 0, 0.062, 0.062, 0.99, steel)
  m.box(stair.x - stair.w / 2, y - 0.021, 0.47, stair.w, 0.042, 0.044, steel)
  m.box(stair.x - stair.w / 2, y - 0.045, 0.986, stair.w, 0.09, 0.068, palette.larch)
}

const backdrop = 0x112022
export const roomBackdrop = [(backdrop >> 16) / 255, ((backdrop >> 8) & 255) / 255, (backdrop & 255) / 255] as const

// In the isolated game view the stairs descend into the floor below.
// Keep the treads visible through the opening, but mask the part that
// would otherwise protrude outside the cutaway when the camera turns.
// These four unlit faces share the room draw call and its clear colour.
export function maskStairwell(m: Mesh, f: Floor) {
  if (!f.level || !f.stair) return
  const { w, d } = f.slabs[0]
  const x = w / 2 + 0.04, y = d / 2 + 0.04
  const corners = [[-x, -y], [x, -y], [x, y], [-x, y]]
  const material = m.material
  m.material = 28
  for (let i = 0; i < 4; i++) {
    const [a, b] = corners[i], [c, e] = corners[(i + 1) % 4]
    m.quad([a, b, -f.height], [c, e, -f.height], [c, e, 0], [a, b, 0], backdrop)
  }
  m.material = material
}

// Height above the lot and signed distance from the surveyed wall to
// the closed panel in local coordinates.
export type DoorHead = { height: number; offset: number }

type RoomOptions = {
  showAbove?: boolean
  heads?: Map<Portal, DoorHead>
  inspection?: StoreyLight
}

// Local z=0 is the finished floor. The overhead cutaway, the view through
// the door and an eye inside share each wall segment, opening and prop.
export function interiorMesh(f: Floor, cut = true, options: RoomOptions = {}) {
  const { showAbove = true, heads, inspection: inside } = options
  const m = new Mesh(),
    b = { ...buildings[f.id], width: f.slabs[0].w, depth: f.slabs[0].d },
    step = f.stair
  m.material = inside?.material ?? 8
  m.boxUndersides = !cut
  const h = cut ? 0.72 : inside ? f.height : f.height - 0.13
  const abandoned = f.use === 'railway' || f.use === 'baths'
  const primary = f.rooms.find(r => r.w === b.width && r.d === b.depth)
  const finish = primary?.finish ?? (b.bay && !f.veranda ? 'concrete' :
    ['hospital', 'ward', 'surgery'].includes(f.id) ? 'tile' : 'wood')
  for (const r of f.slabs) {
    if (step && r === f.slabs[0] && f.level) {
      const left = step.x - step.w / 2
      const end = step.x + step.w / 2
      // Line the stairwell down to the lower treads. The narrow ledge
      // between the outside wall and the stringer is part of this slab.
      const ledge = left + r.w / 2
      m.box(-r.w / 2, -step.d / 2, -f.height, ledge, step.d, f.height, palette.cedar)
      m.box(end, -step.d / 2, -f.height, 0.075, step.d, f.height - 0.012, palette.cedar)
      m.box(left, step.d / 2, -f.height, step.w, 0.075, f.height - 0.012, palette.bark)
      floorFinish(m, { x: (end + r.w / 2) / 2, y: 0, w: r.w / 2 - end, d: r.d }, finish, 0)
      for (const s of [-1, 1])
        floorFinish(
          m,
          { x: (end - r.w / 2) / 2, y: (s * (step.d + r.d)) / 4, w: end + r.w / 2, d: (r.d - step.d) / 2 },
          finish,
          0,
        )
    } else if (abandoned) timberInterior(m, f.use === 'railway', r.w, r.d, cut)
    else floorFinish(m, r, finish, 0)
  }
  for (const r of f.rooms) {
    if (r.finish !== finish) floorFinish(m, { ...r, w: r.w - 0.13, d: r.d - 0.13 }, r.finish, 0.005)
  }
  // Soft furnishings belong to a seating group, leaving the traffic paths bare.
  for (const {x, y, w, d, color} of f.rugs) {
    m.sheet(x - w/2, y - d/2, .014, w, d, color)
    for (const s of [-1, 1]) {
      if (w > d) m.sheet(x + s * (w/2 - .13) - .032, y - d/2, .018, .064, d, palette.chalk)
      else m.sheet(x - w/2, y + s * (d/2 - .13) - .032, .018, w, .064, palette.chalk)
    }
  }
  const fittings = m.data.length
  const panes = f.windows ?? (f.veranda ? [] : buildingMesh(f.id).windows)
  const faces = wallRuns(f, 0)
  const openings = new Map<Wall, Rect[]>()
  const windows: { pane: Pane; y: number; bottom: number; top: number; display: boolean }[] = []
  const fitted = inside || heads
  function doorTop(p: Portal) {
    const head = heads?.get(p)
    return head ? head.height - sill : door.height
  }
  for (const pane of panes) {
    const z = pane.z - f.z - (fitted ? sill : 0)
    const bottom = Math.max(.15, z), top = Math.min(f.height - .2, z + pane.h)
    if (top - bottom < .18 || (cut && bottom > 3)) continue
    const front = pane.y >= b.depth / 2 - .01 && Math.abs(pane.turn) < .01
    if (b.bay && front && pane.y > b.depth / 2 + .15) continue
    const display = front && b.group === 'Main Street'
    const y = display ? b.depth / 2 : pane.y
    // A high window can be centred over a doorway, between two wall runs.
    const side = Math.abs(Math.sin(pane.turn)) > .5
    const onWall = f.walls.some(r => r.side === side &&
      Math.abs(r.x - pane.x) <= r.w / 2 + (side ? 0 : pane.w / 2) + .02 &&
      Math.abs(r.y - y) <= r.d / 2 + (side ? pane.w / 2 : 0) + .02)
    const aboveDoor = !onWall && !side && f.doors.some(d => d.outside && !d.side &&
      Math.abs(d.y - y) < .01 && Math.abs(d.x - pane.x) < d.width / 2 && bottom > doorTop(d))
    if (!onWall && !aboveDoor) continue
    windows.push({ pane, y, bottom, top, display })
    if (!fitted) continue
    inside?.emit(pane.x, y, (top + bottom) / 2, pane.w / 2, pane.turn)
    const along = side ? y : pane.x
    const axis = side ? pane.x : y
    for (const r of faces) {
      if (!r.outer || r.side !== side) continue
      const distance = Math.abs(axis - (side ? r.x + r.w / 2 : r.y + r.d / 2))
      const start = side ? r.y : r.x, end = start + (side ? r.d : r.w)
      if (distance > .12 || along + pane.w / 2 <= start || along - pane.w / 2 >= end) continue
      const row = openings.get(r) ?? []
      row.push({ x: along - pane.w / 2, y: bottom, w: pane.w, d: top - bottom })
      openings.set(r, row)
    }
  }
  for (const r of faces) {
    const cuts = openings.get(r) ?? []
    if (inside && f.sideShutter && r.outer && r.side && r.x > 0)
      for (const light of sideLights) cuts.push({ ...light, y: light.y - sill })
    plaster(m, r, h, cuts)
  }
  for (const { x, y, w, d, outer } of wallRuns(f, trim)) {
    m.box(x, y, 0, w, d, 0.127, 0x99704d)
    m.box(x, y, h - 0.06, w, d, 0.068, outer ? 0xaf9f84 : 0xe5c597)
  }
  for (const p of f.doors)
    at(m, p.x, p.y, 0, p.side ? Math.PI / 2 : 0, () => {
      const w = p.width,
        jamb = p.outside ? b.trim : palette.bark
      const lining = jambWidth + jambInset
      // In first person the outer casing is hidden. Return the lining
      // all the way to the closed leaf, even on a deep loading bay.
      const top = doorTop(p)
      const stop = inside ? heads?.get(p)?.offset ?? 0 : 0
      const start = Math.min(-.13, stop), end = Math.max(.13, stop)
      for (const x of [-w / 2 - jambWidth, w / 2 - jambInset])
        m.box(x, start, 0, lining, end - start, cut ? h + 0.016 : top, jamb)
      if (!cut) {
        const header = top + 0.096
        const span = w + 2 * jambWidth
        const tint = p.outside ? 0xe9dfc7 : 0xf8efda
        const thickness = inside && p.outside ? outerWallThickness : .146
        if (header < h) {
          // A clerestory can cross the strip of wall above an entrance.
          const cuts = fitted && p.outside ? windows
            .filter(({ y, pane }) => Math.abs(y - p.y) < .01 && Math.abs(Math.sin(pane.turn)) < .01)
            .map(({ pane, bottom, top }) => ({ x: pane.x - p.x - pane.w / 2, y: bottom, w: pane.w, d: top - bottom })) : []
          wallSpans(-span / 2, span / 2, header, h, cuts, (a, b, z, height) =>
            m.box(a, -thickness / 2, z, b - a, thickness, height, inside ? tint : cream))
        }
        if (inside && header < h - .06) {
          const depth = (p.outside ? outerWallThickness : .135) + 2 * trim
          m.box(-span / 2, -depth / 2, h - .06, span, depth, .06, p.outside ? 0xaf9f84 : 0xe5c597)
        }
        m.box(-span / 2, start + .006, top, span, end - start - .012, .096, jamb)
      }
      m.sheet(-w / 2, start + .014, .022, w, end - start - .028, 0x936543)
      if (!abandoned && p.outside && (!f.shutter || p.x !== f.shutter.x)) {
        const side = p.y < 0 ? -1 : 1
        m.sheet(-w / 2, side * 0.57 - 0.33, 0.023, w, 0.66, 0x35665c)
        m.sheet(-w * 0.38, side * 0.57 - 0.05, 0.024, w * 0.76, 0.1, 0x74a38a)
      }
    })
  if (b.bay && !f.veranda) {
    const { width, height } = bays[b.bay],
      depth = Math.min(bays[b.bay].depth, b.depth - (f.shutter ? 1.6 : 0.32)),
      front = b.depth / 2
    for (const x of f.shutter ? [f.shutter.x] : bayCentres(b)) {
      if (b.bay !== 'stock' && f.id !== 'barn') {
        for (const s of [-1, 1])
          m.sheet(x + s * (width / 2 - 0.075) - 0.045, front - depth, 0.026, 0.09, depth - 0.12, 0xf7be43)
        m.sheet(x - width / 2, front - depth, 0.026, width, 0.096, 0xf7be43)
      }
      // Mark the Finch's rotor clearance and skid guides in the school
      // hangars. Leave an unbroken lead-in through the open roller door.
      if (f.id === 'hangar' && f.shutter) {
        const y = front - depth / 2
        const edge = (i: number, r: number): [number, number, number] =>
          [x + Math.cos(i * Math.PI / 32) * r, y + Math.sin(i * Math.PI / 32) * r, 0.026]
        for (let i = 0; i < 64; i += 2) {
          m.quad(edge(i, 4.36), edge(i, 4.49), edge(i + 1, 4.49), edge(i + 1, 4.36), 0xf7be43)
        }
        for (const side of [-1, 1]) {
          m.sheet(x + side * 0.94 - 0.11, y - 1.88, 0.026, 0.22, 3.76, cream)
          for (const end of [-1, 1])
            m.sheet(x + side * 0.94 - 0.31, y + end * 2.09 - 0.054, 0.026, 0.62, 0.108, 0xf7be43)
        }
        m.sheet(x - 0.1, y + 2.87, 0.027, 0.2, front - y - 2.87, 0xf7be43)
      }
      if (f.shutter) continue
      const face = front - 0.13
      m.box(x - width / 2, face, 0, width, 0.06, Math.min(h, height), b.trim)
      for (let z = 0.35; z < Math.min(h, height); z += 0.36)
        m.box(x - width / 2, face - 0.021, z, width, 0.021, 0.029, steel)
    }
  }
  // The east loading shutter is closed, with the same glass and bottom
  // rail as its street face. It is separate from the two foot entrances.
  if (f.sideShutter) {
    const x = b.width / 2
    if (cut) m.box(x - .16, -1.5, 0, .066, 3, h + .012, 0x526c69)
    else at(m, x - .13, 0, 0, Math.PI / 2, () =>
      shutterPanel(m, 0, 0, -sill, 3, 2.8, 0x526c69, sideLights, sill, inside ? null : m.material))
    m.box(x - .188, -1.49, .05, .047, 2.98, .16, 0x8b9487)
    m.sheet(x - .384, -1.5, .021, .251, 3, 0x958d7c)
  }
  // Reverse the exterior frames at the inside face of the wall. Project
  // shop displays onto their recessed wall and leave bay glazing in the shutter.
  for (const { pane, y, bottom, top, display } of windows) {
    if (display && !f.level && !cut && !f.veranda) displayStock(m, f.id, pane, sill)
    at(m, pane.x, y, 0, pane.turn + Math.PI, () => {
      const w = pane.w
      const bars = windowBars(pane)
      if (cut) {
        m.box(-w / 2, -0.094, h + 0.012, w, 0.188, 0.016, 0x9bcbd2)
        if (bars.mullion) m.box(-0.033, -0.095, h + 0.013, 0.066, 0.19, 0.02, steel)
        return
      }
      if (inside) {
        for (const x of [-w / 2 - .044, w / 2 - .022]) m.box(x, -.04, bottom, .066, .19, top - bottom, cream)
        m.box(-w / 2 - .044, -.04, top - .016, w + .088, .19, .066, cream)
      } else {
        // A full exterior already has a casing. Extra width here would
        // poke through the next pane where glass wraps around a corner.
        const edge = heads ? 0 : .04
        m.box(-w / 2 - edge, .106, bottom - .036, w + 2 * edge, .026, top - bottom + .072, cream)
        m.box(-w / 2, 0.133, bottom, w, 0.02, top - bottom, glass)
      }
      const depth = inside ? -glassDepth - .026 : .154
      const cross = pane.z - f.z - (fitted ? sill : 0) + bars.split
      if (bars.mullion) m.box(-.022, depth, bottom, .044, .026, top - bottom, cream)
      if (bars.transom && cross > bottom && cross < top)
        m.box(-w / 2, depth, cross - .022, w, .026, .044, cream)
      m.box(-w / 2 - 0.05, 0.11, bottom - 0.08, w + 0.1, 0.112, 0.07, palette.larch)
    })
  }
  if (!cut) {
    if (!f.vacant) wallArt(m, f)
    if (!abandoned) pendants(m, f, inside?.emit)
  }
  if (inside) {
    // The next floor already spans the stairwell with a cut-out. Fit a
    // ceiling below its boards everywhere except the opening for the flight.
    const ceiling = (x: number, y: number, w: number, d: number) => {
      if (w > 0 && d > 0) m.sheet(x, y + d, h - .014, w, -d, 0xf6e9d1)
    }
    for (const slab of f.slabs) {
      const left = slab.x - slab.w / 2, back = slab.y - slab.d / 2
      if (!step || slab !== f.slabs[0] || f.level === f.floors - 1) {
        ceiling(left, back, slab.w, slab.d)
        continue
      }
      const a = step.x - step.w / 2, b = a + step.w
      const run = step.d / 2
      ceiling(left, back, a - left, slab.d)
      ceiling(b, back, left + slab.w - b, slab.d)
      ceiling(a, back, step.w, -run - back)
      ceiling(a, run, step.w, back + slab.d - run)
    }
  }
  if (step) {
    if (f.level) flight(m, step, f.height, true)
    if (f.level === f.floors - 1) landingRail(m, step)
    if (showAbove && f.level < f.floors - 1) flight(m, step, f.height, false)
  }
  if (f.id === 'sawmill' && f.veranda) sortingFloor(m)
  for (const p of f.props) {
    if (abandoned && p.item === 'pegs') continue // stripped rail in timberInterior
    const start = m.data.length
    furnish(m, p.item, p.x, p.y, p.turn, p.cloth, cut ? undefined : f.height, f.vacant)
    if (cut) m.part(start, p)
  }
  if (abandoned) ageFittings(m, fittings)
  return m
}
