import { dinghy } from './boats.ts'
import { dam, creek, penstock, jettyDeck, skiff, slips, ferryHull } from './valley.ts'
import type { Cell, Mesh } from './geometry.ts'
import type { Point } from './flight.ts'

export function spillway(cell: Cell) {
  const hall = cell(-678, 35)
  hall.material = 8
  for (let i = 1; i < penstock.length; i++) {
    const a = penstock[i - 1],
      b = penstock[i]
    for (const s of [-1, 1]) {
      const p = (v: typeof a): Point => [v.x + s * 0.58, v.y - s * 0.99, v.h - 0.95]
      hall.tube(p(a), p(b), 0.89, 0x617478, 9)
      if (i % 3 === 1) {
        const [x, y, z] = p(a)
        hall.tube([x, y, z], [x + 0.19, y + 0.11, z - 0.02], 0.99, 0x435054, 9)
      }
    }
    if (i % 3 === 1) hall.box(a.x - 1.15, a.y - 1.64, -1, 2.3, 3.28, a.h - 0.3, 0xaea895)
  }
  const valve = penstock[0]
  hall.box(valve.x - 2, valve.y - 2, -1, 4, 4, valve.h + 1, 0x7f8075)
  hall.box(valve.x - 2.3, valve.y - 2.3, valve.h, 4.6, 4.6, 0.23, 0x985634)
  const { x, y, crest, pool } = dam
  for (let i = x; i > x - 352; i -= 16) {
    const m = cell(i, y)
    m.material = 2
    const shore = (u: number, v: number): Point => [u, creek(u) + v, pool]
    m.quad(shore(i, -45), shore(i, 45), shore(i - 16, 45), shore(i - 16, -45), 0x800000)
  }
  const m = cell(x, y)
  const concrete = 0xb5ab94,
    cap = 0xdad6bd,
    steel = 0x394448
  m.material = 8
  m.box(x - 2, y - 46, -1, 4, 92, crest + 1, concrete)
  for (let i = -45; i < 45; i += 5) {
    const a = y + i
    m.quad(
      [x + 2, a, crest],
      [x + 2, a + 5, crest],
      [x + 7.5, a + 5, -1],
      [x + 7.5, a, -1],
      i % 10 ? 0x978e79 : 0xa8a28c,
    )
    m.box(x - 2.4, a, crest, 4.8, 5, 0.35, cap)
    m.box(x - 1.93, a, crest + 0.35, 3.86, 5, 0.07, steel)
    // The deck is a service gallery, with a marked path to the hoists.
    m.sheet(x - 1.86, a, crest + 0.43, 3.72, 0.099, 0x616e69)
    for (const side of [-1, 1]) m.sheet(x + side * 1.64, a, crest + 0.44, 0.11, 5, 0xe6bb55)
    for (const s of [-1, 1]) {
      m.box(x + s * 2.2 - 0.09, a, crest + 0.3, 0.18, 0.25, 1.05, steel)
      m.box(x + s * 2.2 - 0.06, a, crest + 1.28, 0.12, 5, 0.12, 0xe29d35)
    }
    if (i >= -10 && i < 10) {
      m.material = 12
      m.quad(
        [x + 3, a + 0.23, 22],
        [x + 3, a + 4.77, 22],
        [x + 8.24, a + 4.77, -1.18],
        [x + 8.24, a + 0.23, -1.18],
        0x72acaf,
      )
      // A broken lip under each gate, low enough to merge into the outflow.
      for (const s of [-1, 1])
        m.cone(x + 8.45 + s * 0.24, a + 2.5 + s * 1.04, -1.24, 2.17, 0.64, 0.68 + s * 0.13, 0xdbf4e9, 7, 0.83)
      m.material = 8
      m.box(x + 2, a + 0.12, 22, 1.4, 4.76, 2.5, steel)
      m.box(x + 3.38, a + 0.13, 22.19, 0.09, 4.74, 0.17, 0x71766e)
    }
    m.quad([x + 2, a, crest], [x + 8.8, a, 0], [x + 8.8, a + 0.5, 0], [x + 2, a + 0.5, crest], cap)
    for (const b of [a, a + 0.5])
      m.quad([x + 1, b, crest], [x + 2, b, crest], [x + 8.8, b, -1], [x + 1, b, -1], concrete)
  }
  for (const s of [-1, 1]) {
    // Closed maintenance gates at the rock abutments.
    const stop = y + s * 28
    for (const side of [-1, 1]) {
      m.box(x + side * 1.86 - 0.16, stop - 0.16, crest, 0.32, 0.32, 2.6, cap)
      m.box(x + side * 1.86 - 0.19, stop - 0.19, crest + 2.6, 0.38, 0.38, 0.31, 0xf8a233)
    }
    for (let i = -4; i <= 4; i++)
      m.box(x + i * 0.41 - 0.205, stop - 0.1, crest + 1.25, 0.41, 0.2, 0.35, i % 2 ? steel : 0xffc049)
    const a = y + s * 15
    m.box(x - 2.9, a - 2, crest + 0.38, 5.8, 4, 3.6, concrete)
    m.box(x - 2.95, a - 2.1, crest + 2.4, 5.98, 4.2, 1.23, 0x283e46)
    m.box(x - 3.4, a - 2.42, crest + 4, 6.8, 4.84, 0.35, 0xaf492d)
    for (const side of [-1, 1]) {
      m.box(x - 1, a + side * 2 - 0.05, crest + 0.4, 2, 0.1, 2.13, steel)
      m.box(x - 0.06, a + side * 2 - 0.1, crest + 0.4, 0.12, 0.2, 2.13, cap)
    }
    for (const b of [-1.9, 0, 1.9]) m.box(x + 2.98, a + b - 0.1, crest + 2.4, 0.13, 0.2, 1.36, cap)
  }
}

