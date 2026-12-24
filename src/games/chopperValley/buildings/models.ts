import type { Mesh } from '../geometry.ts'
import { bayCentres } from './dimensions.ts'
import { windowedBox } from './windows.ts'
import { bollard, lodgeLobby, pipe, porchPlan, shopStock, shopWindows, woodpile } from './fixtures.ts'
export { bayCentres }
import { bays, buildings, palette, type BuildingId, type Building, type Pane } from './inventory.ts'
import {
  at,
  Exterior,
  localWindows,
  beam,
  canopy,
  chimney,
  cream,
  dark,
  entry,
  glass,
  row,
  shell,
  steel,
  windowUnit,
} from './structure.ts'
const { bark, larch, iron, pine, red, teal, brick, ochre, zinc } = palette
const turbineBays = 9

function balcony(m: Mesh, x: number, z: number, w: number, paint: number) {
  m.box(x - w / 2, 0, z - 0.17, w, 1.46, 0.17, paint)
  for (const s of [-1, 1]) {
    m.box(x + s * (w / 2 - 0.05), 0, z, 0.095, 1.44, 1.01, paint)
    m.box(x + s * (w / 2 - 0.3) - 0.09, 0.1, z - 0.43, 0.18, 1.42, 0.25, bark)
  }
  row(w, Math.ceil(w / 0.23), (u) => m.box(x + u - 0.034, 1.34, z, 0.068, 0.074, 1, paint))
  m.box(x - w / 2, 1.31, z + 0.96, w, 0.15, 0.1, cream)
}
// Workshop storage, bathroom screens and lockers need a solid wall
// behind them. Align the high lights across each service elevation.
// The inside face uses these exact sill heights and openings.
function highLight(m: Mesh, x: number, w: number, height: number, floor = 0) {
  const sill = Math.max(2.18, height - 1.82)
  windowUnit(m, x, floor + sill, w, Math.min(1.12, height - sill - .33))
}

