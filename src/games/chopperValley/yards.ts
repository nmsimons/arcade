import { watch as towerPlan } from './lookout.ts'
import { tankDeck } from './yardTowers.ts'
import { timberY } from './access.ts'
import { landing } from './landing.ts'
import { reelOutlet } from './hose.ts'
import { hayfield, hayRoll, vegetable } from './crops.ts'
import { orchardTree } from './orchard.ts'
import { appleBin } from './apples.ts'
import type { Cell, Mesh, LiveMesh } from './geometry.ts'
import { fixtures, crops, fields, vegetables, appleBins, pads, randomStream, logHalfLength, logRadius, timberRows, timberPiles, campStack, millStack } from './valley.ts'
import type { Flight, Point } from './flight.ts'
import { timberMark } from './footbridge.ts'
import { sawdust } from './sawdust.ts'
import { inFrame } from './visibility.ts'
import type { View } from './view.ts'
const iron = 0x405055,
  tin = 0xb9c2b6,
  cream = 0xf5e8c4,
  red = 0xbc4929,
  wood = 0x785738

// A bunded aviation fuel tank with saddle straps, pump, delivery hose and spill kit.
export function bowser(m: Mesh, x: number, y: number) {
  m.box(x - 2.3, y - 1.2, 0, 4.6, 2.4, 0.18, 0x8c8a77)
  for (const a of [-1.25, 0.85]) {
    m.box(x + a - 0.14, y - 0.7, 0.15, 0.28, 1.4, 0.49, iron)
    m.tube([x + a - 0.05, y, 1.25], [x + a + 0.05, y, 1.25], 0.89, iron, 16)
  }
  m.tube([x - 1.94, y, 1.25], [x + 1.56, y, 1.25], 0.86, cream, 16)
  m.tube([x - 0.77, y, 1.25], [x - 0.4, y, 1.25], 0.87, red, 16)
  m.cone(x - 0.57, y, 2.02, 0.26, 0.26, 0.2, iron, 12)
  m.cone(x - 0.57, y, 2.22, 0.28, 0.28, 0.04, 0xf4ba31, 12)
  m.box(x + 1.6, y - 0.42, 0.18, 0.57, 0.84, 1.37, red)
  m.box(x + 1.55, y - 0.48, 1.31, 0.67, 0.96, 0.65, cream)
  m.box(x + 1.62, y + 0.48, 1.55, 0.5, 0.04, 0.23, iron)
  m.box(x + 2.22, y - 0.34, 1.46, 0.04, 0.68, 0.33, iron)
  m.box(x + 2.26, y - 0.24, 1.56, 0.022, 0.48, 0.13, 0x9edaca)
  m.box(x + 2.17, y - 0.15, 1.03, 0.13, 0.3, 0.31, iron)
  // Side-mounted reel. The flanges enclose both ends of the winding.
  const axle = (d: number): Point => [x + 1.82, y + d, 1.025]
  m.tube(axle(0.38), axle(0.99), 0.104, iron, 10)
  m.tube(axle(0.5), axle(0.93), 0.247, 0x202b2c, 16)
  for (const d of [0.48, 0.91]) m.tube(axle(d), axle(d + 0.04), 0.335, iron, 16)
  m.tube(axle(0.95), axle(0.965), 0.264, red, 16)
  m.tube(axle(0.99), axle(1.011), 0.071, tin, 8)
  for (let i = 0; i < 4; i++) {
    const d = 0.525 + i * 0.095
    m.tube(axle(d), axle(d + 0.082), 0.281, 0x1c292c, 16)
  }
  const guide: Point = [x + reelOutlet[0], y + reelOutlet[1], reelOutlet[2]]
  m.tube([x + 1.94, guide[1], 0.819], guide, 0.048, 0x1c292c, 8)
  m.tube([guide[0] - 0.084, guide[1], guide[2]], guide, 0.08, tin, 8)
  for (const a of [-2.17, 2.17])
    for (const b of [-1, 1]) {
      m.cone(x + a, y + b, 0.1, 0.083, 0.083, 0.79, 0xf5b621, 6)
      m.cone(x + a, y + b, 0.64, 0.087, 0.087, 0.11, iron, 6)
    }
  m.material = 3
  m.sheet(x - 2.7, y - 1.65, 0.011, 5.4, 3.3, 0x858375)
  for (const edge of [-1.54, 1.42]) m.sheet(x - 2.6, y + edge, 0.018, 5.2, 0.106, 0xeeb847)
  m.sheet(x - 2.6, y - 1.45, 0.019, 0.106, 2.98, 0xeeb847)
  for (let k = 0; k < 6; k++) m.sheet(x + 2.42, y - 1.43 + k * 0.52, 0.019, 0.13, 0.27, 0xffc63e)
}

