import { timberLots } from './lostTimber.ts'
import { timberHouse } from './buildings/timber.ts'
import { receiving, signalBox } from './blackwood.ts'
import { lineFrames, lines } from './access.ts'
import { landingPad, Mesh, riversideBuilding } from './geometry.ts'
import { blocks, houses, homes } from './district.ts'
import { gallery } from './reservoir.ts'
import { watchCabin, hoistHouse, freightBuilding, trailWashroom } from './buildings/outposts.ts'
import { watchHouse, washHouse } from './lookout.ts'
import { streetBuilding } from './town.ts'
import { at } from './buildings/structure.ts'
import { exterior } from './buildings/facades.ts'
import type { Lot } from './buildings/inventory.ts'
import { liveRooms } from './buildings/liveRooms.ts'
import { indoorLight, lightCapacity, lightScale, lightWindows } from './buildings/windowLights.ts'
import { ground, pads } from './valley.ts'
import { cottages } from './lake.ts'
import type { Tile } from './region.ts'

const street = new Map(blocks.map((b) => [b.lot, b]))
const village = new Map(houses.map((b)=>[b.lot,b]))
export const lots = [...cottages, ...street.keys(), ...village.keys(), ...homes, watchHouse.lot, washHouse, ...gallery, receiving.lot, signalBox.lot, ...timberLots]
// Blackwood has at most two storeys per address.
const circuits = new Map(lots.map((lot, i) => [lot, i * 2]))
if (circuits.size * 2 > lightCapacity) throw Error('Not enough building light switches')
export const circuitFor = (lot: Lot) => circuits.get(lot)!
export const cottageRooms = () => liveRooms(lots, ground, (m, lot) => {
  facade(m, lot)
  const circuit = circuitFor(lot)
  lightWindows(m.data, lot, circuit)
  return indoorLight + circuit / lightScale
})

function facade(m: Mesh, l: Lot) {
  const building = street.get(l)
  const house = village.get(l)
  if (l === receiving.lot || l === signalBox.lot) freightBuilding(m, l)
  else if (timberLots.includes(l)) timberHouse(m, l)
  else if (l === washHouse) trailWashroom(m)
  else if (building || house || l === watchHouse.lot || gallery.includes(l)) {
    if (l === watchHouse.lot) watchCabin(m)
    else if (gallery.includes(l)) hoistHouse(m, l)
    else if (building) streetBuilding(() => m, building)
    else riversideBuilding(m, house!)
    const pad = pads.find((p) => p.surface === 'roof' && p.x === l.x && p.y === l.y)
    if (pad) landingPad(m, pad)
    lineFrames(() => m, lines, l)
  } else at(m, l.x, l.y, l.z, l.turn, () => m.stamp(exterior(l.id, l.metal)))
}

// Only tiles with occupied buildings exchange a roof for an interior.
const tileSize = 64
const sites = new Map<number, { i: number; j: number; lots: typeof cottages }>()
for (const l of lots) {
  const i = Math.floor(l.x / tileSize), j = Math.floor(l.y / tileSize)
  const key = i * 2048 + j
  if (!sites.has(key)) sites.set(key, { i, j, lots: [] })
  sites.get(key)!.lots.push(l)
}
export const lakeBuildings = {
  tileSize,
  cells: [...sites.values()],
  tile(i: number, j: number) {
    const m: Tile = new Mesh()
    m.facades = new Map()
    for (const l of sites.get(i * 2048 + j)!.lots) {
      const start = m.data.length / 5
      facade(m, l)
      m.facades.set(l, [start, m.data.length / 5])
    }
    return m
  },
}
