import { designFor, type TownDesign } from './town.ts'
import { path } from './curves.ts'
import { buildBay, type Bay } from './garages.ts'
import { coast } from './streets.ts'
import { createGround } from './ground.ts'
import { lot, access, apronWidth } from './frontage.ts'
import plan from './the-crossing.json' with { type: 'json' }
import { CITY, roadFootprints } from '../cityPlan.ts'
import { clear, distance } from '../navigation.ts'
import { createWallIndex } from '../spatial.ts'
import type { Vector2, Wall } from '../types'

export const level = plan
export type Site = keyof typeof plan.sites
export const point = ([x, y]: number[]): Vector2 => ({ x, y })
export const site = (id: Site) => point(plan.sites[id])
export const labels: Record<Site, string> = {
  base: 'Camp Larch',
  hospital: 'Civic Hospital',
  checkpoint: 'Central Bridge',
  west: 'West Locks',
  controls: 'Motor House',
  terminal: 'Meridian Ferry',
  freight: 'Freight Yards',
  quay: 'Quay',
  garage: 'Field Garage',
  clinic: 'Orchard Clinic',
  relay: 'Signal Hill',
}
export const sites = Object.keys(labels) as Site[]
export type Structure = Wall & { kind: string; setback?: number; design?: TownDesign }
const { width, height, river } = plan
export const spans = [
  [river.locks, 52],
  [river.central, 118],
  [river.east, 110],
]
export const eastGate = { x: river.east - 55, y: river.north + 140, width: 110, height: 24 }
export { coast }
export const districtAt = ({ x, y }: Vector2) =>
  plan.districts.find(([a, b, w, h]) => x >= +a && x < +a + +w && y >= +b && y < +b + +h)?.[4] ?? 'South River County'

export type TerrainData = { shells: number[][]; rubble: number[][]; rough: number[][] }
export type StreetLayout = Partial<TerrainData> & { dirtRoads?: number[] } & Pick<
    typeof plan,
    'roads' | 'frontages' | 'streetParking'
  >

