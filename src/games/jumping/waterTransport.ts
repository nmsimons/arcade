import type { GravityField } from './gravity.ts'
import { clippedPolygonArea, playerSwimStrength, playerWaterHull } from './gravity.ts'
import { moveBody } from './geometry.ts'
import type { Platform, Player } from './model.ts'
import { playerCollisionOutline, playerContactBody, translatePlayer } from './playerContacts.ts'
import type { ContactWorld } from './playerContacts.ts'
import { playerTurnAngle } from './ropeGravity.ts'
import type { WaterLevels } from './waterLevel.ts'
import { effectiveWaterLevel, waterSurfaceY } from './waterLevel.ts'

type Pool = WaterLevels['pools'][number]

/** The part of a pump stroke already registered by the gauges between field updates. */
export const pendingRise = (pool: Pool) => pool.pending
  ? pool.region.y - waterSurfaceY(pool.definition, effectiveWaterLevel(pool)) : 0

function displacedRise(player: Player, water: WaterLevels, field: GravityField, pending: boolean) {
  if (player.grounded || player.hang || player.mantle || player.climbing
    || player.jumpLift || player.waterJump || !playerSwimStrength(field, player)) return 0
  const hull = playerWaterHull(player)
  let area = 0, rise = 0
  for (const pool of water.pools) {
    const index = water.plates.indexOf(pool.region)
    if (!(field.mask & 1 << index)) continue
    const bottom = pool.definition.y + pool.definition.h
    const wet = clippedPolygonArea(hull, pool.region.x, pending ? pool.region.y : pool.previousY, pool.region.x + pool.region.w, bottom)
    area += wet; rise += wet * (pending ? Math.max(0, pendingRise(pool)) : pool.rise)
  }
  return area ? rise / area : 0
}

/** Draw only the lift already earned by a swimmer, stopping at a roof. Draining
 * water and loose props move through buoyancy alone, with no carry to add. */
export function pendingSwimmerLift(player: Player, water: WaterLevels, field: GravityField, platforms: readonly Platform[]) {
  const rise = displacedRise(player, water, field, true)
  if (!rise) return 0
  const body = playerContactBody(player, true)
  const safe = moveBody([body.x, body.y], [body.x, body.y - rise], platforms,
    body.height, player.inverted ? -1 : 1, playerTurnAngle(player), body.outline)
  return Math.max(0, Math.min(rise, body.y - safe.y))
}

/** Buoyancy settles motion relative to the pool. Carry its displaced body with
 * the rising waterline first, so damping cannot leave a surface swimmer behind. */
export function carryWithRisingWater(player: Player, water: WaterLevels, field: GravityField, world: ContactWorld) {
  if (!water.pools.some(pool => pool.rise > 0)) return
  const rise = displacedRise(player, water, field, false)
  if (!rise) return
  const body = playerContactBody(player, true)
  const safe = moveBody([body.x, body.y], [body.x, body.y - rise], world.platforms,
    body.height, player.inverted ? -1 : 1, playerTurnAngle(player), playerCollisionOutline(player, world, body))
  const dx = safe.x - body.x, dy = safe.y - body.y
  translatePlayer(player, dx, dy)
  // Quiet floating may anchor the camera to the real bob; carry that anchor too.
  if (player.waterCamera) player.waterCamera.y += dy
}
