import type { GravityPlate } from './gravity.ts'

export const WATER_LEVEL_STEP = 1 / 30
export const waterControlId = (id: string, action: 'fill' | 'drain') => `${id}:${action}`
export interface WaterLevels {
  plates: GravityPlate[]
  pools: { definition: GravityPlate; region: GravityPlate; level: number; pending: number; previousY: number; rise: number }[]
  accumulator: number; revision: number
}

const initialWaterLevel = (plate: GravityPlate) => Math.max(plate.waterMinLevel ?? 0, plate.waterLevel ?? 100)

/** Restoring a save increments the revision even when every surface stayed put. */
export const atInitialWaterLevels = (water: WaterLevels) =>
  water.pools.every(({ level, definition }) => level === initialWaterLevel(definition))

/** Stable runtime rectangles leave the authored reservoir and initial level intact. */
export function createWaterLevels(plates: readonly GravityPlate[]): WaterLevels {
  const pools: WaterLevels['pools'] = []
  const regions = plates.map(definition => {
    if (definition.effect !== 'water') return definition
    const level = initialWaterLevel(definition), region = { ...definition }
    region.h = definition.h * level / 100
    region.y = definition.y + definition.h - region.h
    pools.push({ definition, region, level, pending: 0, previousY: region.y, rise: 0 })
    return region
  })
  return { plates: regions, pools, accumulator: 0, revision: 0 }
}

type Pool = WaterLevels['pools'][number]
/**
 * The level a pool's pumps have reached: its applied level plus the input pending
 * for the next 30 Hz step, held between the low water mark and 100%. Level gauges
 * read it, so they switch on the frame the pumped water reaches their mark.
 */
export function effectiveWaterLevel(pool: Pick<Pool, 'definition' | 'level' | 'pending'>) {
  const minimum = pool.definition.waterMinLevel ?? 0
  const requested = Math.max(minimum, Math.min(100, pool.level + pool.pending))
  return requested < minimum + 1e-8 ? minimum : requested > 100 - 1e-8 ? 100 : requested
}
/** Percentage points per second the pool moves while one pump runs: up for Fill, down for Drain. */
export const waterPumpRate = (plate: Pick<GravityPlate, 'waterRate' | 'waterDrainRate'>, filling: boolean) =>
  filling ? plate.waterRate ?? 10 : plate.waterDrainRate ?? plate.waterRate ?? 10
/** The surface y of a pool's rectangle filled to `level` percent. */
export const waterSurfaceY = (definition: Pick<GravityPlate, 'y' | 'h'>, level: number) => definition.y + definition.h - definition.h * level / 100

/** A scalar waterline, not a fluid grid. Rebuild field geometry at most 30 Hz;
 * idle reservoirs do no geometric work. Opposing pumps cancel. EMP pauses pumps. */
export function advanceWaterLevels(water: WaterLevels, switches: ReadonlyMap<string, boolean>, dt: number) {
  if (!water.pools.length) return false
  for (const pool of water.pools) {
    pool.previousY = pool.region.y; pool.rise = 0
    const direction = Number(!!switches.get(waterControlId(pool.definition.id, 'fill')))
      - Number(!!switches.get(waterControlId(pool.definition.id, 'drain')))
    if (direction) pool.pending += direction * waterPumpRate(pool.definition, direction > 0) * dt
  }
  water.accumulator += dt
  if (water.accumulator + 1e-9 < WATER_LEVEL_STEP) return false
  water.accumulator = 0
  let changed = false
  for (const pool of water.pools) {
    const level = effectiveWaterLevel(pool)
    pool.pending = 0
    if (level === pool.level) continue
    pool.level = level
    pool.region.h = pool.definition.h * level / 100
    pool.region.y = pool.definition.y + pool.definition.h - pool.region.h
    pool.rise = Math.max(0, pool.previousY - pool.region.y)
    changed = true
  }
  if (changed) water.revision++
  return changed
}
