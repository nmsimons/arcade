import { Mesh } from '../geometry.ts'
import { at, beam, cream, glass, row, steel } from './structure.ts'
import { buildings, bays, door, palette } from './inventory.ts'
import { bayCentres, buildingMesh } from './models.ts'
import { stairCount, type Floor, type Rect } from './interiors.ts'
import { furnish } from './furniture.ts'

// Wrap the wall end past the 18 mm skirting and cap. Flush inner faces
// let the plaster sparkle through the timber when the camera moves.
export const jambInset = 0.024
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
    return { x, y, w: side ? r.w + 2 * overhang : length, d: side ? length : r.d + 2 * overhang, outer }
  })
}

function floorFinish(m: Mesh, r: Rect, kind: string, z: number) {
  const left = r.x - r.w / 2,
    back = r.y - r.d / 2
  const tile = kind === 'tile',
    concrete = kind === 'concrete'
  const paint = tile ? 0xc8d9d1 : concrete ? 0xaba99e : 0xc99260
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
  if (kind === 'rug') {
    const w = Math.min(r.w * 0.58, 3.1),
      d = Math.min(r.d * 0.6, 2.4)
    for (const [i, c] of [0xe1af6e, 0x99452e].entries()) {
      m.sheet(
        r.x - w / 2 + i * 0.061,
        r.y - d / 2 + i * 0.061,
        z + 0.005 + i * 0.002,
        w - i * 0.122,
        d - i * 0.122,
        c,
      )
    }
    row(w * 0.58, 4, (x) =>
      at(m, r.x + x, r.y, z + 0.015, Math.PI / 4, () => m.sheet(-0.082, -0.082, 0, 0.164, 0.164, cream)),
    )
  }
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

// Local z=0 is the top of the finished floor. Whole-height walls and
// inspection cutaways share each wall segment, doorway and prop.
export function interiorMesh(f: Floor, cut = true, showAbove = true) {
  const m = new Mesh(),
    b = { ...buildings[f.id], width: f.slabs[0].w, depth: f.slabs[0].d },
    step = f.stair
  m.material = 8
  const h = cut ? 0.72 : f.height - 0.13
  for (const r of f.slabs) {
    const finish = b.bay ? 'concrete' : b.group === 'Community' ? 'tile' : 'wood'
    if (step && r === f.slabs[0] && f.level) {
      const end = step.x + step.w / 2
      floorFinish(m, { x: (end + r.w / 2) / 2, y: 0, w: r.w / 2 - end, d: r.d }, finish, 0)
      for (const s of [-1, 1])
        floorFinish(
          m,
          { x: (end - r.w / 2) / 2, y: (s * (step.d + r.d)) / 4, w: end + r.w / 2, d: (r.d - step.d) / 2 },
          finish,
          0,
        )
    } else floorFinish(m, r, finish, 0)
  }
  for (const r of f.rooms) floorFinish(m, { ...r, w: r.w - 0.13, d: r.d - 0.13 }, r.finish, 0.005)
  for (const { x, y, w, d, outer } of wallRuns(f, 0))
    m.box(x, y, 0.127, w, d, h - 0.187, outer ? 0xe9dfc7 : 0xf8efda)
  for (const { x, y, w, d, outer } of wallRuns(f, trim)) {
    m.box(x, y, 0, w, d, 0.127, 0x99704d)
    m.box(x, y, h - 0.06, w, d, 0.068, outer ? 0xaf9f84 : 0xe5c597)
  }
  for (const p of f.doors)
    at(m, p.x, p.y, 0, p.side ? Math.PI / 2 : 0, () => {
      const w = p.width,
        jamb = p.outside ? b.trim : palette.bark
      const lining = jambWidth + jambInset
      for (const x of [-w / 2 - jambWidth, w / 2 - jambInset])
        m.box(x, -0.13, 0, lining, 0.26, cut ? h + 0.016 : door.height, jamb)
      if (!cut) {
        const header = door.height + 0.096
        const span = w + 2 * jambWidth
        m.box(-span / 2, -0.073, header, span, 0.146, h - header, cream)
        m.box(-span / 2, -0.124, door.height, span, 0.248, 0.096, jamb)
      }
      m.sheet(-w / 2, -0.116, 0.022, w, 0.232, 0x936543)
      if (p.outside && (!f.shutter || p.x !== f.shutter.x)) {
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
      for (const s of [-1, 1])
        m.sheet(x + s * (width / 2 - 0.075) - 0.045, front - depth, 0.026, 0.09, depth - 0.12, 0xf7be43)
      m.sheet(x - width / 2, front - depth, 0.026, width, 0.096, 0xf7be43)
      if (f.shutter) continue
      m.box(x - width / 2, front - 0.13, 0, width, 0.06, Math.min(h, height), b.trim)
      for (let z = 0.35; z < Math.min(h, height); z += 0.36)
        m.box(x - width / 2, front - 0.151, z, width, 0.026, 0.029, steel)
    }
  }
  // Reverse the exterior frames at the inside face of the wall. Project
  // shop displays onto their recessed wall and leave bay glazing in the shutter.
  const panes = f.windows ?? (f.veranda ? [] : buildingMesh(f.id).windows)
  for (const pane of panes) {
    const bottom = Math.max(0.15, pane.z - f.z),
      top = Math.min(f.height - 0.2, pane.z + pane.h - f.z)
    if (top - bottom < 0.18) continue
    const front = pane.y >= b.depth / 2 - 0.01 && Math.abs(pane.turn) < 0.01
    if (b.bay && front && pane.y > b.depth / 2 + 0.15) continue
    const display = front && b.group === 'Main Street'
    const y = display ? b.depth / 2 : pane.y
    if (!f.walls.some((r) => Math.abs(r.x - pane.x) <= r.w / 2 + 0.02 && Math.abs(r.y - y) <= r.d / 2 + 0.02))
      continue
    at(m, pane.x, y, 0, pane.turn + Math.PI, () => {
      const w = pane.w
      if (cut) {
        m.box(-w / 2, -0.094, h + 0.012, w, 0.188, 0.016, 0x9bcbd2)
        m.box(-0.033, -0.095, h + 0.013, 0.066, 0.19, 0.02, steel)
        return
      }
      m.box(-w / 2 - 0.04, 0.106, bottom - 0.036, w + 0.08, 0.026, top - bottom + 0.072, cream)
      m.box(-w / 2, 0.133, bottom, w, 0.02, top - bottom, glass)
      m.box(-0.027, 0.154, bottom, 0.054, 0.026, top - bottom, cream)
      m.box(-w / 2, 0.154, bottom + (top - bottom) * 0.65, w, 0.026, 0.055, cream)
      m.box(-w / 2 - 0.05, 0.11, bottom - 0.08, w + 0.1, 0.112, 0.07, palette.larch)
    })
  }
  if (step) {
    if (f.level) flight(m, step, f.height, true)
    if (showAbove && f.level < f.floors - 1) flight(m, step, f.height, false)
  }
  for (const p of f.props) furnish(m, p.item, p.x, p.y, p.turn)
  return m
}
