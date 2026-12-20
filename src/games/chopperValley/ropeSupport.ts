import { ease } from './gait.ts'

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

// World-space foot contacts on a wall. Unlike the gloves they don't
// travel with a swinging or stretching line. A stop finishes the step
// into the face and both boots hold while the hands change over.
export function wallWalk(gap: number) {
  const boot = () => ({ plant: false, side: 0, high: 0, lift: 0 })
  return { gap, weight: 0, left: boot(), right: boot() }
}
export type WallWalk = ReturnType<typeof wallWalk>

export function braceFeet(
  w: WallWalk,
  height: number,
  across: number,
  load: number,
  motion: number,
  dt: number,
) {
  w.weight = clamp(w.weight + clamp(load - w.weight, -dt * 6.4, dt * 5.3), 0, 1)
  const stride = 1.045
  for (const side of [-1, 1]) {
    const boot = side < 0 ? w.left : w.right
    const offset = side < 0 ? 0.5 : 0
    const progress = height / stride + offset
    const step = Math.floor(progress)
    const phase = progress - step
    const swing = ease((phase - 0.555) / 0.445)
    const plant = phase <= 0.555 || motion < 0.03
    const target = across + side * 0.174
    if (!boot.plant || !plant || !w.weight) boot.side = target
    boot.plant = plant
    boot.high = 0.876 + (step + swing - offset) * stride
    boot.lift = motion * Math.sin(swing * Math.PI)
  }
}

export function wallSole(w: WallWalk, side: number, z: number, distance: number, across: number) {
  const boot = side < 0 ? w.left : w.right
  const lift = boot.lift
  // A tilted sole pivots about the heel, leaving the ball of the
  // foot touching the wall. Tuck the heel for the passing stroke.
  return {
    x: distance - 0.055 - 0.167 * lift,
    y: clamp(boot.side - across, side * 0.174 - 0.15, side * 0.174 + 0.15),
    clearance: boot.high - z + 0.049 * lift,
    pitch: -0.54 * lift,
    slope: 1.34,
    yaw: side * (0.035 + 0.111 * lift),
  }
}