// Triangulated legs carry the lookout or the header tank clear of surrounding roofs.
function tower(m: Mesh, x: number, y: number, z: number, watch: boolean) {
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      const a = x + s * 2.04,
        b = y + t * 2.04
      m.box(a - 0.28, b - 0.28, z - 0.48, 0.56, 0.56, 0.9, 0x928d7d)
      m.box(a - 0.14, b - 0.14, z, 0.28, 0.28, 8.5, wood)
      for (let j = 0; j < 2; j++) m.tube([a, b, z + j * 4], [a, y - t * 2.04, z + 4 + j * 4], 0.082, wood, 5)
      for (let j = 0; j <= 2; j++) m.box(a - 0.14, y - 2.18, z + j * 4, 0.28, 4.35, 0.23, wood)
      m.tube([a, b, z], [x - s * 2.04, b, z + 8], 0.068, iron, 5)
    }
  if (watch) {
    const {deck,edge,rail,gate}=towerPlan
    m.box(x-edge,y-edge,deck-.28,2*edge,2*edge,.28,wood)
    // The ladder comes up through a break in the rail. Brackets carry
    // both sides of the landing, leaving space to turn back onto it.
    for (const s of [-1,1]) {
      for(const t of [-1,1]) {
        m.tube([x+s*2.04,y+t*2.04,deck-2.3],[x+s*3.5,y+t*3.5,deck-.28],.127,wood,6)
        for(const u of t>0?[0,rail/2,rail]:[rail/2,rail]) m.box(x+s*rail-.058,y+t*u-.058,deck,.116,.116,.988,wood)
        for(const u of [gate,rail/2]) m.box(x+s*u-.058,y+t*rail-.058,deck,.116,.116,.988,wood)
      }
      m.box(x+s*rail-.069,y-rail,deck+.91,.138,rail*2,.114,wood)
      m.box(x+(s<0?-rail:gate),y+rail-.06,deck+.91,rail-gate,.12,.114,wood)
    }
    m.box(x-rail,y-rail-.06,deck+.91,rail*2,.12,.114,wood)
  } else {
    const { half, front, top } = tankDeck
    m.box(x - half, y - half, top - .28, 2 * half, 2 * half, .28, wood)
    for (const s of [-1, 1])
      m.tube([x + s * 2.04, y + 2.04, top - 2], [x + s * 1.45, y + front - .1, top - .18], .105, wood, 6)
    m.cone(x, y, 8.48, 2.76, 2.76, 3.61, 0x698888, 18)
    for (let j = 0; j < 6; j++) m.cone(x, y, 8.5 + j * 0.69, 2.8, 2.8, 0.085, iron, 18)
    m.cone(x, y, 12.09, 2.94, 0.41, 0.87, tin, 18)
  }
}

