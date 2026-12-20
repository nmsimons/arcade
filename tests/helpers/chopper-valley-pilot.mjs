import { jogSpeed, runSpeed } from '../../src/games/chopperValley/footwork.ts'

// Replay a timed obstacle approach at a 5.4 m/s jog. These routes depend
// on where a foot lands when A is pressed. A full sprint covers them in
// fewer steps and has its own controls and contact checks.
export function jog({ x = 0, y = 0, ...action }) {
  const gain = jogSpeed / runSpeed / Math.max(1, Math.hypot(x, y))
  return { ...action, x: x * gain, y: y * gain }
}
