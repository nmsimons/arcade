import { dinghy } from './boats.ts'
import { dam, penstock, jettyDeck, skiff, fishingPier } from './valley.ts'
import type { Cell, Mesh } from './geometry.ts'
import type { Point } from './flight.ts'

export function spillway(cell: Cell) {
  const hall = cell(-678, 35)
  hall.material = 8
  const pipes = [{}, {}]
  for (let i = 1; i < penstock.length; i++) {
    const a = penstock[i - 1],
      b = penstock[i]
    for (const s of [-1, 1]) {
      const start = hall.data.length
      const p = (v: typeof a): Point => [v.x + s * 0.58, v.y - s * 0.99, v.h - 0.95]
      hall.tube(p(a), p(b), 0.89, 0x617478, 9)
      if (i % 3 === 1) {
        const [x, y, z] = p(a)
        hall.tube([x, y, z], [x + 0.19, y + 0.11, z - 0.02], 0.99, 0x435054, 9)
      }
      hall.part(start, pipes[s < 0 ? 0 : 1])
    }
    if (i % 3 === 1) hall.box(a.x - 1.15, a.y - 1.64, -1, 2.3, 3.28, a.h - 0.3, 0xaea895)
  }
  const valve = penstock[0]
  const chamber = hall.data.length
  hall.box(valve.x - 2, valve.y - 2, -1, 4, 4, valve.h + 1, 0x7f8075)
  hall.box(valve.x - 2.3, valve.y - 2.3, valve.h, 4.6, 4.6, 0.23, 0x985634)
  // The pipe chamber has a lockable inspection panel facing the track.
  hall.box(valve.x-.78,valve.y+2,1.05,1.56,.12,1.35,0x425861)
  hall.box(valve.x-.69,valve.y+2.12,1.14,1.38,.065,1.17,0xb6b7ac)
  hall.box(valve.x+.39,valve.y+2.18,1.53,.11,.09,.42,0xd78e32)
  hall.part(chamber)
  const { x, y } = dam
  const crest = dam.crest - .42
  const m = cell(x, y)
  const concrete = 0xb5ab94,
    cap = 0xdad6bd,
    steel = 0x394448
  m.material = 8
  const wall = m.data.length
  m.box(x - 2, y - 35, -1, 4, 70, crest + 1, concrete)
  for (let i = -35; i < 35; i += 5) {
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
    if(i>=-30 && i<30) for (const s of [-1, 1]) {
      const start=Math.abs(i)===15?2.04:0, end=Math.abs(i+5)===15?2.04:0
      if (i===25)m.box(x+s*2.2-.09,a+4.75,crest+.3,.18,.25,1.05,steel)
      m.box(x + s * 2.2 - 0.09, a+start, crest + 0.3, 0.18, 0.25, 1.05, steel)
      m.box(x + s * 2.2 - 0.06, a+start, crest + 1.28, 0.12, 5-start-end, 0.12, 0xe29d35)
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
  m.part(wall, dam)
  for (const s of [-1, 1]) {
    // Short vehicle barriers leave the centre open for people on foot.
    const stop = y + s * 28
    for (const side of [-1, 1]) {
      m.box(x + side * 1.86 - 0.16, stop - 0.16, crest, 0.32, 0.32, 2.6, cap)
      m.box(x + side * 1.86 - 0.19, stop - 0.19, crest + 2.6, 0.38, 0.38, 0.31, 0xf8a233)
    }
    for (const side of [-1, 1]) for (let i=0;i<3;i++)
      m.box(x+side*(1.02+i*.32)-.16,stop-.09,crest+1.24,.32,.18,.28,i%2?steel:0xffc049)
  }
}

export function jetty(m: Mesh) {
  const wood = 0x845b39
  m.material = 0
  for (const x of jettyDeck.sides) {
    const beam = m.data.length
    m.box(x, -19.54, -0.21, 0.14, 8.78, 0.3, wood)
    m.part(beam, jettyDeck)
    for (const y of jettyDeck.rows) {
      const post = m.data.length
      m.cone(x, y, -1.2, 0.135, 0.135, 1.8, wood, 8)
      m.cone(x, y, 0.54, 0.145, 0.145, 0.08, 0xf7e1aa, 8)
      m.part(post)
    }
  }
  const planks = m.data.length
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
  m.part(planks, jettyDeck)
  // Moored aluminium skiff, with ribs, thwarts, gunwales and an outboard.
  const boat = m.data.length
  const { x, y } = skiff
  m.transform = ([a, b, h]) => [x + b, y - a, h - 1]
  dinghy(m)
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
  m.part(boat, skiff)
}

export function anglingDeck(cell: Cell) {
  const {left,right,end,shore,rows,sides,cap,height,radius} = fishingPier
  const m=cell(left,end)
  m.material=0
  const count = Math.round((shore-end)/.35)
  const span = (shore-end)/count
  for(const x of sides) {
    const beam = m.data.length
    m.box(x-.065,end,height-.27,.13,shore-end,.19,0x7c5940)
    m.part(beam, fishingPier)
    for (const y of rows) {
      const post = m.data.length
      m.cone(x,y,-1.48,radius,radius,cap+1.48,0x77563a,7)
      m.cone(x,y,cap-.04,radius,radius,.04,0xe3bd86,7)
      m.part(post)
    }
  }
  const planks = m.data.length
  for(let i=0;i<count;i++)
    m.box(left,end+i*span,height-.09,right-left,span-.012,.09,i%7===2?0xb38655:0xbe945e)
  m.part(planks, fishingPier)
}
