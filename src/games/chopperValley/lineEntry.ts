import type { Line } from './access.ts'
import type { BoardingPose } from './crew.ts'
import type { Flight } from './flight.ts'
import { ease } from './gait.ts'

type Pilot = Flight['pilot']
export type Climber = Pick<Pilot,'x'|'y'|'z'|'yaw'|'feet'> & {
  travel:Pick<Pilot['travel'],'start'|'facing'>
}
const mix = (a: number, b: number, u: number) => a + (b - a) * u

// Step over the left boot, plant the right, then lift the left onto
// the first rung. On a roof, finish the same turn on the deck. All
// three contacts are measured in the world before turning the hips.
export function lineStep(p: Climber, line: Line, side: number, q: number, x: number, y: number, rise = 0) {
  const t = p.travel
  const first = side < 0
  const old = p.feet[first ? 0 : 1]
  const plant = first ? ease(q / 0.3) : ease((q - 0.3) / 0.3)
  const up = first ? ease((q - 0.6) / 0.4) : 0
  const turn = Math.atan2(line.dy, line.dx) - t.facing
  const yaw = t.facing + 0.5 * Math.atan2(Math.sin(turn), Math.cos(turn))
  const back = mix(t.start.x, x, 0.47)
  const across = mix(t.start.y, y, 0.47)
  const rightX = x - 0.142 * line.dy,
    rightY = y + 0.142 * line.dx
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  // Leave space for the passing ankle on a turn through 180 degrees.
  const gap = (p.feet[1].y - across) * c - (p.feet[1].x - back) * s
  const inside = (rightY - across) * c - (rightX - back) * s
  const width = Math.min(0.382, Math.max(0.159, 0.195 - gap, 0.195 - inside))
  const midX = first ? back + width * s : rightX
  const midY = first ? across - width * c : rightY
  const leftX = x + (rise ? 0.229 : 0) * line.dx + 0.142 * line.dy
  const leftY = y + (rise ? 0.229 : 0) * line.dy - 0.142 * line.dx
  const dx = mix(mix(old.x, midX, plant), leftX, up) - p.x
  const dy = mix(mix(old.y, midY, plant), leftY, up) - p.y
  const cos = Math.cos(p.yaw),
    sin = Math.sin(p.yaw)
  const lift = Math.sin(Math.PI * plant) * Math.min(1, Math.hypot(old.x - midX, old.y - midY) * 6)
  const finish = rise ? 0 : Math.sin(Math.PI * up)
  return {
    x: cos * dx + sin * dy,
    y: cos * dy - sin * dx,
    yaw: side * 0.082 * (1 - plant),
    clearance: mix(old.z + old.lift, t.start.z, plant) + rise * up + 0.068 * lift + 0.094 * finish - p.z,
    pitch: old.pitch * (1 - plant) - (rise ? 0.29 * up : 0.21 * finish) - lift * 0.17,
  }
}

export function roofApproach(p: Pilot, line: Line): BoardingPose {
  const t = p.travel
  const q = t.time / t.span
  const lean = Math.sin(Math.PI * q)
  const turn = Math.atan2(line.dy, line.dx) - t.facing
  return {
    hips: 0.969 - 0.076 * lean,
    duck: 0.23 * lean,
    shift: 0.045 * Math.sin(3 * Math.PI * q),
    twist: Math.sin(0.5 * Math.atan2(Math.sin(turn), Math.cos(turn))) * 0.27 * lean,
    reach: 0,
    foot(side) {
      return lineStep(p, line, side, q, t.end.x, t.end.y)
    },
  }
}
