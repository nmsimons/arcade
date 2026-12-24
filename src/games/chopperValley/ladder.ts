import type { Line } from './access.ts'
import type { BoardingPose } from './crew.ts'
import type { Flight } from './flight.ts'
import { lineStep, type Climber } from './lineEntry.ts'
import { ease } from './gait.ts'

export const rung = 0.42
export const bunkRail = { inset: .025, offset: .66, half: .26, top: 1.835, height: 2.08 }
export const setback = 0.395
export const stepOver = 0.764
export const edgeProgress = (seconds: number) => Math.max(0, Math.min(1, seconds / stepOver))
export const ladderEnd = ({ top, base = 0 }: Line) => base + (Math.ceil((top - base) / rung) - 2) * rung
// Leave the reaching arm at the side through a back-to-front turn.
export function ladderTurn(line: Line, facing: number, start: { x: number; y: number }) {
  const reach = Math.hypot(start.x - line.x + setback * line.dx, start.y - line.y + setback * line.dy)
  return (
    0.067 * ease((reach - 0.108) / 0.42) +
    0.15 * ease((0.81 - line.dx * Math.cos(facing) - line.dy * Math.sin(facing)) / 1.81)
  )
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Same path in both directions. Rise between the uprights before carrying
// the shoulders through them. On descent, back up before lowering a foot.
export function overEdge(
  p: Pick<Flight['pilot'],'x'|'y'|'z'>,
  line: Line,
  roof: { x: number; y: number; z: number },
  u: number,
) {
  const across = ease((u - 0.19) / 0.81)
  p.x = mix(line.x - line.dx * setback, roof.x, across)
  p.y = mix(line.y - line.dy * setback, roof.y, across)
  p.z = mix(ladderEnd(line), roof.z, ease(u / 0.79))
}

type LadderClimber = Climber & {
  travel:Pick<Flight['pilot']['travel'],'mode'|'end'|'time'|'span'|'fromAir'|'climbRest'|'restZ'>
}
export function ladderPose(p: LadderClimber, line: Line, incoming?: BoardingPose): BoardingPose {
  const t = p.travel
  const over = t.mode === 'mantle'
  const descending = !over && t.start.z >= line.top - 0.22
  const u = over ? edgeProgress(t.time) : descending ? 1 - edgeProgress(t.time - t.span) : 0
  const z = u ? ladderEnd(line) : p.z
  const base = line.base ?? 0
  const phase = (z - base) / rung
  const turn = descending || over ? 0 : t.span
  const approach = descending || over ? 1 : ease(t.time / (t.fromAir ? 0.15 : 0.26 + turn))
  const high = Math.round(phase) % 2 ? -1 : 1
  const weight = Math.cos(Math.PI * phase)
  const mount = ease((z - base + 0.257) / 0.324)
  // When stopping, complete the free reach onto the supporting rung.
  // Remember that rung through the first push away from rest.
  const rest = ease((t.climbRest - 0.24) / 0.76) * mount * (1 - ease(u / 0.15))
  const loaded = approach * mount * (1 - u)
  const press = Math.sin(Math.PI * u)
  const body = (p.x - line.x) * line.dx + (p.y - line.y) * line.dy
  const sideways = (p.y - line.y) * line.dx - (p.x - line.x) * line.dy
  const forward = Math.atan2(line.dy, line.dx)
  const c = Math.cos(forward - p.yaw)
  const d = Math.sin(forward - p.yaw)
  const roof = t.end
  const stride = (roof.x - line.x) * line.dx + (roof.y - line.y) * line.dy
  // Hands lead the opposite boot. Calculate each support in world space
  // from an integer rung. Pausing or reversing never changes its height.
  const power = 1 - ease((z - line.top + 1.51) / 0.52)
  const footLead = -0.072 * power
  function contact(side: number, boot: boolean) {
    const lead = boot ? footLead : 0.16
    const index = phase + lead + (side < 0 ? 3 : 2)
    const beat = index % 2
    const reach = ease((beat - 1.14) / 0.72)
    const held = (t.restZ - base) / rung + lead
    const rail = Math.floor(held)
    const trail = boot && split && (rail + (side < 0 ? 1 : 0)) % 2
    const at = base + (trail ? rail - 1 : rail) * rung
    const from = z + (lead - beat) * rung
    const to = from + 2 * rung
    const upright = (anchor: number) => (anchor + 4 * rung > line.top - 0.06 ? 1 : 0)
    return {
      z: mix(mix(from, to, reach), at, rest),
      rail: boot ? 0 : line.bunk ? 1 : mix(mix(upright(from), upright(to), reach), upright(at), rest),
      lift: Math.sin(Math.PI * reach) * (1 - rest),
    }
  }
  const through = ease(u / 0.315)
  const breathe = rest * Math.sin(t.time * 3.49)
  const held = (t.restZ - base) / rung + footLead
  // Early in the step, settle on the lower rung. Forcing both feet
  // onto the high one makes the hips lurch when the climb resumes.
  const split = held - Math.floor(held) < 0.44
  const foot = base + (Math.floor(held) + (split ? 0 : 1)) * rung + 0.055 - p.z
  const rise = 0.927 - 0.041 * Math.cos(2 * Math.PI * (phase - 0.22))
  const pause = Math.min(1.035, foot + 0.885 + 0.008 * breathe)
  const mountHeight = 0.974 - loaded * (0.066 + 0.022 * weight * weight)
  // As the shoulders clear the uprights, keep the elbows in and
  // carry the free arms into the first stride on the roof.
  const overStep = ease((u - 0.453) / 0.33)
  const settle = ease((u - 0.768) / 0.232)
  const swing = high * mix(-0.543, 0.414, overStep) * through * (1 - settle)
  function gripWeight(side: number) {
    const letGo = side > 0 ? ease((z - base + 0.185) / 0.55) : ease((z - base + 0.071) / 0.56)
    const grip =
      over || descending ? 1 : ease((t.time - turn - (side < 0 ? 0.043 : 0)) / (t.fromAir ? 0.1 : 0.214))
    return grip * (1 - ease((u - (side === high ? 0.153 : 0.228)) / 0.242)) * (descending && !u ? letGo : 1)
  }
  const action = u
    ? {
        swing,
        follow: 0.18 * high * press,
        run: 0,
        radio: 0,
        raise: -0.077 * press,
        fold: 0.465 * press,
        spread: -0.147 * through * (1 - settle),
        bank: 0,
        lean: 0,
        brake: 0,
        chest: 0,
        head: 0,
        hipRoll: 0,
        hipPitch: 0,
        pitch: 0,
      }
    : undefined
  return {
    action,
    hips: mix(mountHeight, mix(rise, pause, rest), loaded * power) - 0.155 * press,
    hipX: (1 - u) * ease(approach / 0.84) * (-0.17 + (split ? 0 : 0.007) * rest + 0.004 * breathe),
    roll: 0.09 * loaded * weight * (1 - rest) * (1 - through) + 0.032 * breathe,
    shrug: 0.039 * loaded * ease((z - line.top + 2.25) / 0.45),
    duck: (0.205 - 0.052 * rest) * loaded + 0.415 * press,
    reach: 0,
    look: 0.22 * loaded - 0.25 * press,
    elbowDown: 0.94 * loaded,
    shift: -0.049 * weight * loaded * (1 - through) + 0.023 * breathe + 0.03 * high * through * (1 - settle),
    twist: 0.11 * loaded * (1 - rest) * Math.sin(Math.PI * (phase + 0.2)),
    kneeOut: (0.397 - (split ? 0.011 : 0.162) * rest) * loaded * (1 - 0.95 * through),
    gripWeight,
    grip(side) {
      // Open the fingers between rungs and turn the thumb up on the rail.
      const { lift, rail } = contact(side, false)
      const across = side * (1 - rail)
      return { axis: [d * across, -c * across, rail], amount: gripWeight(side) * (1 - lift) }
    },
    hand(side) {
      const hand = contact(side, false)
      const height = Math.min(hand.z + 4 * rung + 0.035, line.bunk ? base + bunkRail.height - .07 : line.top + 0.779)
      const brace = hand.rail
      const x = -body - 0.085 * hand.lift
      const y = side * mix(0.19, line.bunk ? bunkRail.half : 0.353, brace) - sideways
      return [c * x - d * y, c * y + d * x, mix(height, line.top + 0.79, ease(u / 0.55)) - p.z]
    },
    foot(side) {
      const boot = contact(-side, true)
      // The low foot goes forward first. Stand on the last rung until
      // the leading boot is down, then step between the rails.
      const lead = side === high
      // Raise the trailing toe before it crosses even a high lip
      // almost two rungs above the last foothold.
      const lift = lead ? ease(u / 0.29) : ease((u - 0.46) / 0.18)
      const across = lead ? ease((u - 0.161) / 0.31) : ease((u - 0.492) / 0.31)
      const step = lead ? ease((u - 0.806) / 0.194) : across
      const land = Math.min(stride, 0.422)
      const target = lead ? mix(land, stride, step) : stride
      const clear = Math.sin(Math.PI * across)
      const swing = lead ? Math.sin(Math.PI * step) : 0
      const start = incoming?.foot?.(side)
      const first = side < 0
      const ground = !t.fromAir || descending || over
      const on = ground && !first ? ease((z - base - 0.068) / 0.229) : approach
      if (ground && approach < 1)
        return lineStep(
          p,
          line,
          side,
          t.time / (0.26 + turn),
          line.x - setback * line.dx,
          line.y - setback * line.dy,
          rung + 0.055,
        )
      return {
        x: mix(
          start?.x ?? 0,
          mix(-0.166 - 0.15 * boot.lift, target, across) -
            body -
            (lead ? 0.09 : 0.048) * Math.sin(Math.PI * lift),
          on,
        ),
        y: mix(start?.y ?? side * 0.148, side * 0.142, on),
        clearance:
          ground && !first && z - base < 0.3
            ? boot.z + rung + 0.055 * on - p.z
            : mix(
                start?.clearance ?? -p.z,
                mix(boot.z + rung + 0.055, line.top, lift) -
                  p.z +
                  (lead ? 0.127 : 0.122) * clear +
                  0.075 * swing,
                on,
              ),
        pitch: mix(start?.pitch ?? 0, -0.29 * (1 - across) - 0.22 * swing, on),
        yaw: 0,
      }
    },
  }
}