export function createRegion(layout: StreetLayout = level) {
  const [ox, oy] = plan.cityOrigin
  const offset = (r: Wall) => ({ x: r.x + ox, y: r.y + oy, width: r.width, height: r.height })
  const roads: Wall[] = roadFootprints()
    .map(offset)
    .filter(
      (r) =>
        !layout.roads.some(
          ([x, y, u, v]) =>
            (r.width > r.height &&
              y === v &&
              y === r.y + r.height / 2 &&
              Math.min(x, u) < r.x + r.width &&
              Math.max(x, u) > r.x) ||
            (r.height > r.width &&
              x === u &&
              x === r.x + r.width / 2 &&
              Math.min(y, v) < r.y + r.height &&
              Math.max(y, v) > r.y),
        ),
    )
  const lines = roads.map(({ x, y, width: w, height: h }) =>
    w > h ? [x, y + h / 2, x + w, y + h / 2, h] : [x + w / 2, y, x + w / 2, y + h, w],
  )
  const dirtLines = new Set<number[]>()
  const dirtRoads = new Set(layout.dirtRoads)
  const streetIds = new Map<number[], number>()
  const streetLines = layout.roads.flatMap((line, index) => {
    const { parts } = path(line)
    for (const part of parts) streetIds.set(part, index)
    if (dirtRoads.has(index)) for (const part of parts) dirtLines.add(part)
    return parts
  })
  lines.push(...streetLines)
  for (const [x, y, u, v, w] of streetLines) {
    if (x !== u && y !== v) {
      const length = Math.hypot(u - x, v - y)
      // Extend the ends into the joining pavement to close the outer corner.
      const width = length + w * 0.5
      roads.push({ x: (x + u - width) / 2, y: (y + v - w) / 2, width, height: w, angle: Math.atan2(v - y, u - x) })
      continue
    }
    roads.push({
      x: Math.min(x, u) - w / 2,
      y: Math.min(y, v) - w / 2,
      width: Math.abs(x - u) + w,
      height: Math.abs(y - v) + w,
    })
  }
  const blocks: Structure[] = []
  for (const b of CITY.buildings) {
    blocks.push({ ...offset(b.streetFootprint ?? b), kind: b.civicWing ? 'hospital' : b.kind })
  }
  for (const r of CITY.ruins)
    for (const wall of [...r.walls, ...r.roofRemnants]) {
      blocks.push({ ...offset(wall), kind: 'ruin' })
    }
  for (const [kind, x, y, w, h] of plan.compounds) {
    blocks.push({ kind: String(kind), x: +x, y: +y, width: +w, height: +h })
  }
  for (const b of blocks) b.design = designFor(b)
  const vehicles: Structure[] = []
  const garages: Bay[] = []
  const mobilePads: Wall[] = []
  for (const { street, lots } of layout.frontages) {
    for (const [kind, along, side, w, h] of lots) {
      const b = lot(layout.roads[street], String(kind), +along, +side, +w, +h)
      if (kind === 'garage' || kind === 'mobile') garages.push(buildBay(b, blocks, vehicles))
      else {
        b.design = designFor(b, street, +along)
        blocks.push(b)
      }
      if (kind === 'mobile')
        mobilePads.push(lot(layout.roads[street], 'apron', +along, Math.sign(+side) * 0.01, +w, +h + Math.abs(+side)))
    }
  }
  const buildings = blocks.filter((b) => b.kind !== 'ruin' && b.kind !== 'crane' && b.kind !== 'bayWall')
  for (const [x, y, cols, rows] of plan.containerYards) {
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        if ((i + j * 3) % 8 === 4) continue
        blocks.push({ kind: 'container', x: x + i * 94, y: y + j * 54, width: 72, height: 29, impactMaterial: 'metal' })
      }
  }
  for (const { x, y, stock } of plan.railway.sidings) {
    stock.forEach((kind, i) =>
      vehicles.push({ kind, x: x - 15, y: y + 116 * i, width: 30, height: 109, impactMaterial: 'metal' }),
    )
  }
  // Keep the hospital and camp courtyards fixed. Curbside parking uses
  // the same street-relative frame as the buildings across the street.
  const parking = plan.parking.map(([x, y, row]) => ({
    x: +x - 3.5,
    y: +y - 4.5,
    width: String(row).length * 24,
    height: 44,
    angle: 0,
    setback: 0,
    row: String(row),
  }))
  for (const [street, along, side, row] of layout.streetParking) {
    parking.push({
      ...lot(layout.roads[+street], 'parking', +along, +side, String(row).length * 24, 44),
      row: String(row),
    })
  }
  for (const bay of parking) {
    for (const [i, code] of [...bay.row].entries()) {
      if (code === '.') continue
      const offset = 24 * i + 12 - bay.width / 2
      vehicles.push({
        kind: code === 'w' ? 'wreck' : code === 'a' ? 'ambulance' : 'car',
        x: bay.x + bay.width / 2 + Math.cos(bay.angle) * offset - 8.5,
        y: bay.y + bay.height / 2 + Math.sin(bay.angle) * offset - 17.5,
        width: 17,
        height: 35,
        angle: bay.angle,
        impactMaterial: 'metal',
      })
    }
  }
  // Reproducible copses. A change to the scenery seed cannot move a patrol
  // or consume combat randomness. Keep service lanes and objective pads clear.
  let seed = 217
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const tracks = plan.railway.sidings.map(({ x }) => ({
    x: x - 18,
    y: plan.railway.head,
    width: 36,
    height: height - plan.railway.head,
  }))
  const solids = [...blocks, ...vehicles]
  const doors = buildings.flatMap((b) => {
    const door = access(b, lines, solids)
    return door ? [{ ...door, kind: b.kind, design: b.design }] : []
  })
  const drives = doors.map((d) => {
    const width = apronWidth(d.kind, d.span, d.design)
    return {
      x: d.x - (Math.sin(d.angle) * d.run) / 2 - width / 2,
      y: d.y + (Math.cos(d.angle) * d.run) / 2 - d.run / 2,
      width,
      height: d.run,
      angle: d.angle,
    }
  })
  const branches = plan.railway.branches.flatMap((points) =>
    points.slice(1).map(([u, v], i) => {
      const [x, y] = points[i],
        width = Math.hypot(u - x, v - y)
      return { x: (x + u - width) / 2, y: (y + v) / 2 - 18, width, height: 36, angle: Math.atan2(v - y, u - x) }
    }),
  )
  const pondBeds = plan.ponds.map(([x, y, w, h]) => ({ x: x - w, y: y - h, width: w * 2, height: h * 2 }))
  const occupied = createWallIndex([...solids, ...roads, ...tracks, ...drives, ...mobilePads, ...branches, ...pondBeds])
  const pads = sites.map(site)
  for (let i = 0; i < 215; i++) {
    const cx = random() * width,
      cy = random() * height
    for (let j = 0; j < 16; j++) {
      const x = cx + random() * 360 - 180,
        y = cy + random() * 290 - 145
      if (
        x < 40 ||
        y < 40 ||
        y > height - 40 ||
        x > coast - 40 ||
        (y > river.north - 42 && y < river.south + 52) ||
        (x > 3670 && x < 4695 && y > 780 && y < 1460) ||
        (x > ox - 50 && x < ox + 1600 + 50 && y > oy - 50 && y < oy + 1150) ||
        (x > 5400 && y > 3600) ||
        plan.orchards.some(([u, v, w, h]) => x > u - 20 && y > v - 20 && x < u + w + 20 && y < v + h + 20) ||
        pads.some((p) => distance(p, { x, y }) < 150)
      )
        continue
      if (!clear({ x, y }, { x, y }, occupied({ x, y }, 45), 42)) continue
      const size = 19 + random() * 13
      blocks.push({ kind: 'pine', x: x - size / 2, y: y - size / 2, width: size, height: size, impactMaterial: 'wood' })
    }
  }
  // Water stops wheels but does not stop fire. The narrow western deck is
  // deliberately too small for the convoy or a tank's 56-unit footprint.
  const banks: Wall[] = [{ x: coast, y: 0, width: width - coast, height }]
  let left = 0
  for (const [x, w] of spans) {
    banks.push({ x: left, y: river.north, width: x - w / 2 - left, height: river.south - river.north })
    left = x + w / 2
  }
  banks.push({ x: left, y: river.north, width: width - left, height: river.south - river.north })
  for (const [x, y, rx, ry] of plan.ponds) {
    // Short horizontal chords approximate the waterline to within a wheel.
    const step = ry / 14
    for (let i = -14; i < 14; i++) {
      const half = rx * Math.sqrt(1 - ((i + 0.5) / 14) ** 2)
      banks.push({ x: x - half, y: y + i * step, width: 2 * half, height: step })
    }
  }
  const aprons = [
    ...mobilePads,
    { x: 4259, y: 1129, width: 268, height: 56 },
    { x: 3726, y: 1191, width: 72, height: 45 },
  ]
  // Include the connection from the end of the parking spaces to the street.
  const bays = parking.map(({ x, y, width, height, setback, angle }) => ({
    x: x - 2 - (Math.sin(angle) * setback) / 2,
    y: y + ((Math.cos(angle) - 1) * setback) / 2,
    width: width + 4,
    height: height + setback,
    angle,
  }))
  const terrain: TerrainData = {
    shells: layout.shells ?? plan.shells,
    rubble: layout.rubble ?? plan.rubble,
    rough: layout.rough ?? plan.rough,
  }
  const ground = createGround(lines, [...drives, ...bays, ...aprons, ...tracks, ...branches], terrain, dirtLines)
  return {
    blocks,
    roads,
    lines,
    streetLines,
    streetIds,
    dirtLines,
    branches,
    banks,
    terrain,
    ...ground,
    aprons,
    vehicles,
    parking,
    garages,
    doors,
    near: createWallIndex(blocks, 320),
  }
}
export type Region = ReturnType<typeof createRegion>
