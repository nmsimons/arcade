import type { RobotState } from './challenge.ts'
import { bodySize } from './sizeFrame.ts'

type Joint = { angle: number; speed: number }
export interface LimpBody {
  fall: number; speed: number; vx: number
  spine: Joint; neck: Joint; arm: Joint; knee: Joint
}

function swing(joint: Joint, target: number, impulse: number, frequency: number, dt: number) {
  joint.speed += impulse + ((target - joint.angle) * frequency ** 2 - frequency * joint.speed) * dt
  joint.angle += joint.speed * dt
}

/** The motor owns the body, including wall stops and sliding. In its moving frame
 * the hips fall onto the support. Each loose joint takes the impact at its own
 * rate. No animation advances during a draw or a query for the player's palms. */
export function stepLimpBody(robot: RobotState, vx: number, vy: number, dt: number) {
  const actor = robot.actor!, size = bodySize(actor)
  const body = robot.limp ??= { fall: 0, speed: 0, vx, spine: { angle: 0, speed: -3 }, neck: { angle: 0, speed: 4 },
    arm: { angle: 0, speed: 6 }, knee: { angle: 0, speed: -3 } }
  const shove = Math.max(-2, Math.min(2, (actor.vx - body.vx) * actor.facing / size / 60))
  body.vx = actor.vx
  const landing = actor.grounded ? Math.min(1, Math.abs(vy) / size / 600) : 0
  const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps
  for (let i = 0; i < steps; i++) {
    const jolt = i ? 0 : shove
    let hit = i ? 0 : landing
    if (actor.grounded) {
      if (body.fall < 1 || body.speed < 0) {
        body.speed += 37 * h
        body.fall += body.speed * h
        if (body.fall >= 1) {
          body.fall = 1
          hit += body.speed / 9
          body.speed = body.speed > 2 ? -.24 * body.speed : 0
        }
      }
    } else {
      // No floor to fold against yet, including when slid off an edge.
      body.speed = 0
      body.fall = Math.max(0, body.fall - 4 * h)
    }
    swing(body.spine, -.73 * body.fall, -3.2 * hit - 2.5 * jolt, 15, h)
    swing(body.neck, .9 - body.spine.angle, 6 * hit - 4 * jolt, 12, h)
    swing(body.arm, 0, 7 * hit - 6 * jolt, 11, h)
    swing(body.knee, 0, -5 * hit + 3 * jolt, 18, h)
  }
}
