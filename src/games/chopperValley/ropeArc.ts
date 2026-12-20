import { ease } from './gait.ts'

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

export function ropeArc() {
  return {
    away: 0,
    lateral: 0,
    outward: 0,
    across: 0,
    rise: 0,
    pitch: 0,
    bank: 0,
    speed: 0,
    sideways: 0,
    lift: 0,
    held: false,
    buffer: 0,
    charge: 0,
    impact: 0,
    press: 0,
    load: 0,
  }
}
export type RopeArc = ReturnType<typeof ropeArc>

// Two angles measured from the loaded vertical. Speeds are tangential
// metres per second, so a jump can inherit the actual swing. Keep the
// arc length independent of the climb as the hand pulls the rope in.
export function swingArc(
  a: RopeArc,
  length: number,
  across: number,
  push: number,
  wall: boolean,
  braced: number,
  dt: number,
  settle = 0,
) {
  const l = Math.max(0.41, length)
  const old = a.rise
  if (push > 0.16 && !a.held) a.buffer = 0.31
  a.held = push > 0.16
  a.buffer = Math.max(0, a.buffer - dt)
  a.impact *= Math.exp(-dt / 0.126)
  if (a.buffer && !a.charge && (!wall || (a.away < 0.107 && Math.abs(a.speed) < 0.72))) {
    a.charge = 0.114
    a.buffer = 0
  }
  if (a.charge > 0) {
    a.charge = Math.max(0, a.charge - dt)
    if (!a.charge) {
      const power = Math.min(6.6, Math.sqrt(9.8 * l))
      a.speed += power * (1 - 0.28 * Math.abs(across))
      a.sideways += power * 0.46 * across
    }
  }
  a.press = a.charge ? Math.sin((Math.PI * a.charge) / 0.114) : 0
  const damping = (0.29 + 7.45 * braced * (1 - ease(Math.abs(across) / 0.55))) * dt
  a.sideways += (across * (8.7 + 1.8 * braced) - 18 * Math.sin(a.bank)) * dt - damping * a.sideways
  a.speed += (-18 * Math.sin(a.pitch) - 0.28 * a.speed) * dt
  const limit = Math.min(7.5, Math.sqrt(16 * l))
  const gain = Math.min(1, limit / (Math.hypot(a.sideways, a.speed) || 1))
  a.sideways *= gain
  a.speed *= gain
  a.bank += (a.sideways * dt) / l
  a.pitch += (a.speed * dt) / l
  if (Math.abs(a.bank) > 0.854) {
    a.bank = Math.sign(a.bank) * 0.854
    a.sideways *= -0.14
  }
  if (wall && a.pitch < 0) {
    // First yield at the knees, then recover on both feet.
    a.impact = clamp(-a.speed / 5.8, 0, 1)
    a.pitch = a.speed = 0
  } else if (Math.abs(a.pitch) > 0.996) {
    a.pitch = Math.sign(a.pitch) * 0.996
    a.speed *= -0.15
  }
  if (settle) {
    const drag = Math.exp(-settle * dt * 31)
    a.pitch *= drag
    a.bank *= drag
    a.speed *= drag
    a.sideways *= drag
  }
  const cos = Math.cos(a.pitch),
    sin = Math.sin(a.pitch)
  const c = Math.cos(a.bank),
    s = Math.sin(a.bank)
  a.lateral = l * s
  a.away = l * sin * c
  a.rise = l * (1 - cos * c)
  a.across = a.sideways * c
  a.outward = a.speed * cos * c - a.sideways * sin * s
  a.lift = (a.rise - old) / dt
  a.load += (a.press + a.impact - a.load) * (1 - Math.exp(-dt / 0.049))
}
