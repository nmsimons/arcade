import { span } from './gym.ts'
import { toeStep } from './shimmy.ts'
import type { Flight } from './flight.ts'
import { ease, soleFrame, spineFrame } from './gait.ts'
import { houses, coverAt, porch, porchDoor, doorCap } from './valley.ts'
import { walkingFloor } from './pilotClearance.ts'

type Pilot = Flight['pilot']
export type Hold = {
  time: number
  fromWater: boolean
  fromClimb?: boolean
  posts?: number[]
  openSpan: boolean
  wall: ReturnType<typeof wallBelow>
  settle: number
  floor: number
  incoming: number
  drift: number
  drop: number
}

// The roofline and the wall are separate contacts. A boot below a
// gable can reach past the eave, or land on the cap over a doorway.
export function wallBelow(f: Flight, g: { x: number; y: number; z: number } = f.pilot.travel.grip) {
  if (!f.region)
    for (const b of houses) {
      if (b.use === 'sawmill') continue
      const dx = (g.x - b.x) * b.direction,
        dy = (g.y - b.y) * b.direction
      const x = Math.abs(dx) - b.w / 2,
        y = Math.abs(dy) - b.d / 2
      if (dy > 0 && Math.abs(y - porch.sill) < 0.035 && x < -0.15) return { inset: y - porch.glass, cap: 0 }
      if (x > 0.34 || y > 1.72 || Math.max(x, y) < 0.29) continue
      if (y > 0.42 || (x > 0 && y > -0.15) || (y > 0 && x > -0.15)) return
      if (y > 0) return { inset: y - 0.091, cap: 0 }
      if (dx < 0) return { inset: x, cap: 0 }
      if (!porchDoor(b.use)) return { inset: x - (Math.abs(dy) < 1.5 ? 0.071 : 0), cap: 0 }
      return Math.abs(dy) < doorCap.width / 2
        ? { inset: x - 0.157, cap: Math.abs(doorCap.height - (g.z - 1.69)) < 0.29 ? doorCap.height : 0 }
        : { inset: x, cap: 0 }
    }
  return { inset: 0, cap: 0 }
}

// Test the space under the hands. The veranda has a beam, with
// open space between its posts. A case or wall can take a boot.
export function takeHold(f: Flight): Hold {
  const p = f.pilot,
    t = p.travel,
    g = t.grip
  const face = Math.atan2(t.end.y - g.y, t.end.x - g.x)
  const c = Math.cos(face),
    s = Math.sin(face)
  const canopy = f.region ? undefined : coverAt(g.x, g.y)
  const lower = t.mode === 'lower'
  const x = g.x - c * 0.32,
    y = g.y - s * 0.32
  const floor = walkingFloor(f, x, y, g.z)
  return {
    time: 0,
    fromWater: t.ascending,
    wall: t.ascending ? undefined : wallBelow(f),
    posts: canopy?.posts,
    openSpan:
      f.training &&
      Math.abs(g.z - span.h) < 0.01 &&
      Math.abs(g.y - span.y) <= span.d + 0.01 &&
      Math.abs(g.x - span.x) <= span.w + 3.31,
    settle: t.ascending ? 0.49 : 0.174 + Math.min(1, Math.max(0, p.z - g.z + 1.86)) * 0.094,
    floor: floor < -0.88 ? floor - 0.92 : floor,
    incoming: lower ? -0.42 : Math.min(1, (p.vx * c + p.vy * s) / 5.4),
    drift: lower ? 0 : (p.vy * c - p.vx * s) / 5.4,
    drop: lower ? 0.33 : Math.min(1, Math.max(0, (p.z - g.z + 1.86) * 0.84 - t.vz * 0.07)),
  }
}

