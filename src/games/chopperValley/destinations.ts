import { receiving } from './blackwood.ts'
import { mainStreet as town, neighbours as houses, riverside as river } from './district.ts'
import { cottages } from './lake.ts'
import { watchHouse } from './lookout.ts'
import type { Lot } from './buildings/inventory.ts'

import { stations as addresses, type StationId } from './story/stations.ts'

type Station = { name: string; x: number; y: number; yaw: number; lot?: Lot; level?: number; height?: number }
const sites = {
  ...town,
  ...houses,
  ...river,
  townBakery: town.bakery,
  orchardHouse: houses.orchard,
  solis: houses.wharf,
  receiving,
  watchHouse,
  westHouse: { name: 'West Cottage', lot: cottages[0] },
  chalet: { name: 'The Chalet', lot: cottages[1] },
  pine: { name: 'Pine Cottage', lot: cottages[2] },
}

export const stations = Object.fromEntries(
  Object.entries(addresses).map(([id, p]) => {
    if (!('building' in p)) return [id, p]
    const b = sites[p.building]
    return [id, { ...p, lot: b.lot, name: b.name + ' · ' + p.name, yaw: p.yaw + b.lot.turn }]
  }),
) as Record<StationId, Station>
