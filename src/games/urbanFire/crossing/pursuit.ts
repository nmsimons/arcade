import { angleDelta, clamp, clear, distance } from '../navigation.ts'
import { tankTerrainSpeed, vehicleTerrain } from '../terrain.ts'
import { eastGate, site } from './region.ts'
import type { Operation } from './operation'
import type { Vector2 } from '../types'

type Raider = Operation['tanks'][number]
const camp = site('base')
const gate = [eastGate]

// The squad waits on a side road, cuts across the planned approach, then
// follows the jeep through the junction. A turn into a narrow gap or a sprint
// through several blocks can shake it off. No teleporting to a new firing lane.
function target(s: Operation, tank: Raider, range: number): Vector2 | null {
  const { pos, b, brain } = tank
  const jeep = s.jeep.pos
  // A scout can be farther from the jeep than the projectile cover window.
  // Include the rally point even if it has chased the jeep past a corner.
  const toJunction = distance(pos, b)
  const walls = s.region.near(pos, Math.max(555, toJunction) + 24)
  const fits = (goal: Vector2) =>
    clear(pos, goal, walls, 24) &&
    clear(pos, goal, s.region.banks, 24) &&
    (s.progress.route === 'east' || clear(pos, goal, gate, 24))

  if (range < 555 && fits(jeep)) {
    // Cut across a moving jeep's path if the next stretch is wide enough.
    // When it stops, split around it instead of queuing nose to tail.
    const vel = s.jeep.vel
    const forward = { x: jeep.x + vel.x * 0.75, y: jeep.y + vel.y * 0.75 }
    if (range > 220 && Math.hypot(vel.x, vel.y) > 50 && fits(forward)) return forward
    if (range < 172) {
      if (range < 75 || Math.hypot(vel.x, vel.y) > 42) return null
      const side = tank.role % 2 ? 1 : -1
      for (const sign of [side, -side]) {
        const flank = { x: pos.x + sign * (jeep.y - pos.y) * 0.5, y: pos.y - sign * (jeep.x - pos.x) * 0.5 }
        if (fits(flank) && clear(flank, jeep, walls)) return flank
      }
      return null
    }
    return { ...jeep }
  }
  // Only follow a recent turn, never the player's entire trip across town.
  for (let i = s.trail.length - 1; i >= Math.max(0, s.trail.length - 10); i--) {
    const corner = s.trail[i]
    const d = distance(pos, corner)
    if (d < 530 && d > 26 && distance(corner, jeep) < range - 25 && fits(corner)) return corner
  }
  if (toJunction > 6 && fits(b)) return b
  return brain.goal && distance(pos, brain.goal) > 8 && fits(brain.goal) ? brain.goal : null
}

export function pursue(s: Operation, tank: Raider, dt: number) {
  const { pos, brain } = tank
  const range = distance(pos, s.jeep.pos)
  const junction = distance(tank.b, s.jeep.pos)
  // Give the player time to turn around and use either camp workshop.
  const inCamp = s.progress.stage === 'brief' && s.jeep.pos.y < camp.y + 155 && distance(s.jeep.pos, camp) < 480
  const waiting = !brain.goal && range > 425 && junction > 540
  if (inCamp || waiting || range > 900 || junction > 690) {
    tank.vel.x = tank.vel.y = 0
    brain.goal = null
    return false
  }
  brain.replan -= dt
  if (brain.replan <= 0) {
    brain.goal = target(s, tank, range)
    brain.replan = 0.22
  }
  const goal = brain.goal
  tank.vel.x = tank.vel.y = 0
  if (!goal) return true
  const d = distance(pos, goal)
  if (d < 1) return true
  const turn = angleDelta(Math.atan2(goal.y - pos.y, goal.x - pos.x), tank.angle)
  tank.angle += clamp(turn, -3 * dt, 3 * dt)
  if (Math.abs(turn) > 0.1 || range < 75) return true
  const grip = tankTerrainSpeed(vehicleTerrain(pos, tank.angle, 'tank', s.region.sample).roughness)
  const step = Math.min(d, 108 * grip * dt)
  const x = pos.x + ((goal.x - pos.x) * step) / d
  const y = pos.y + ((goal.y - pos.y) * step) / d
  // Give the coaches room to pull out from the hospital bays. A scout
  // may fire across them but should never ram a bus while cutting a corner.
  for (const bus of s.traffic.buses) {
    const gap = Math.hypot(bus.pos.x - x, bus.pos.y - y)
    if (gap < 68 && gap < distance(bus.pos, pos)) return true
  }
  for (const other of s.tanks) {
    if (other === tank || other.state !== 'active') continue
    if (Math.abs(other.pos.x - x) > 58 || Math.abs(other.pos.y - y) > 58) continue
    const gap = Math.hypot(other.pos.x - x, other.pos.y - y)
    if (gap < 58 && gap < distance(other.pos, pos)) return true
  }
  tank.vel.x = (x - pos.x) / dt
  tank.vel.y = (y - pos.y) / dt
  pos.x = x
  pos.y = y
  return true
}
