import type { Ship } from './types'
import type { HavenPose } from './havenGeometry'
import { DOCK_RADIUS, DOCK_SPEED, dockingReadiness } from './expeditionPhysics'

/** Three guide lanes turn with the open gaps between the armor leaves.
 * The interrupted ring marks the actual dockable radius for the ship center. */
export function drawDockGuides(ctx: CanvasRenderingContext2D, ship: Ship, pose: HavenPose) {
  const distance = Math.hypot(ship.pos.x - pose.pos.x, ship.pos.y - pose.pos.y)
  if (distance > 360) return
  const ready = dockingReadiness(ship, pose.pos) === 'ready'
  const fast = Math.hypot(ship.vel.x, ship.vel.y) > DOCK_SPEED
  ctx.save()
  ctx.translate(pose.pos.x, pose.pos.y)
  ctx.rotate(pose.angle + Math.PI / 3)
  ctx.globalAlpha = Math.min(1, (360 - distance) / 120)
  ctx.strokeStyle = ready ? '#94ffd3' : fast ? '#f2b378' : '#76bfa8'
  ctx.lineWidth = ready ? 2 : 1.3
  ctx.beginPath()
  for (let i = 0; i < 3; i++) {
    ctx.moveTo(DOCK_RADIUS * Math.cos(.37), DOCK_RADIUS * Math.sin(.37))
    ctx.arc(0, 0, DOCK_RADIUS, .37, 2 * Math.PI / 3 - .37)
    for (const side of [-1, 1]) {
      ctx.moveTo(DOCK_RADIUS, side * 18); ctx.lineTo(DOCK_RADIUS + 6, side * 18)
      for (const x of [105, 124, 143]) {
        ctx.moveTo(x, side * 20); ctx.lineTo(x + 8, side * 23)
      }
    }
    ctx.rotate(2 * Math.PI / 3)
  }
  ctx.stroke()
  ctx.restore()
}
