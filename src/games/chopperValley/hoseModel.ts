import type { BoardingPose } from './crew.ts'
import type { Flight } from './flight.ts'
import type { Mesh } from './geometry.ts'
import { sweep } from './cord.ts'
import { hoseLoop, nozzle, pumpAt } from './hose.ts'
import { nozzleGrip } from './hands.ts'

const rubber = 0x1c292c, steel = 0xb9c6c3, yellow = 0xffb629

export function drawHose(m: Mesh, f: Flight, pose?: BoardingPose, station = pumpAt(f)) {
  const p = f.pilot, h = f.hose
  const place = m.transform, material = m.material
  m.material = 8
  m.transform = (point) => point
  const tip = nozzle(f, station)
  const path = h.line.length ? h.line.map(({ point }) => point) : hoseLoop(station)
  sweep(m, { p: path, n: path.length - 1, straight: 0 }, 0.048, rubber)
  const c = Math.cos(tip.yaw), s = Math.sin(tip.yaw)
  m.transform = ([x, y, z]) => [tip.x + c * x - s * y, tip.y + s * x + c * y, tip.z + z]
  m.tube([0.08, 0, 0.065], [0.3, 0, 0.065], 0.037, steel)
  m.tube([-0.11, 0, -0.12], [-0.026, 0, -0.09], 0.048, steel)
  m.box(-0.11, -0.057, 0.061, 0.25, 0.114, 0.06, yellow)
  m.tube([-0.022, 0, -0.09], [0.02, 0, 0.085], 0.026, rubber, 6)
  m.box(-0.043, -0.034, -0.103, 0.155, 0.068, 0.025, yellow)
  m.box(0.082, -0.034, -0.092, 0.03, 0.068, 0.16, yellow)
  m.transform = place
  m.material = material
  if (pose && tip.grip) {
    const dx = tip.x - p.x, dy = tip.y - p.y
    const a = Math.cos(p.yaw), b = Math.sin(p.yaw)
    pose.gripWeight = (side) => side === 1 ? tip.grip : 0
    pose.grip = (side) => side === 1 ? nozzleGrip(tip.yaw - p.yaw, tip.grip) : undefined
    pose.hand = () => [dx * a + dy * b, dy * a - dx * b, tip.z - p.z]
    pose.elbowDown = 0.71
  }
}
