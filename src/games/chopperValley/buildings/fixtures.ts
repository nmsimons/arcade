import { worldPoint, worldVector } from './axes.ts'
import { bayCentres } from './dimensions.ts'
import { bays, buildings, canopyPosts, type BuildingId, type Envelope, type Lot } from './inventory.ts'

export const woodpile = { width: 2.4, depth: 1.1, height: 1.73 }
export const canopyTrim = { fascia: 0.061, beam: 0.07, drop: 0.32, inset: 0.24, base: 0.14 }
export const bollard = { inset: 0.19, depth: 0.55, radius: 0.091, height: 0.86 }
export const pipe = { ends: [-1, 1], length: 1.2, radius: 0.29, height: 0.76 }
export const lodgeLobby = { width: 6.6, depth: 3, height: 9.5, rise: 3.55 }

export function shopWindows(width: number) {
  const span = width / 2 - 1.48
  return { span, centre: 1.25 + span / 2, depth: 0.96, height: 2.91 }
}

// Bottom left corner and full dimensions in the shop's front wall plane.
export const shopStock = {
  produce: { x: 1.5, y: 1.23, w: 0.77, d: 0.66, h: 0.76, count: 4, spacing: 0.8 },
  hardware: { x: -5, y: 1.25, w: 3.36, d: 0.53, h: 1.036 },
  post: { x: 1.56, y: 1.16, w: 2.63, d: 0.59, h: 1.43 },
}

// The porch starts at the front wall, or at the end of an enclosed lobby.
export function porchPlan(id: BuildingId) {
  const b = buildings[id]
  if (id === 'lodge') return { width: 5.7, depth: 2.5, height: 3.05, lobby: lodgeLobby.depth }
  if (b.group === 'Homes & lodging' && !b.bay && id !== 'chalet')
    return { width: id === 'flats' ? 3.9 : b.width - 0.24, depth: id === 'cabin' ? 1.7 : 2.12, height: 2.74, lobby: 0 }
  if (id === 'school') return { width: 5.95, depth: 2.7, height: 2.96, lobby: 1.9 }
  if (id === 'hospital' || id === 'surgery') return { width: 7.6, depth: 5.3, height: 3.74, lobby: 0 }
  if (id === 'ward') return { width: 4.9, depth: 2.3, height: 3.01, lobby: 0 }
  if (id === 'wharf' || id === 'mess') return { width: b.width, depth: 2.67, height: 2.79, lobby: 0 }
}

type Fixture = { x: number; y: number; w: number; d: number; h: number; pillar?: boolean }

// Custom exteriors can borrow a cabin or shop floor plan. Only the pilot's
// home and the three school buildings use a custom interior in a stock shell.
export function fixturePlan(id: BuildingId, envelope?: Envelope) {
  if (envelope && !['pilot', 'ready', 'maintenance', 'briefing'].includes(envelope.use ?? '')) return []
  const b = buildings[id], front = b.depth / 2
  const fixtures: Fixture[] = []
  function box(x: number, y: number, w: number, d: number, h: number, pillar = false) {
    fixtures.push({ x, y, w, d, h, pillar })
  }
  if (id === 'cabin') {
    // The whole lean-to is below head height. Include the projecting lip
    // and both side beams, even where the upper row of logs is narrower.
    const half = (woodpile.depth + canopyTrim.fascia) / 2
    box(-b.width / 2 - half, 0, half, woodpile.width / 2 + canopyTrim.beam, woodpile.height)
  }
  const porch = porchPlan(id)
  if (porch) {
    const y = front + porch.lobby + porch.depth - canopyTrim.inset
    for (const x of canopyPosts(porch.width))
      box(x, y, canopyTrim.base, canopyTrim.base, porch.height - canopyTrim.drop, true)
  }
  if (b.bay && b.bay !== 'stock' && id !== 'barn') {
    const offset = bays[b.bay].width / 2 + bollard.inset
    for (const x of bayCentres(b))
      for (const side of [-1, 1])
        box(x + side * offset, front + bollard.depth, bollard.radius, bollard.radius, bollard.height)
  }
  if (b.group === 'Main Street' && !b.bay) {
    // Keep the recessed entrance open between the projecting display windows.
    const { centre, span, height, depth } = shopWindows(b.width)
    for (const side of [-1, 1])
      box(side * centre, front + depth / 2, span / 2 + 0.12, depth / 2, height)
    if (id === 'produce' || id === 'hardware' || id === 'post') {
      const stock = shopStock[id]
      const width = stock.w + ('count' in stock ? stock.spacing * (stock.count - 1) : 0)
      box(stock.x + width / 2, front + stock.y + stock.d / 2, width / 2, stock.d / 2, stock.h)
    }
  }
  if (id === 'pump') {
    const half = (pipe.length + pipe.radius) / 2
    for (const y of pipe.ends) box(b.width / 2 + half, y, half, pipe.radius, pipe.height + pipe.radius)
  }
  return fixtures
}

export function exteriorFixtures(lot: Lot) {
  // All lots face cardinal streets. A quarter turn swaps the half extents.
  return fixturePlan(lot.id, lot.envelope).map(({ x, y, w, d, h, pillar }) => {
    const span = worldVector(lot, w, d)
    return { ...worldPoint(lot, x, y), w: Math.abs(span.x), d: Math.abs(span.y), h: lot.z + h, pillar }
  })
}
