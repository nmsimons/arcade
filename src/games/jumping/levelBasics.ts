import type { JumpLevel } from './level.ts'
import type { Platform } from './model.ts'

export const LEVEL_GRID_SIZE = 20

/** Legacy floor values are the bottom of the playable rectangle. */
export const levelHeight = (level: JumpLevel) => level.floor ?? level.height ?? 1020
/** Enclose the level; a walk-off finish continues its ground through the right boundary. */
export function levelTerrain(level: JumpLevel): Platform[] {
  const extent = 1e7, h = levelHeight(level)
  return [...level.platforms,
    { x: -extent, y: h, w: extent * 2, h: extent, ...(level.floorMaterial ? { material: level.floorMaterial } : {}) },
    { x: -extent, y: -extent, w: extent * 2, h: extent },
    { x: -extent, y: 0, w: extent, h },
    level.goal?.kind === 'walk-off' ? { x: level.width, y: level.goal.y, w: extent, h: extent }
      : { x: level.width, y: 0, w: extent, h }]
}
export const copyLevel = <T extends JumpLevel>(level: T): T => structuredClone(level)
export const newLevelId = () => globalThis.crypto.randomUUID()
/** Always-on red beams support the initial rope path, just like fixed terrain. */
export function ropeTerrain(level: JumpLevel) {
  return [...levelTerrain(level), ...(level.forceFields ?? []).filter(f => f.mode === 'objects' && f.power !== 'switched')
    .map(({ x, y, w, h }) => ({ x, y, w, h }))]
}
