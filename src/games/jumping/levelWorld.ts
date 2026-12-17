import type { JumpLevel } from './level.ts'
import { levelTerrain, ropeTerrain } from './levelBasics.ts'
import { groundAt } from './terrain.ts'
import { createPlayer } from './model.ts'
import { createRope } from './climbables.ts'
import { prepareRope } from './ropeLayout.ts'
import { advanceFootwork } from './footwork.ts'
import { nearestBoundary } from './geometry.ts'

export function levelPlayer(level: JumpLevel, preview = false) {
  const p = createPlayer(level.entrance), terrain = levelTerrain(level), ground = groundAt(terrain, level.entrance.x, level.entrance.y, .1)
  const ropeSolids = ropeTerrain(level)
  p.ropes = level.climbables.ropes.map(r => createRope(preview ? r : prepareRope(r, ropeSolids)))
  Object.assign(p, { x: level.entrance.x, y: level.entrance.y, spawnX: level.entrance.x, spawnY: level.entrance.y,
    grounded: !!ground, groundAngle: ground?.angle ?? 0, jumpStart: level.entrance.y })
  p.terrain = terrain
  advanceFootwork(p, 0, p.x, terrain)
  return p
}
/** Saved geometry is also the editor preview and the first playable frame. */
export function prepareLevelRopes<T extends JumpLevel>(level: T, preview = false): T {
  // An anchor moved out of buried terrain attaches to the edge it now sits on.
  const onEdge = (x: number, y: number) => {
    const platform = level.platforms.findIndex(b => nearestBoundary(b, x, y).distance < .01)
    return platform >= 0 ? { platform, x: x - level.platforms[platform].x, y: y - level.platforms[platform].y } : null
  }
  const terrain = ropeTerrain(level), ropes = level.climbables.ropes.map(r => {
    let resolved = prepareRope(r, terrain, preview)
    if (resolved.end && r.end && (resolved.end.x !== r.end.x || resolved.end.y !== r.end.y)) {
      const anchor = onEdge(resolved.end.x, resolved.end.y)
      if (anchor) resolved = { ...resolved, end: { ...resolved.end, anchor } }
    }
    if (resolved.x !== r.x || resolved.y !== r.y) {
      const anchor = onEdge(resolved.x, resolved.y)
      if (anchor) return { ...resolved, anchor }
    }
    return resolved
  })
  return ropes.every((r, i) => r === level.climbables.ropes[i]) ? level : { ...level, climbables: { ...level.climbables, ropes } }
}
