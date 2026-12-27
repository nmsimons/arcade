import { jogSpeed, runSpeed } from '../../src/games/chopperValley/footwork.ts'

// Replay a timed obstacle approach at a 5.4 m/s jog. These routes depend
// on where a foot lands when A is pressed. A full sprint covers them in
// fewer steps and has its own controls and contact checks.
export function jog({ x = 0, y = 0, ...action }) {
  const gain = jogSpeed / runSpeed / Math.max(1, Math.hypot(x, y))
  return { ...action, x: x * gain, y: y * gain }
}

// Steer with the same stick and pedals as the player, using only the
// point in front of the arrow. No knowledge of the road or the next turn.
export function steerToward(car, aim, pace) {
  const yaw = Math.atan2(aim.y - car.y, aim.x - car.x) - Math.atan2(car.s, car.c)
  const error = Math.atan2(Math.sin(yaw), Math.cos(yaw))
  return { x: 0, y: 0, throttle: car.speed > pace ? -.56 : .65, across: Math.max(-1, Math.min(1, 3 * error)) }
}