// Solve downwards from the bar. The first loading stretches the arms,
// the hips swing through, then the boots follow. The same clock keeps
// running as the pilot starts to pull up.
export function suspension(
  p: Pilot,
  lip: number,
  height: number,
  load: number,
  palm: (side: number) => number[],
) {
  const t = p.travel
  const { posts, incoming, drift, drop, floor, settle, wall } = t.hold!
  const time = Math.max(0, t.hold!.time - (settle - 0.205) * 0.72)
  const moving = t.shift?.lean ?? 0
  const trail = t.shift?.trail ?? 0
  let spacing = Infinity
  if (posts) for (const x of posts) spacing = Math.min(spacing, Math.abs(x - t.grip.x))
  const open = t.hold!.openSpan
  const freeDepth = span.w - Math.abs(t.grip.x - span.x)
  const loose = open ? ease((freeDepth + 0.32) / 0.74) : posts ? ease((spacing - 0.28) / 0.43) : wall ? 0 : 1
  const step = t.shift?.hand
  const pulse = step ? Math.sin(Math.PI * step.age) ** 2 * step.side * load : 0
  const kickPhase = Math.sin(((t.shift?.stride ?? 0) * Math.PI) / 0.468) * load
  const tension = ease((time - 0.068) / 0.152)
  const rest = ease(time / 0.78)
  const sway = (delay: number) => {
    const x = Math.max(0, time - 0.125 - delay)
    return (
      incoming * 0.375 * Math.exp(-x * 1.8) * Math.sin(x * 5.41) +
      rest * (0.078 * Math.sin(x * 2.82) + 0.033 * Math.sin(x * 4.18))
    )
  }
  const hitch = Math.sin(2.02 * time - 0.38)
  const breathe = 0.5 - 0.5 * Math.cos(time * 3.22)
  const recovery = rest * ease((Math.abs(hitch) - 0.38) / 0.62)
  const side = hitch * recovery
  const spring = Math.max(0, time - 0.208)
  const shock = drop * Math.sin(spring * 14.1) * Math.exp(-spring * 6.8)
  const swing = sway(0)
  // Close to the wall, one boot can brace while the other seeks a
  // foothold. Keep the helmet and both shoulders clear of the face.
  const forward = 0.19 - 0.15 * swing - loose * (0.278 + 0.57 * swing)
  const distance = 0.332 - 0.068 * swing - loose * (0.15 + 0.072 * swing)
  const bank =
    0.067 * side * (1 - 0.86 * load) +
    0.047 * moving -
    0.027 * pulse +
    0.14 * drift * Math.sin(time * 5) * Math.exp(-time * 2.2)
  const shift = bank + 0.012 * Math.sin(4.28 * time)
  const shrug = 0.052 + 0.008 * breathe - 0.012 * recovery - 0.013 * load
  const hipX = lip - distance - 0.022 - Math.sin(forward) * 0.48
  // Allow the longer arm to extend to just short of the solver's
  // reach. A shoulder rises as the opposite grip takes the load.
  const twist = -0.068 * side - 0.098 * moving + 0.061 * pulse
  const roll = 0.097 * side * (1 - 0.76 * load) + 0.054 * moving
  const { spine, lateralAxis } = spineFrame(twist, forward, roll + 0.688 * shift)
  const length = 0.64 - 0.008 * breathe - 0.021 * recovery - 0.019 * load - 0.049 * (1 - tension)
  let hips = -Infinity
  for (const sign of [-1, 1]) {
    const [x, y, z] = palm(sign)
    const dx = x - hipX - 0.022 - 0.48 * spine[0] - 0.209 * sign * lateralAxis[0]
    const dy = y - shift - 0.48 * spine[1] - 0.209 * sign * lateralAxis[1]
    const above = 0.481 * spine[2] + shrug + 0.209 * sign * lateralAxis[2]
    const vertical = Math.sqrt(Math.max(0, length * length - dx * dx - dy * dy))
    hips = Math.max(hips, z - height + 1.86 - above - vertical)
  }
  hips += 0.072 * drop * (1 - tension) - 0.016 * shock
  const duck = (forward - 0.022) / 0.71
  return {
    hips,
    hipX,
    shift,
    shrug,
    duck,
    look: 0.32 + 0.092 * hitch - 0.105 * breathe,
    glance: 0.24 * side * (1 - load) + 0.61 * moving,
    twist,
    roll,
    kneeOut: 0.94 - 0.844 * loose,
    foot(side: number) {
      const first = side === t.front
      const lift = 0.5 + 0.5 * Math.sin(time * 2.3 + side * Math.PI * 0.5)
      const kick = 1.36 * sway(0.143 + 0.034 * side)
      const angle =
        -0.18 + 0.47 * kick + loose * (0.116 + 0.53 * kick + 0.082 * side + 0.314 * kickPhase * side)
      const pitch = -0.984 + 0.104 * side + 0.16 * lift + 0.126 * kick
      const yaw = side * (0.13 + 0.095 * lift)
      const foot = { x: 0, y: 0, pitch, yaw }
      const { ankle } = soleFrame(foot, 0)
      const raise =
        0.027 +
        0.038 * (1 - loose) +
        0.085 * lift * lift +
        0.105 * (first ? 1 : 0) * (1 - rest) +
        0.039 * load
      const ankleX = Math.sin(angle) * 0.83
      const flutter = kickPhase * side * loose
      const free = {
        x: hipX + ankleX - ankle[0],
        y: side * (0.153 + 0.053 * lift) + shift + trail * (first ? 0.72 : 1.17) + 0.02 * side * load,
        clearance: Math.max(
          floor + 0.018 - p.z,
          hips - 0.856 * Math.cos(angle) + raise - ankle[2] + 0.11 * Math.max(0, flutter),
        ),
        pitch,
        yaw,
      }
      if ((posts && !open) || !wall || (!first && !load)) return free
      const toe = t.shift && toeStep(t.shift, side)
      const tuck = toe?.lift ?? 0
      const onCap = wall.cap > 0
      const set = open ? 1 - ease((freeDepth + 0.38) / 0.51) : 1
      const pressure = set * (first ? 1 : ease(load / 0.81))
      const blend = (lo: number, hi: number) => lo + pressure * (hi - lo)
      return {
        x: blend(free.x, lip - 0.227 + (onCap ? 0.088 : wall.inset) - 0.117 * tuck),
        y: blend(free.y, side * (0.19 + 0.048 * tuck) + (toe?.offset ?? 0)),
        clearance: blend(
          free.clearance,
          (onCap ? wall.cap - p.z : height - (first ? 1.69 : 1.583)) + 0.147 * tuck,
        ),
        pitch: blend(pitch, (onCap ? -0.12 : -0.43) - 0.293 * tuck),
        yaw: blend(yaw, side * (0.175 + 0.24 * tuck)),
      }
    },
  }
}