function wing(m: Mesh, x: number, y: number, w: number, d: number, h: number, b: Building) {
  at(m, x, y, 0, 0, () => {
    at(m, 0, d / 2, 0, 0, () => {
      entry(m, -1, b.trim)
      if (b.bay) highLight(m, 1, 1.25, h)
      else windowUnit(m, 1, 0.94, 1.25, 1.16)
    })
    at(m, w / 2, 0, 0, -Math.PI / 2, () => windowUnit(m, 0, 1, 1.6, 1.12))
    shell(m, w, d, h, 1.75, 'gable', b.wall, b.metal)
  })
}
function homes(m: Mesh, id: BuildingId, b: Building) {
  const { width: w, depth: d, eaves: h, rise, trim, metal, floors } = b
  const lodge = id === 'lodge',
    flats = id === 'flats',
    bunk = id === 'bunkhouse'
  at(m, 0, d / 2, 0, 0, () => {
    for (let i = 0; i < floors; i++) {
      const z = (i * h) / floors
      if (!lodge) {
        if (bunk) {
          for (const x of [-4, 4]) entry(m, x, trim)
        } else if (i === 0 || id === 'chalet') at(m, 0, 0, z, 0, () => entry(m, 0, trim, flats || id === 'chalet'))
        else windowUnit(m, 0, z + 0.93)
      }
      const n = lodge ? 8 : flats ? 6 : bunk ? 6 : w > 10 ? 4 : 2
      row(w, n, (x) => {
        if ((lodge && Math.abs(x) < 4) || (bunk && Math.abs(Math.abs(x) - 4) < 1)) return
        // Leave a full jamb beside the double doors and the stair window.
        if (flats && Math.abs(x) < 2) x = Math.sign(x) * 1.85
        if (i > 0 && (flats || lodge)) {
          windowUnit(m, x, z + 0.23, 1.66, 2.04)
          balcony(m, x, z, 2.4, trim)
        } else {
          windowUnit(m, x, z + 0.91, 1.22, 1.29)
          if (w <= 10 && id !== 'chalet')
            for (const s of [-1, 1]) m.box(x + s * 0.89 - 0.16, 0, z + 0.85, 0.32, 0.12, 1.41, trim)
        }
      })
    }
    if (id === 'chalet') {
      const start = m.data.length
      balcony(m, 0, h / 2, 7.5, larch)
      m.overhang(start)
    }
  })
  if (lodge) {
    at(m, 0, d / 2, 0, 0, () => {
      const { width, depth, height, rise } = lodgeLobby
      at(m, 0, depth, 0, 0, () => {
        entry(m, 0, pine, true)
        for (const i of [-2, 0, 2]) windowUnit(m, i, 3.24, 1.6, 5.68, larch)
      })
      shell(m, width, 2 * depth, height, rise, 'gable', bark, metal)
    })
  }
  if (id === 'farmhouse') wing(m, w / 2 + 2, -0.85, 5.5, 6.8, 3.25, b)
  if (!flats) chimney(m, -w * 0.29, -d * 0.25, h + rise + 0.27, lodge)
  if (id === 'cabin') {
    at(m, -w / 2, 0, 0, Math.PI / 2, () => {
      canopy(m, woodpile.width, woodpile.depth, woodpile.height, metal, { entrance: null })
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 6 - i; j++) {
          const x = (j - (5 - i) / 2) * 0.29
          m.tube([x, 0.1, 0.16 + i * 0.26], [x, 0.92, 0.16 + i * 0.26], 0.14, bark, 7)
          m.tube([x, 0.92, 0.16 + i * 0.26], [x, 0.94, 0.16 + i * 0.26], 0.118, ochre, 7)
        }
    })
  }
}
function service(m: Mesh, id: BuildingId, b: Building) {
  if (!b.bay) return
  const { width: w, height: h } = bays[b.bay]
  const barn = b.bay === 'stock' || id === 'barn'
  const paint = b.trim
  const jamb = 0.16, thickness = 0.066, face = jamb + thickness
  at(m, 0, b.depth / 2, 0, 0, () => {
    entry(m, b.width / 2 - 1.12, paint)
    for (const x of bayCentres(b)) {
      m.box(x - w / 2 - 0.16, 0.015, 0, w + 0.32, 0.145, h + 0.2, steel)
      const from = m.data.length
      if (barn) {
        m.box(x - w / 2, jamb, 0, w, thickness, h, paint)
        for (const s of [-1, 1]) {
          const a = x + (s * w) / 2
          for (const k of [0, 1])
            beam(m, [x, 0.28, 0.08 + k * (h - 0.16)], [a, 0.28, 0.08 + (1 - k) * (h - 0.16)], 0.069, bark)
          m.box(a - 0.045, 0.24, 0, 0.09, 0.07, h, bark)
        }
        m.box(x - 0.043, 0.24, 0, 0.086, 0.07, h, bark)
        m.box(x - w * 0.69, 0.22, h + 0.09, w * 1.38, 0.12, 0.1, steel)
      } else {
        // The moving hangar door needs its top cap first, ahead of the glass.
        const panes: Pane[] = []
        const count = Math.ceil(w / 1.4)
        if (id !== 'kiln') row(w - .32, count, u => {
          panes.push({ x: x + u, y: face, turn: 0, z: h * .52, w: (w - .32) / count - .25, h: .58 })
        })
        const back = panes.map(p => ({ ...p, y: jamb, turn: Math.PI }))
        windowedBox(m, [...panes, ...back], x - w / 2, jamb, 0, w, thickness, h, paint)
        at(m, 0, face, 0, 0, () => {
          for (const p of panes) windowUnit(m, p.x, p.z, p.w, p.h, steel)
        })
        for (let j = .45; j < h; j += .45) {
          if (id !== 'kiln' && j > h * .52 - .09 && j < h * .52 + .63) continue
          m.box(x - w / 2, face, j, w, .022, .035, iron)
        }
        if (id === 'hangar') m.hinge(from, [x, jamb + thickness / 2, 0], 0)
        for (const s of [-1, 1]) {
          const a = x + s * (w / 2 + bollard.inset)
          m.cone(a, bollard.depth, 0, 0.086, 0.086, bollard.height, 0xf5b329)
          m.cone(a, bollard.depth, 0.62, bollard.radius, bollard.radius, 0.093, steel)
        }
      }
    }
    if (id === 'barn') {
      windowUnit(m, -0.95, 5.05, 2.07, 1.69, bark)
      m.box(-1.05, 0, 7.43, 0.2, 1.62, 0.24, bark)
      m.tube([-0.95, 1.4, 7.43], [-0.95, 1.4, 6.66], 0.031, steel)
    }
  })
}
// Painted block letters for the fascia. One quad per horizontal run.
const letters: Record<string, string> = {
  A: '25755',
  B: '65656',
  D: '65556',
  E: '74647',
  H: '55755',
  K: '55655',
  L: '44447',
  M: '57755',
  O: '75557',
  P: '75744',
  R: '75655',
  S: '74717',
  T: '72222',
  W: '55575',
  Y: '55222',
}
function lettering(m: Mesh, title: string, z: number, y: number, size: number) {
  row(title.length * size * 4, title.length, (x, i) => {
    for (let j = 0; j < 5; j++) {
      const bits = Number(letters[title[i]][j])
      let k = 0
      while (k < 3) {
        if (!(bits & (4 >> k))) {
          k++
          continue
        }
        const a = x + (k - 1.5) * size,
          v = z + (1.5 - j) * size
        while (k < 3 && bits & (4 >> k)) k++
        const b = x + (k - 1.5) * size
        m.quad([a, y, v], [b, y, v], [b, y, v + size], [a, y, v + size], cream)
      }
    }
  })
}
function storefront(m: Mesh, id: BuildingId, b: Building) {
  const { width: w, depth: d, trim } = b
  at(m, 0, d / 2, 0, 0, () => {
    entry(m, 0, trim, true)
    const { span: width, centre, depth, height } = shopWindows(w)
    for (const s of [-1, 1]) {
      const x = s * centre
      at(m, x, depth, 0, 0, () => windowUnit(m, 0, 0.51, width, 2.07))
      at(m, s * 1.13, 0.49, 0, (s * Math.PI) / 2, () => windowUnit(m, 0, 0.51, 0.64, 2.07))
      windowedBox(m, localWindows(m), x - width / 2 - .12, 0, 0, width + .24, depth, height, b.wall)
    }
    canopy(m, w + 0.1, 2.36, 3.14, trim, { striped: id === 'bakery' || id === 'produce' })
    m.box(-w / 2, 0.01, 3.08, w, 0.3, 0.56, trim)
    for (const z of [3.07, 3.62]) m.box(-w / 2 - 0.045, 0.01, z, w + 0.09, 0.41, 0.074, cream)
    for (let i = 1; i < b.floors; i++) {
      row(w, Math.floor(w / 2.6), (x) => windowUnit(m, x, 4.39 + (i - 1) * 3.01, 1.43, 1.66))
      if (id === 'hotel') balcony(m, 0, 3.82 + (i - 1) * 3.01, w, iron)
    }
    if (id === 'produce') {
      const crate = shopStock.produce
      for (let i = 0; i < crate.count; i++) {
        const x = crate.x + i * crate.spacing
        m.box(x, crate.y, 0, crate.w, crate.d, crate.h, bark)
        for (let j = 0; j < 4; j++) m.box(x, crate.y + crate.d, 0.07 + j * 0.18, crate.w, 0.036, 0.096, larch)
        for (let j = 0; j < 3; j++)
          m.cone(x + 0.14 + j * 0.23, crate.y + 0.39, crate.h, 0.133, 0.091, 0.17, i % 2 ? red : ochre, 7)
      }
    }
    if (id === 'hardware') {
      const rack = shopStock.hardware
      for (let i = 0; i < 6; i++) m.box(rack.x, rack.y, 0.1 + 0.16 * i, rack.w, rack.d, 0.136, i % 2 ? larch : ochre)
    }
    if (id === 'post') {
      const boxes = shopStock.post
      m.box(boxes.x, boxes.y, 0, boxes.w, boxes.d, boxes.h, red)
      for (let j = 0; j < 4; j++)
        row(2.53, 6, (x) => m.box(2.73 + x, 1.74, 0.29 + 0.28 * j, 0.31, 0.035, 0.077, dark))
    }
    const title = { bakery: 'BAKERY', hardware: 'HARDWARE', produce: 'MARKET', post: 'POST', hotel: 'HOTEL' }[
      id as string
    ]
    if (title) lettering(m, title, 3.36, 0.326, 0.075)
  })
  if (id === 'bakery' || id === 'hotel') chimney(m, -w * 0.33, -d * 0.31, b.eaves + b.rise + 0.79, true)
  if (id === 'produce') cooler(m, 2, -4, b.eaves)
}
function cooler(m: Mesh, x: number, y: number, z: number) {
  m.box(x - 1.3, y - 0.75, z, 2.6, 1.5, 0.97, zinc)
  for (const s of [-1, 1]) {
    m.cone(x + s * 0.62, y, z + 0.97, 0.54, 0.54, 0.1, steel, 12)
    m.cone(x + s * 0.62, y, z + 1.07, 0.17, 0.17, 0.07, cream, 8)
    for (let i = -2; i <= 2; i++) m.box(x + s * 0.62 - 0.35, y + i * 0.15, z + 1.08, 0.7, 0.037, 0.046, zinc)
  }
}
function civic(m: Mesh, id: BuildingId, b: Building) {
  const { width: w, depth: d, eaves: h } = b
  const chapel = id === 'chapel',
    hall = id === 'hall',
    school = id === 'school'
  const wide = id === 'hospital' || id === 'surgery'
  at(m, 0, d / 2, 0, 0, () => {
    for (let i = 0; i < b.floors; i++)
      row(w, Math.floor(w / 3), (x) => {
        if (!i && Math.abs(x) < (school ? 3.6 : 2.2)) return
        if (hall || (id === 'hospital' && x > 0 && x < 3 && i))
          highLight(m, x, 1.94, h / b.floors, (i * h) / b.floors)
        else windowUnit(m, x, 0.93 + (i * h) / b.floors, 1.94, 1.78)
      })
    if (chapel || school || hall) {
      const span = school ? 6 : 4,
        height = school ? 4.25 : 3.32
      shell(m, span, 3.8, height, 2.1, 'gable', b.wall, b.metal)
      at(m, 0, 1.9, 0, 0, () => entry(m, 0, school ? red : bark, true))
      if (hall) {
        m.tube([0, 0, 6.96], [0, 0.26, 6.96], 1.14, steel, 20)
        m.tube([0, 0.26, 6.96], [0, 0.28, 6.96], 1.02, cream, 20)
        beam(m, [0, 0.32, 6.96], [0, 0.32, 7.8], 0.055, steel)
        beam(m, [0, 0.32, 6.96], [0.55, 0.32, 6.65], 0.068, steel)
      }
    } else {
      entry(m, 0, teal, true)
      const sign = m.data.length
      const y = wide ? 5.4 : 2.4,
        z = wide ? 3.3 : 2.57
      m.box(-0.65, y - 0.13, z - 0.65, 1.3, 0.16, 1.3, cream)
      m.box(-0.51, y + 0.03, z - 0.153, 1.02, 0.04, 0.306, teal)
      m.box(-0.153, y + 0.03, z - 0.51, 0.306, 0.04, 1.02, teal)
      m.overhang(sign)
    }
  })
  if (chapel) {
    m.box(-1.32, d / 2 - 3.25, 6.9, 2.64, 2.64, 3.36, b.wall)
    for (const s of [-1, 1])
      for (const t of [-1, 1]) m.box(s * 1.15 - 0.1, d / 2 - 1.93 + t * 1.15 - 0.1, 10.25, 0.2, 0.2, 1.94, bark)
    m.cone(0, d / 2 - 1.93, 10.84, 0.58, 0.29, 1.22, ochre, 9)
    at(m, 0, d / 2 - 1.93, 12.1, Math.PI / 4, () => m.cone(0, 0, 0, 2.24, 0, 4.2, pine, 4))
  }
  if (id === 'hospital') {
    m.box(-13.7, -11.5, h, 5.4, 4, 3.1, cream)
    m.box(-13.9, -11.7, h + 3.1, 5.8, 4.4, 0.22, teal)
    at(m, -11, -7.5, h, 0, () => entry(m, 0, iron, true))
    cooler(m, 11, -10, h)
  }
  if (id === 'ward')
    row(w - 4, 8, (x) => {
      m.box(x - 1.24, -3, h, 2.48, 5, 0.26, iron)
      for (let i = 0; i < 4; i++) m.sheet(x - 1.16, -2.91 + i * 1.2, h + 0.28, 2.32, 1.13, glass)
    })
}
// Roof lights are glazed strips set into the pitch above the working aisle.
function roofLights(m: Mesh, b: Building) {
  const { width: w, depth: d, eaves: h, rise } = b
  const panel = (span: number, run: number) => {
    const pitch = (2 * rise) / span
    const strip = (x: number, y: number, a: number, length: number, z: number, color: number) => {
      const height = (u: number) => h + rise - Math.abs(u) * pitch + z
      m.quad(
        [x, y, height(x)],
        [x + a, y, height(x + a)],
        [x + a, y + length, height(x + a)],
        [x, y + length, height(x)],
        color,
      )
    }
    for (const s of [-1, 1])
      row(run - 3, Math.floor(run / 4), (y) => {
        const x = span * 0.24 * s
        strip(x - 0.83, y - 1.33, 1.66, 2.66, 0.063, steel)
        for (const t of [-1, 1]) strip(x - 0.74, y + 0.61 * t - 0.566, 1.48, 1.132, 0.084, 0x87aaaa)
      })
  }
  if (b.roof === 'long') at(m, 0, 0, 0, Math.PI / 2, () => panel(d, w))
  else panel(w, d)
}
function industry(m: Mesh, id: BuildingId, b: Building) {
  const { width: w, depth: d, eaves: h } = b
  if (['depot', 'powerhouse', 'machinery', 'packing', 'hangar', 'shearing'].includes(id)) roofLights(m, b)
  if (id === 'powerhouse') {
    for (const side of [-1, 1]) {
      at(m, (side * w) / 2, 0, 0, (-side * Math.PI) / 2, () => {
        for (let i = 0; i <= turbineBays; i++)
          m.box(-d / 2 + (i * d) / turbineBays - 0.19, 0, 0, 0.38, 0.44, h - 0.4, brick)
      })
    }
    at(m, 0, d / 2, 0, 0, () => row(w - 1, 5, (x) => windowUnit(m, x, 6.2, 2.18, 2.3)))
  }
  if (id === 'station') {
    at(m, w / 2, -d / 2 + 2, 0, 0, () => {
      at(m, 0, 2.1, 0, 0, () => windowUnit(m, 0, 10.2, 2.15, 1.5, steel))
      shell(m, 3.7, 4.2, 12.6, 1.88, 'hip', brick, iron)
    })
  }
  if (['packing', 'shearing', 'hangar'].includes(id)) wing(m, w / 2 + 2.5, 2, 5.6, 8, 3.42, b)
  if (id === 'dairy' || id === 'sawmill') {
    const mill = id === 'sawmill',
      x = w / 2 + 2.2,
      y = -3
    m.cone(x, y, 0, 1.58, 1.58, mill ? 6 : 4, zinc, 14)
    m.cone(x, y, mill ? 6 : 4, 1.58, mill ? 2.13 : 0.31, mill ? 3 : 0.76, cream, 14)
    for (let i = 0; i < 4; i++) m.cone(x, y, 0.6 + i, 1.61, 1.61, 0.079, steel, 14)
    if (mill) {
      m.cone(x, y, 9, 2.13, 0.4, 1.29, iron, 14)
      m.tube([x, y, 8.21], [w / 2 - 0.91, y, 8.21], 0.41, zinc)
      m.tube([w / 2 - 0.91, y, 8.21], [w / 2 - 0.91, y, h], 0.41, zinc)
    }
  }
  if (id === 'kiln' || id === 'dairy')
    row(d - 2, 4, (y) => {
      m.cone(0, y, h + b.rise - 0.46, 0.47, 0.47, 1.03, steel, 10)
      m.cone(0, y, h + b.rise + 0.57, 0.68, 0.14, 0.27, zinc, 10)
    })
  if (id === 'pump' || id === 'wharf' || id === 'mess') {
    at(m, 0, d / 2, 0, 0, () => {
      entry(m, -w * 0.31, b.trim)
      if (id === 'pump') {
        m.box(-0.38, 0.02, 0.72, 2.71, 0.15, 1.68, steel)
        for (let j = 0; j < 9; j++) m.box(-0.38, 0.17, 0.79 + j * 0.18, 2.71, 0.13, 0.07, zinc)
      } else {
        row(w * 0.66, id === 'mess' ? 4 : 2, (x) => windowUnit(m, w * 0.13 + x, 0.99, 1.98, 1.31))
        if (id === 'wharf') m.box(-1.31, 0.13, 0.9, 5.28, 0.45, 0.11, bark)
      }
    })
    if (id === 'mess') chimney(m, -5, -2, h + b.rise + 0.48, true)
    if (id === 'pump')
      for (const y of pipe.ends) {
        const end = w / 2 + pipe.length
        m.tube([w / 2, y, pipe.height], [end, y, pipe.height], pipe.radius, teal)
        m.tube([end, y, pipe.height], [end, y, 0], pipe.radius, teal)
      }
  }
}