export function jetty(m: Mesh) {
  const wood = 0x845b39
  m.material = 0
  for (const x of jettyDeck.sides) {
    m.box(x, -19.54, -0.21, 0.14, 8.78, 0.3, wood)
    for (const y of jettyDeck.rows) {
      m.cone(x, y, -1.2, 0.135, 0.135, 1.8, wood, 8)
      m.cone(x, y, 0.54, 0.145, 0.145, 0.08, 0xf7e1aa, 8)
    }
  }
  for (let i = 0; i < 32; i++)
    m.box(
      jettyDeck.left,
      jettyDeck.end + i * 0.278,
      jettyDeck.height - 0.11,
      jettyDeck.right - jettyDeck.left,
      0.267,
      0.11,
      [0xc49b69, 0xb98f61, 0xb98f61, 0xbe966b, 0xb58d61][i % 5],
    )
  // Moored aluminium skiff, with ribs, thwarts, gunwales and an outboard.
  const { x, y } = skiff
  m.transform = ([a, b, h]) => [x + b, y - a, h - 1]
  dinghy(m, false)
  m.transform = (p) => p
  // Tie each end to the nearest post. Let the rope sag between contacts.
  for (const s of [-1, 1]) {
    const bow = s < 0
    const rail: Point = bow ? [x - 0.67, y - 1.53, -0.25] : [x - 0.84, y + 1.53, -0.4]
    const post: Point = [jettyDeck.sides[1], jettyDeck.rows[bow ? 0 : 1], 0.44]
    const slack: Point = [(rail[0] + post[0]) / 2, (rail[1] + post[1]) / 2, -0.075]
    m.tube(rail, slack, 0.026, 0xd6bd88, 4)
    m.tube(slack, post, 0.026, 0xd6bd88, 4)
  }
  // Lay the ring across the middle thwart, clear of the walking deck.
  for (let i = 0; i < 16; i++) {
    const p = (i: number): Point => [
      x + 0.37 * Math.sin((i * Math.PI) / 8),
      y + 0.12 + 0.37 * Math.cos((i * Math.PI) / 8),
      -0.428,
    ]
    m.tube(p(i), p(i + 1), 0.099, i % 4 ? 0xff4815 : 0xfff9dd, 5)
  }
}

// At the end of the access road a shallow-draft ferry loads off the slip.
export function ferry(cell: Cell) {
  const { x, y } = ferryHull,
    m = cell(x, y)
  m.material = 0
  for (const { end: lip, shore: end, rows, sides, cap, height } of slips) {
    const side = Math.sign(end - lip)
    const start = Math.min(lip, end),
      length = Math.abs(lip - end)
    m.box(x - 2, start, -1.1, 4, length, height + 1.1, 0x98846a)
    for (let j = 0; j < length; j += 0.44) m.sheet(x - 2, start + j, 0.226, 4, 0.036, 0x614e3a)
    for (const sign of [-1, 1]) {
      m.sheet(x + sign * 1.71 - 0.06, start, 0.23, 0.12, length, 0xffca55)
      const post = sides[sign > 0 ? 1 : 0]
      for (const row of rows) {
        m.cone(post, row, -1, 0.155, 0.14, cap + 0.93, 0x58452e, 6)
        m.cone(post, row, cap - 0.08, 0.156, 0.16, 0.08, 0xffe4ac, 6)
      }
    }
    for (let j = -3; j <= 3; j++)
      m.sheet(
        x - 0.245 + j * 0.49,
        end - (side > 0 ? 0.65 : 0),
        0.24,
        0.45,
        0.56,
        j % 2 ? 0xfbc551 : 0x33393a,
      )
  }
}
