import { snapCamera } from '../../artPixels.ts'
import type { Vector2 } from '../types'
import { level } from './region.ts'

export const deckHeight = (p: Vector2) => (p.y >= level.river.north && p.y <= level.river.south ? 4.6 : 1)

// Orthographic, looking straight down. Height matters for depth and sunlight,
// while road grip, steering, bullets and instruments all share one XY plane.
export function camera(
  target: Vector2,
  width: number,
  height: number,
  scale = Math.max(0.61, Math.min(width / 1310, height / 810)),
  surface?: { width: number; height: number },
) {
  // Use the actual rounded buffer on each axis. The HUD projects from the
  // same center in CSS pixels, including at fractional display densities.
  const center = surface ? {
    x: snapCamera(target.x, scale * surface.width / width),
    y: snapCamera(target.y, scale * surface.height / height),
  } : target
  const halfWidth = width / (2 * scale),
    halfHeight = height / (2 * scale)
  const bounds = {
    left: center.x - halfWidth,
    right: center.x + halfWidth,
    top: center.y - halfHeight,
    bottom: center.y + halfHeight,
  }
  const project = (p: Vector2) => ({ x: (p.x - center.x) * scale, y: (p.y - center.y) * scale })
  return { center, halfWidth, halfHeight, scale, project, bounds }
}
export type Camera = ReturnType<typeof camera>