function returns(m: Mesh, id: BuildingId, b: Building) {
  const { depth: d, width: w, eaves: h, floors } = b
  const store = b.group === 'Main Street' && !b.bay
  for (const s of [-1, 1])
    at(m, (s * w) / 2, 0, 0, (-s * Math.PI) / 2, () => {
      // Party walls face the next shop. Keep openings off that boundary.
      if (store && id !== 'hotel') return
      if (s === 1 && ['farmhouse', 'packing', 'hangar', 'shearing', 'station'].includes(id)) return
      if (id === 'kiln' || id === 'pump') return
      const high = id === 'powerhouse' || id === 'hall' || id === 'chapel'
      // The powerhouse lights occupy the bays between the brick piers.
      const n = id === 'powerhouse' ? turbineBays : Math.floor(d / (b.bay ? 3.78 : 3.05))
      for (let i = 0; i < floors; i++)
        row(d, n, (x) => {
          if (id === 'cabin' && s === -1) return
          if (s === 1 && (id === 'dairy' || id === 'sawmill') && Math.abs(x + 3) < 3) return
          const service = id === 'school' || id === 'surgery' || id === 'wharf' ||
            (s > 0 && (id === 'mess' || ((id === 'lodge' || id === 'hotel') && (!i || x < 0))))
          if (id === 'hall') windowUnit(m, x, 2.18, 1.47, h - 2.93)
          else if (high) windowUnit(m, x, 1.25, 1.47, h - 2)
          else if (b.bay) highLight(m, x, 2.14, h)
          else if (service) highLight(m, x, 1.33, h / floors, (i * h) / floors)
          else windowUnit(m, x, (i * h) / floors + 0.92, 1.33, 1.3)
        })
    })
  at(m, 0, -d / 2, 0, Math.PI, () => {
    entry(m, 0, iron)
    for (let i = 0; i < floors; i++)
      row(w, Math.floor(w / 3.4), (x) => {
        if ((!i && Math.abs(x) < 1.65) || id === 'kiln') return
        if (id === 'station') x = Math.max(x, -w / 2 + 3) // clear the hose tower
        const utilities = ['ward', 'hospital', 'hotel', 'lodge'].includes(id) && x < 0
        const service = b.bay || (store && !i) || utilities ||
          ['school', 'surgery', 'hall', 'bunkhouse', 'wharf'].includes(id)
        if (service) highLight(m, x, 1.55, h / floors, (i * h) / floors)
        else windowUnit(m, x, 0.94 + (i * h) / floors, 1.55, 1.28)
      })
    if (store) canopy(m, 3, 1.4, 2.76, iron, { entrance: 'rear' })
  })
}
export function buildingMesh(id: BuildingId, metal = buildings[id].metal) {
  const b = { ...buildings[id], metal },
    m = new Exterior()
  m.material = 8
  returns(m, id, b)
  if (b.bay) service(m, id, b)
  else if (b.group === 'Homes & lodging') homes(m, id, b)
  else if (b.group === 'Main Street') storefront(m, id, b)
  else if (b.group === 'Community') civic(m, id, b)
  industry(m, id, b)
  // The fittings record the openings before the siding and battens go on.
  shell(m, b.width, b.depth, b.eaves, b.rise, b.roof, b.wall, b.metal)
  const porch = porchPlan(id)
  if (porch) {
    const paint = b.group === 'Community' && id !== 'school' ? teal : metal
    at(m, 0, b.depth / 2 + porch.lobby, 0, 0, () =>
      canopy(m, porch.width, porch.depth, porch.height, paint, { posts: true }))
  }
  return m
}
export function measure(m: Mesh) {
  let left = Infinity,
    right = -Infinity,
    back = Infinity,
    front = -Infinity,
    top = -Infinity
  for (let i = 0; i < m.data.length; i += 5) {
    left = Math.min(left, m.data[i])
    right = Math.max(right, m.data[i])
    back = Math.min(back, m.data[i + 1])
    front = Math.max(front, m.data[i + 1])
    top = Math.max(top, m.data[i + 2])
  }
  return { left, right, back, front, top, width: right - left, depth: front - back }
}
