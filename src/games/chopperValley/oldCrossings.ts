import type { Cell, Mesh } from './geometry.ts'
import type { Day } from './daybook.ts'
import { riverLevel } from './canyon.ts'
import { dam } from './lake.ts'

// The old road ran roughly north to south. Two surviving piers line up
// across each channel. The sets of oak piles belong to a different era.
export const oldRoutes = {
  crossing: { x: 957, y: -6, z: riverLevel(957), pierX: 930, pierY: 3, pileX: 956, pileY: -8, rockX: 980, rockY: -19 },
  channel: { x: -1280, y: 183, z: dam.pool, pierX: -1250, pierY: 183, pileX: -1310, pileY: 178, rockX: -1282, rockY: 191 },
}
export type OldRoute = keyof typeof oldRoutes
export const pierOffset = 8

export function pencilledRoute(day?: Day) {
  const marked = day?.jobs.find(j => j.visits >= 2 && (j.terms?.pass === 'crossing' || j.terms?.pass === 'channel'))
  const route = marked?.terms?.pass ?? day?.morning.season?.keepsakes?.survey
  return route === 'crossing' || route === 'channel' ? oldRoutes[route] : undefined
}

type Relic = { x: number; y: number; top: number; water: number; w: number; d: number; kind: 'stone' | 'wood' | 'rock' }
function remains({ z, pierX, pierY, pileX, pileY, rockX, rockY }: typeof oldRoutes[OldRoute]) {
  const list: Relic[] = []
  for (const s of [-1, 1]) {
    list.push({ x: pierX, y: pierY + s * pierOffset, top: z + 1.32, water: z, w: 2.2, d: 1.54, kind: 'stone' })
    for (let n = 0; n < 3; n++) list.push({ x: pileX + s * 1.75, y: pileY + n * 3.5, top: z + .8 + n * .14,
      water: z, w: .46, d: .46, kind: 'wood' })
  }
  for (const [dx, dy, size] of [[1,0,1.8],[-1.8,1,1.4],[-3.6,-1,.85],[2.6,-3,.88],[3.5,-1.5,1.06]])
    list.push({ x: rockX + dx, y: rockY + dy, top: z + size * .75, water: z, w: size, d: size, kind: 'rock' })
  return list
}
const canyon = remains(oldRoutes.crossing), cove = remains(oldRoutes.channel)

// These remain in the valley on every flight. Keep their contacts
// local to the two short stretches of water, including when swimming.
export function relicHeight(x: number, y: number) {
  const relics = x > 926 && x < 986 && y > -24 && y < 14 ? canyon :
    x < -1246 && x > -1314 && y > 171 && y < 197 ? cove : undefined
  if (!relics) return
  for (const r of relics) {
    const dx = Math.abs(x - r.x), dy = Math.abs(y - r.y)
    if (dx > r.w || dy > r.d) continue
    if (r.kind !== 'stone' && dx * dx + dy * dy > r.w * r.w) continue
    return r.top
  }
}

function pier(m: Mesh, { x, y, water, w, d, top }: Relic) {
  // The two pale caps and the iron seats are the aerial clue. From
  // the bank, show the staggered joints and the old high-water line.
  m.box(x - w + .045, y - d + .045, water - 5, w * 2 - .09, d * 2 - .09, 6.21, 0x4a453d)
  m.box(x - w, y - d, water - 5, w * 2, d * 2, 5.18, 0x575c47)
  function course(base: number, height: number, blocks: number, colors: number[]) {
    const width = w * 2 / blocks
    for (let i = 0; i < blocks; i++) for (let j = 0; j < 2; j++)
      m.box(x - w + i * width + .018, y - d + j * d + .018, water + base,
        width - .036, d - .036, height, colors[(i + j) % colors.length])
  }
  course(.21, .37, 4, [0x82796a, 0x746c5e, 0x797867])
  course(.61, .4, 3, [0xa59a84, 0x928775, 0xafa084])
  course(1.04, top - water - 1.04, 3, [0xe2d1a7, 0xc6bb9a, 0xd7cfae])
  for (const side of [-1, 1]) m.box(x + side * 1.47 - .26, y - .69, top, .52, 1.38, .07, 0x63584d)
}

export function oldCrossings(cell: Cell) {
  for (const relics of [canyon, cove]) for (const r of relics) {
    const { x, y, w, water, kind, top } = r
    const m = cell(x, y)
    const material = m.material, start = m.data.length
    m.material = 8
    if (kind === 'stone') pier(m, r)
    else if (kind === 'wood') {
      m.cone(x, y, water - 5, w, w * .96, top - water + 5, 0x825837, 7)
      m.cone(x, y, top - .22, w + .02, w + .02, .13, 0x483c32, 7)
    } else {
      m.cone(x, y, water - .45, w * 1.2, w * .56, top - water + .45, 0x938e80, 6)
    }
    m.part(start)
    m.material = material
  }
}
