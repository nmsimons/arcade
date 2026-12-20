import type { BoardingPose } from './crew.ts'
import type { Flight } from './flight.ts'
import type { Mesh } from './geometry.ts'
import { sweep } from './cord.ts'
import { nozzle, stowedLoop } from './hose.ts'

const rubber = 0x1c292c, steel = 0xb9c6c3, yellow = 0xffb629

export function drawHose(m: Mesh, f: Flight, pose?: BoardingPose) {
  const p = f.pilot, h = f.hose
  const place = m.transform, material = m.material
  m.material = 8
  m.transform = (point) => point
  const tip = nozzle(f)
  const path = h.line.length ? h.line.map(({ point }) => point) : stowedLoop
  sweep(m, { p: path, n: path.length - 1, straight: 0 }, 0.048, rubber)
  const c = Math.cos(tip.yaw), s = Math.sin(tip.yaw)
  m.transform = ([x, y, z]) => [tip.x + c * x - s * y, tip.y + s * x + c * y, tip.z + z]
  m.tube([0.08, 0, 0.065], [0.3, 0, 0.065], 0.037, steel)
  m.tube([-0.11, 0, -0.12], [-0.06, 0, -0.045], 0.066, steel)
  m.box(-0.11, -0.057, 0.015, 0.25, 0.114, 0.106, yellow)
  m.box(-0.088, -0.044, -0.09, 0.08, 0.088, 0.13, rubber)
  m.box(-0.076, -0.034, -0.103, 0.185, 0.068, 0.03, yellow)
  m.box(0.082, -0.034, -0.092, 0.03, 0.068, 0.14, yellow)
  m.transform = place
  m.material = material
  if (pose && tip.grip) {
    const dx = tip.x - p.x, dy = tip.y - p.y
    const a = Math.cos(p.yaw), b = Math.sin(p.yaw)
    pose.gripWeight = (side) => side === 1 ? tip.grip : 0
    pose.hand = () => [dx * a + dy * b, dy * a - dx * b, tip.z - p.z]
    pose.elbowDown = 0.71
  }
}
