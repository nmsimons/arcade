import type { BoardingPose } from './crew.ts'
import type { DriverSeat } from './coachwork.ts'
import type { Leaf } from './doors.ts'
import { ease } from './gait.ts'
import { wheelGrip } from './hands.ts'

export const carDoor = { start: -0.317, end: 0.803, outside: 0.889 }
type Opening = Pick<Leaf, 'start' | 'end' | 'outside'>

const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Keep the simulation, the parked car and the driver on the same path.
// Slide onto the sill, stand outside the door, then move behind the hinge.
export function driverPath(seat: Pick<DriverSeat, 'x' | 'y'>, door: Opening, t: number, entering: boolean) {
  const across = ease((t - 0.181) / 0.45)
  const back = ease((t - 0.585) / 0.415)
  const exit = door.start + Math.min(0.48, (door.end - door.start) * 0.392)
  const x = mix(mix(seat.x, exit, ease(t / 0.38)), door.start - 0.28, back)
  const y = mix(seat.y, -door.outside - 0.421, across) - 0.109 * back
  const yaw = -1.49 * ease(t / 0.382) + (1.49 + ((entering ? 1 : -1) * Math.PI) / 2) * back
  return { x, y, yaw }
}

export function seated(seat: DriverSeat, grip = 1): BoardingPose {
  const angle = (side: number) => side > 0 ? 0.48 : Math.PI - 0.48
  return {
    hips: seat.hips,
    shift: 0,
    backrest: 1,
    duck: -0.045,
    reach: 0,
    look: 0,
    elbowDown: 1,
    grip: grip ? side => wheelGrip(seat.wheel, angle(side), side, grip) : undefined,
    hand(side) {
      const [x, y, z] = seat.wheel(angle(side))
      return [x - seat.x, y - seat.y, z]
    },
    foot(side) {
      return { x: 0.489, y: 0.134 * side, yaw: side * 0.068, pitch: 0.144, clearance: seat.floor }
    },
  }
}

// The driver perches sideways with the leading boot outside. Keep the
// crown below the rail until both shoulders have cleared the window.
export function driverTransfer(seat: DriverSeat, door: Leaf, t: number, entering: boolean) {
  const { x, y, yaw } = driverPath(seat, door, t, entering)
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const ramp = (a: number, b: number) => ease((t - a) / (b - a))
  const release = ramp(0.014, 0.24)
  const pose = seated(seat, 1 - release)
  const boot = pose.foot!,
    wheel = pose.hand!
  const low = door.top - door.bottom < 1.1
  const edge = low ? door.bottom + 0.15 : seat.hips
  const rise = ramp(0.485, 0.79)
  const tuck = ramp(0.048, 0.288) * (1 - ramp(0.488, 0.763))
  pose.backrest = 1 - ramp(0.038, 0.29)
  pose.hips = mix(mix(seat.hips, edge, ramp(0.125, 0.438)), 0.979, rise)
  pose.duck = -0.045 * (1 - ramp(0, 0.18)) + (low ? 0.977 : 0.66) * tuck
  pose.look = -0.093 * tuck
  pose.glance = -0.36 * ramp(0, 0.218) * (1 - ramp(0.264, 0.56))
  pose.elbowDown = 1 - ramp(0.28, 0.63)
  pose.hand = (side) => {
    const [a, b, h] = wheel(side)
    // The near hand braces by the seat while the other lets go of the wheel.
    return [
      mix(a, side < 0 ? 0.16 : 0.409, release),
      mix(b, side * 0.303, release),
      mix(h, pose.hips! + (side < 0 ? 0.12 : 0.33), release),
    ]
  }
  // Turn the elbow back before the wrist passes under the shoulder.
  const fold = ramp(0.01, 0.21)
  pose.elbowPole = (side) => [-0.17 - 0.83 * fold, (0.35 - 0.05 * fold) * side, -1 + 0.83 * fold]
  pose.gripWeight = () => 1 - ramp(0.435, 0.758)
  pose.kneeOut = 0.23 * tuck
  pose.foot = (side) => {
    const start = boot(side)
    const lead = side < 0
    const lift = lead ? ramp(0.008, 0.088) : ramp(0.088, 0.191)
    const swing = lead ? ramp(0.044, 0.291) : ramp(0.133, 0.421)
    const down = lead ? ramp(0.204, 0.416) : ramp(0.333, 0.579)
    const step = lead ? ramp(0.522, 0.82) : ramp(0.64, 0.976)
    const across = mix(seat.y + start.y, -door.outside - 0.396, swing)
    const ahead = door.start + (low ? 0.366 : 0.57) + side * 0.134
    const forward = mix(seat.x + start.x, ahead, low ? (lead ? ramp(0.098, 0.315) : ramp(0.205, 0.411)) : lift)
    const end = door.start - 0.28 + (entering ? -1 : 1) * side * 0.132
    const dx = mix(forward, end, step) - x
    const arc = entering ? 0.164 * side * Math.sin(Math.PI * step) : 0
    const dy = mix(across, -door.outside - 0.53, step) - y + arc
    const height = Math.max(door.bottom, seat.floor) + 0.038
    const tread = low ? 0 : (seat.floor - 0.43) * (1 - (lead ? ramp(0.415, 0.678) : ramp(0.478, 0.75)))
    return {
      x: dx * c + dy * s,
      y: dy * c - dx * s,
      yaw: mix(start.yaw, -Math.PI / 2, swing) + (entering ? Math.PI * step : 0) - yaw,
      pitch: start.pitch * (1 - lift),
      clearance: mix(mix(seat.floor, height, lift), tread, down) + 0.117 * Math.sin(Math.PI * step),
    }
  }
  return { x, y, yaw, pose }
}