// Draw the same sawn ends on every visit, including the small variation
// in length. Independent of how much stock has accumulated this morning.
function logs(m: Mesh, pile: typeof campStack, row: number, paint = false) {
  const { count, z } = timberRows[row]
  const random = randomStream(9342 + 31 * pile.x + row)
  for (let i = 0; i < count; i++) {
    const y = pile.y + (2 * i + 1 - count) * logRadius
    const a = pile.x + random() * .44 - .24
    const left = a - logHalfLength, right = a + logHalfLength
    if (paint) {
      for (const d of [-1, 1]) {
        const x = a + d * (logHalfLength - .72)
        m.tube([x - .23, y, z], [x + .23, y, z], logRadius + .018, timberMark, 7)
        const end = a + d * logHalfLength
        m.tube([end, y, z], [end + d * .014, y, z], .17, timberMark, 7)
      }
    } else {
      m.tube([left + .04, y, z], [right - .04, y, z], logRadius, i % 3 ? wood : 0x664329, 7)
      for (const t of [left, right - .04]) m.tube([t, y, z], [t + .04, y, z], .28, 0xe9b978, 7)
    }
  }
}

const courses = new Map<string, Float32Array>()
export function summerTimber(m: LiveMesh, f: Flight, v: View | undefined, Model: typeof Mesh) {
  const morning = f.day?.morning
  const batch = morning?.season && morning.number >= 39 && morning.number <= 52
  for (const pile of [campStack, millStack]) {
    const camp = pile === campStack
    const marked = batch && (camp || morning.number >= 45)
    if (!camp && !marked) continue
    if (v && !inFrame(v, pile.x, pile.y, 1.6, 7)) continue
    const rows = camp ? f.parking.campRows : 4
    const key = pile.x + '/' + rows + '/' + !!marked
    let data = courses.get(key)
    if (!data) {
      const model = new Model()
      model.material = 8
      if (camp) for (let i = 2; i < rows; i++) logs(model, pile, i)
      if (marked) logs(model, pile, rows - 1, true)
      courses.set(key, data = new Float32Array(model.data))
    }
    const start = m.length
    m.appendWorld(data)
    m.part(start, pile, m.length)
  }
}

