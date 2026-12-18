import { CITY, ROADS } from '../cityPlan.ts'
import { CITY_IMPACTS, isMovableProp } from '../cityLifePlan.ts'
import { createStaticCityWalls } from '../battlefield.ts'
import { vehicleWorld } from '../civilianVehicles.ts'
import type { Vector2 } from '../types'
import { createNavigator, intersects } from '../navigation.ts'
import { buildBay } from '../crossing/garages.ts'
import { createGround } from '../crossing/ground.ts'
import { trafficBody } from '../crossing/traffic.ts'
import type { Structure } from '../crossing/region'
import { designFor } from '../crossing/town.ts'
import { sidewalk } from '../crossing/streets.ts'

// Keep the city grid, the three escape alleys and every drop site. The rear
// yard at spawn and one street-facing workshop become drive-in garages.
export function createDistrict() {
  const lines = [
    ...ROADS.avenues.map((x) => [x, -1200, x, 2300, ROADS.avenueWidth]),
    ...ROADS.streets.map((y) => [-1400, y, 3000, y, ROADS.streetWidth]),
  ]
  const workshop = CITY.buildings.find((b) => b.blockId === '1:1' && b.frontage === 'north')!
  const blocks: Structure[] = CITY.buildings
    .filter((b) => b !== workshop)
    .map((b) => ({ ...b, kind: b.civicWing ? 'hospital' : b.kind }))
  for (const b of blocks) b.design = designFor(b)
  const vehicles: Structure[] = CITY.props
    .filter((p) => isMovableProp(p) || (p.condition === 'burned' && (p.kind === 'car' || p.kind === 'truck')))
    .map((p) => ({
      ...p,
      angle: p.direction === 'south' ? Math.PI : 0,
      kind: p.condition === 'burned' ? 'wreck' : p.kind === 'truck' ? 'ambulance' : 'car',
    }))
  const garages = [
    buildBay({ x: 762, y: 962, width: 76, height: 86, kind: 'garage', angle: Math.PI, setback: 16 }, blocks, vehicles),
    buildBay({ ...workshop, kind: 'garage', angle: Math.PI, setback: 16 }, blocks, vehicles),
    ...[
      [448, 738],
      [1212, 378],
    ].map(([x, y]) =>
      buildBay({ x: x - 26, y, width: 52, height: 104, kind: 'mobile', angle: 0, setback: 16 }, blocks, vehicles),
    ),
  ]
  const cuts = [
    ...CITY.driveways,
    ...CITY.alleys,
    ...garages.map((b) => ({ x: b.x - 26, y: b.y - 56, width: 52, height: 112 })),
  ]
  const shells = CITY_IMPACTS.map(({ x, y, r }) => [x, y, r])
  const rubble = CITY.ruins.flatMap((r) => r.rubble).map((b) => [b.x + 6, b.y + 6, 10, 10])
  // The district is paved between buildings. Keep the Crossing tire
  // response on curbs and shell holes, with level cuts into the alleys.
  const paving = CITY.blocks.map((b) => ({
    x: b.x + sidewalk,
    y: b.y + sidewalk,
    width: b.width - 2 * sidewalk,
    height: b.height - 2 * sidewalk,
  }))
  const ground = createGround(lines, [...cuts, ...paving], { shells, rubble, rough: [] })
  const loose = CITY.lots.filter((lot) => lot.kind === 'grass' || lot.kind === 'vacant')
  function sample(p: Vector2) {
    const surface = ground.sample(p)
    return loose.some((lot) => intersects(p, p, lot)) ? { ...surface, loose: true } : surface
  }
  const walls = createStaticCityWalls(blocks)
  const world = vehicleWorld(walls, (p) => sample(p).roughness)
  return {
    blocks,
    lines,
    garages,
    cuts,
    shells,
    vehicles,
    walls,
    world,
    sample,
    jeepScale: ground.jeepScale,
    route: createNavigator(walls),
  }
}
export type District = ReturnType<typeof createDistrict>

export function districtTraffic(region: District) {
  const models = region.vehicles.map((model, index) => ({ model, index, body: trafficBody(model, index) }))
  return { models, cars: models.map((m) => m.body) }
}