export function yards(cell: Cell) {
  sawdust(cell)
  for (const fixture of fixtures) {
    const { x, y, w, h, use } = fixture
    const m = cell(x, y)
    const start = m.data.length
    m.material = 8
    switch (use) {
      case 'bowser':
        bowser(m, x, y)
        break
      case 'windsock':
      case 'floodlight':
        m.cone(x, y, 0, 0.32, 0.29, 0.31, iron)
        for (let j = 0; j < 8; j++)
          m.cone(x, y, (j * (h - 0.25)) / 8, 0.068, 0.068, (h - 0.25) / 8, j % 2 ? cream : red)
        if (use === 'floodlight') {
          m.box(x - 0.49, y - 0.14, h - 0.37, 0.98, 0.28, 0.37, iron)
          m.material = 40
          m.box(x - 0.5, y - 0.11, h - 0.34, 0.02, 0.22, 0.31, cream)
          m.material = 8
        }
        break
      case 'water':
      case 'lookout':
        tower(m, x, y, use === 'water' ? 0 : towerPlan.base, use === 'lookout')
        break
      case 'timber':
        for (let i = 0; i < (fixture === campStack ? 2 : timberRows.length); i++) logs(m, fixture, i)
        break
      case 'cyclone':
        m.cone(x, y, 0, w * 0.65, w * 0.65, 7, 0x997158, 14)
        m.cone(x, y, 7, w * 0.65, w, 3, tin, 14)
        m.cone(x, y, 10, w, w, 2, iron, 14)
        m.cone(x, y, 12, w, 0.2, 1, tin, 14)
        m.tube([x, y, 11], [x + 9, y, 3], 0.34, iron)
        break
      case 'grain':
      case 'bin':
        m.cone(x, y, 0, w, w, h - 1, tin, 16)
        for (const z of [0, h - 1.26])
          m.cone(x, y, z, w + 0.04, w + 0.04, 0.24, 0x648185, 16)
        m.cone(
          x,
          y,
          h - 1,
          w + 0.12,
          0.29,
          1,
          0x687974,
          16,
        )
        break
    }
    if ('landing' in fixture) {
      const deck = fixture.landing
      const thickness = use === 'water' ? .28 : .14
      m.box(deck.x - deck.w, deck.y - deck.d, deck.h - thickness, 2 * deck.w, 2 * deck.d,
        thickness, use === 'water' ? wood : iron)
    }
    m.part(start, fixture)
  }
  // From the cutting yard to the kiln. Doors face the hardstand and log stacks.
  for (const { x, y } of timberPiles) {
    const m = cell(x, y)
    m.material = 3
    for (const a of [-2.3, 2.3]) m.sheet(x + a, y + 3, 0.012, 0.52, 7, 0xb69a72)
  }
  // Sawn boards leave the hall in banded packs. The loading apron and
  // gantry stripe show the route between the roller door and the truck.
  const mill = cell(-8, -72)
  mill.material = 8
  mill.sheet(-9.4, -75, 0.018, 6.4, 6, 0x978b72)
  for (const sign of [-1, 1]) {
    const y = -72 + sign * 2.18
    mill.box(-9.52, y - 0.08, 0.01, 0.24, 0.16, 4.39, iron)
    for (let k = 0; k < 4; k++) mill.box(-9.26, y - 0.14, 0.41 * k, 0.32, 0.29, 0.4, k % 2 ? iron : 0xe6a134)
    for (let i = 0; i < 6; i++) mill.sheet(-8.85 + 0.92 * i, y - 0.08, 0.034, 0.51, 0.16, 0xffc752)
  }
  mill.box(-9.55, -74.65, 3.91, 0.83, 5.3, 0.22, 0xba4b30)
  const boards = mill.data.length
  for (let i = 0; i < 8; i++)
    mill.box(-7.94, -80.4, 0.05 + i * 0.16, 2.68, 4.55, 0.14, i % 2 ? 0xca955b : 0xb9834d)
  for (const y of [-79.5, -77.07]) mill.box(-7.97, y, 0.04, 2.75, 0.12, 1.31, iron)
  mill.part(boards)
  for (let j = 0; j < 2; j++) {
    const start = mill.data.length
    mill.box(-8 + j * 1.3, timberY - 1.18, 0, 1.23, 2.35, 1.58, 0x915731)
    for (const z of [0.31, 1.25]) mill.box(-8.04 + j * 1.3, timberY - 1.22, z, 1.31, 2.43, 0.11, wood)
    for (let i = 0; i < 5; i++) mill.box(-8 + j * 1.3 + i * 0.25, timberY - 1.18, 1.58, 0.234, 2.35, 0.066, 0xc89960)
    mill.part(start)
  }
  // Galvanised troughs at the low end of the two holding pens.
  for (const [x, y] of [
    [-27, 107],
    [-13, 511],
  ]) {
    const m = cell(x, y)
    m.material = 8
    m.box(x - 2, y - 0.61, 0, 4, 1.22, 0.78, tin)
    m.sheet(x - 1.91, y - 0.53, 0.8, 3.82, 1.06, 0x39635e)
    for (let j = -2; j <= 2; j++) m.box(x + j * 0.94, y - 0.64, 0.06, 0.085, 1.28, 0.7, iron)
  }
  for (const [x, y, w, d, use] of fields)
    if (use === 'hay') hayfield(cell, x, y, w, d, randomStream(9342 + x * 17 + y))
  const harvest = randomStream(8231)
  for (const crop of crops) {
    if (crop.orchard) orchardTree(cell, crop, harvest)
    else {
      const m = cell(crop.x, crop.y)
      m.object(() => hayRoll(m, crop.x, crop.y))
    }
  }
  for (const plant of vegetables) vegetable(cell, plant)
  for (const { x, y, w, d, h, apple } of appleBins) {
    const m = cell(x, y)
    m.material = 0
    m.object(() => appleBin(m, x, y, 2 * w, 2 * d, h, apple))
  }
  landing(cell)
  for (const { x, y, z, surface } of pads) {
    if (surface) continue
    const m = cell(x, y, 1)
    m.material = 0
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6,
        b = x + 6.55 * Math.cos(a),
        d = y + 6.55 * Math.sin(a)
      m.cone(b, d, z, 0.15, 0.117, 0.05, iron, 6)
      m.cone(b, d, z + 0.05, 0.09, 0.078, 0.05, 0xb8ffd2, 6)
    }
  }
}
