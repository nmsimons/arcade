import { chimneyShoulder, onSeam, rimPoint, rimTargets } from './chimney.ts'
import type { Flight, Point } from './flight.ts'
import type { Tree } from './region.ts'
import type { BoardingPose } from './crew.ts'
import type { FootInput } from './pilot.ts'
import { ease } from './gait.ts'
import { pitch } from './gym.ts'
import { atHolds } from './gym.ts'
import { climbOn, moveOnFace, facePose, type Climb } from './bouldering.ts'
import { shimmy, slide, gripOffset, toeStep, type Shift } from './shimmy.ts'
import { nearbyTrees } from './valley.ts'
import { hangDepth, tuckHeight } from './ledge.ts'

type Pilot = Flight['pilot']
export type Ascent = {
  tree?: Tree
  yaw: number
  offset: number
  bottom: number
  top: number
  speed: number
  still: number
  heldAt?: number
  leanX: number
  leanY: number
  shift?: Shift
  route?: Climb
  chimney?: number
  catching: number
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export function trunk(f: Flight, dx: number, dy: number, reach: boolean): Ascent | undefined {
  const p = f.pilot
  for (const tree of (f.region?.nearbyTrees ?? nearbyTrees)(p.x, p.y)) {
    const u = tree.x - p.x,
      v = tree.y - p.y
    if (
      u * u + v * v > 0.85 ** 2 ||
      u * dx + v * dy < (reach ? -0.06 : 0.43) ||
      Math.abs(v * dx - u * dy) > 0.498
    )
      continue
    const top = tree.z + tree.h * 0.717 - 1.636
    if (top < tree.z + 0.43 || p.z > top + 0.1 || p.z < tree.z - 0.62) continue
    // Match the instanced fork in treeModels, including its seeded yaw.
    const seed = tree.x * 0.2163 + tree.y * 0.5791
    const rotation = tree.h === 8 ? 0 : (seed - Math.floor(seed)) * Math.PI * 2
    return {
      tree,
      yaw: Math.atan2(v, u),
      offset: 0,
      bottom: tree.z,
      top,
      speed: 0,
      still: 0,
      leanX: tree.kind === 2 ? 0.39 * Math.cos(rotation) + 0.23 * Math.sin(rotation) : 0,
      leanY: tree.kind === 2 ? 0.39 * Math.sin(rotation) - 0.23 * Math.cos(rotation) : 0,
      catching: 0.2,
    }
  }
}

export function facade(f: Flight, base: number, inset: number): Ascent | undefined {
  const p = f.pilot,
    t = p.travel,
    g = t.grip
  const yaw = Math.atan2(t.end.y - g.y, t.end.x - g.x)
  const site = f.region && !f.training ? undefined : atHolds(g.x, g.y, 0.019, f.training)
  const route = site ? climbOn(site.face(), p, site.x, site.y, site.bottom, site.normal * Math.PI / 2) : undefined
  if (site && !route) return
  return {
    yaw,
    offset: inset,
    bottom: base,
    top: g.z - hangDepth,
    speed: 0,
    still: 0,
    leanX: 0,
    leanY: 0,
    route,
    catching: route?.load ?? 0.18,
  }
}

// Radius of the tapered contact, including the fork above the first branches.
function radius(tree: Tree, z: number) {
  const k = tree.h / 8
  return tree.kind === 2
    ? k * clamp(0.261 - (0.038 * z) / k, 0.138, 0.27)
    : k * clamp(0.235 - (0.03 * z) / k, 0.078, 0.24)
}

function fork(a: Ascent, height: number) {
  const k = a.tree!.h / 8
  return clamp((height - 2.48 * k) / 3.4, 0, k)
}

export function scaleFace(
  p: Pilot,
  a: Ascent,
  m: FootInput,
  dt: number,
  clear: (x: number, y: number) => boolean,
) {
  if (a.route) return moveOnFace(p, a.route, m, dt)
  const t = p.travel,
    tree = a.tree
  const into = m.x * Math.cos(a.yaw) + m.y * Math.sin(a.yaw)
  if (into < 0.17) t.ascending = false
  // Ground speed is scaled for a walking approach. Keep the original
  // stick pressure (or a full key press) when that carries into a climb.
  const drive = Math.max(into, Math.hypot(m.across ?? 0, m.climb ?? 0))
  const up = clamp(t.ascending ? drive : (m.climb ?? into), -1, 1)
  const across = t.ascending ? 0 : (m.across ?? m.y * Math.cos(a.yaw) - m.x * Math.sin(a.yaw))
  const load = ease(t.time / a.catching)
  const stride = (p.z - a.bottom + 0.213) / pitch
  // Ease off when a knee comes over its hold, drive through the
  // planted leg in the second half. Take a shorter step on the way down.
  const target =
    up * (up < 0 ? 1.736 : tree ? 1.929 : 2.093) * (1 - 0.155 * Math.cos(stride * 2 * Math.PI)) * load
  const accel = target * a.speed < 0 || Math.abs(target) < Math.abs(a.speed) ? 21 : 14.3
  a.speed += clamp(target - a.speed, -accel * dt, accel * dt)
  const braking = Math.abs(a.speed) < 0.048 && Math.abs(up) < 0.05
  if (braking && !a.still) a.heldAt = stride
  a.still = clamp(a.still + dt * (braking ? 3.11 : -9.4), 0, 1)
  p.z = clamp(p.z + a.speed * dt, a.bottom, a.top)
  let x = t.grip.x,
    y = t.grip.y,
    back = 0.464 - a.offset
  if (a.chimney !== undefined) {
    if (a.shift || Math.abs(across) > .15) {
      const g = (a.shift ??= shimmy())
      const progress = a.chimney
      const move = slide(g, across, false, dt, distance =>
        p.z >= chimneyShoulder || onSeam(rimPoint(progress - distance)))
      a.chimney -= move
      // A corner at the base ceases to be a limit above the gallery.
      if (p.z >= chimneyShoulder) g.stop.fill(false)
      if (!g.speed && !g.hand && g.load < .001) a.shift = undefined
    }
    const rim = rimPoint(a.chimney)
    if (p.z < chimneyShoulder && !onSeam(rim)) return 'drop'
    a.yaw = rim.yaw
    Object.assign(t, rimTargets(rim))
    x = rim.x
    y = rim.y
  } else if (tree) {
    const lean = fork(a, p.z - tree.z + 1.1)
    x = tree.x + a.leanX * lean
    y = tree.y + a.leanY * lean
    back = clamp(radius(tree, p.z - tree.z + 1.03) + 0.429, 0.62, 0.806)
    // The stick moves the body around the trunk. The pilot continues
    // to face the bark, so a jump can leave on any bearing.
    if (a.shift || Math.abs(across) > 0.15) {
      const g = (a.shift ??= shimmy())
      const arc = slide(g, across, false, dt, (distance) => {
        const turn = a.yaw - distance / back
        return clear(x - back * Math.cos(turn), y - back * Math.sin(turn))
      })
      a.yaw -= arc / back
      if (!g.speed && !g.hand && g.load < 0.001) a.shift = undefined
    }
  }
  const yaw = a.yaw - t.facing
  p.yaw = t.facing + Math.atan2(Math.sin(yaw), Math.cos(yaw)) * load
  p.x = mix(t.start.x, x - back * Math.cos(a.yaw), load)
  p.y = mix(t.start.y, y - back * Math.sin(a.yaw), load)
  if (load === 1 && up < -0.04 && p.z <= a.bottom + 0.005) return 'ground'
  if (!tree && load === 1 && p.z >= a.top - 0.004) return 'rim'
}

// All four contacts use the spacing of the physical holds. One diagonal
// pair carries the load while the other moves, then their roles reverse.
// Index by height so braking and reversing never rewind a planted hand.
export function ascentPose(p: Pilot, a: Ascent): BoardingPose {
  if (a.route) return facePose(p, a.route)
  const t = p.travel
  const h = p.z - a.bottom
  const phase = (h + 0.213) / pitch
  const index = Math.floor(phase),
    fraction = phase - index
  const high = index % 2 ? 1 : -1
  const rest = ease(a.still)
  const swing = Math.sin(phase * Math.PI)
  const roll = -Math.cos(phase * Math.PI)
  const wave = Math.sin(fraction * 2 * Math.PI)
  const air = Math.sin(t.time * 3.38)
  const still = Math.sin(t.time * 2.42)
  const tree = a.tree
  const direction = clamp(a.speed / 0.57, -1, 1)
  const hips = 0.839 - 0.046 * wave + 0.017 * rest * air
  const load = clamp(a.speed / 2.23, -1, 1)
  const wallX = (t.grip.x - p.x) * Math.cos(p.yaw) + (t.grip.y - p.y) * Math.sin(p.yaw) + a.offset
  const bark = tree ? (tree.x - p.x) * Math.cos(p.yaw) + (tree.y - p.y) * Math.sin(p.yaw) : 0
  const along = a.leanX * Math.cos(p.yaw) + a.leanY * Math.sin(p.yaw)
  const lateral = a.leanY * Math.cos(p.yaw) - a.leanX * Math.sin(p.yaw)
  const across = tree ? (tree.y - p.y) * Math.cos(p.yaw) - (tree.x - p.x) * Math.sin(p.yaw) : 0
  const offset = tree
    ? 0
    : clamp((t.grip.y - p.y) * Math.cos(p.yaw) - (t.grip.x - p.x) * Math.sin(p.yaw), -0.172, 0.172)
  const hands = (side: number, boot: boolean) => {
    const holding = side === (boot ? -high : high)
    const progress = ease((fraction - (boot ? 0.17 : 0.033)) / (boot ? 0.787 : 0.776))
    // Commit to one hold when parking a hand. Moving across half a
    // stroke as we restart must never swap that hand to the other hold.
    const goal = (a.heldAt ?? phase) - index > (boot ? 0.5635 : 0.421)
    const moving = holding
      ? 0
      : mix(progress, goal ? 1 : 0, rest * ease(fraction / 0.235) * ease((1 - fraction) / 0.235))
    const i = index + (boot ? 0 : 3) + (holding ? 0 : 2 * moving - 1)
    return { height: 0.27 + i * pitch - h, lift: holding ? 0 : Math.sin(moving * Math.PI) }
  }
  return {
    reach: 0,
    hips,
    hipX: -0.052 + 0.042 * wave,
    duck: 0.184 + 0.053 * load + 0.061 * wave,
    shift: 0.077 * swing + 0.012 * rest * still + 0.044 * (a.shift?.lean ?? 0),
    roll: 0.127 * roll - 0.062 * swing,
    twist: -0.178 * roll + 0.104 * swing,
    shrug: 0.033 - 0.022 * wave + 0.009 * rest * air,
    kneeOut: tree ? 0.692 : 0.976,
    look: 0.393 + 0.179 * load + 0.082 * air,
    glance: 0.29 * roll * direction + 0.048 * rest * still,
    elbowDown: 0.35,
    hand(side): Point {
      const { height, lift } = hands(side, false)
      const r = tree ? radius(tree, h + height) : 0
      const reach = a.shift && gripOffset(a.shift, side)
      const arc = side * 0.991 + (reach?.offset ?? 0) / 0.62
      const lean = tree ? fork(a, h + height) : 0
      const x = tree ? bark + along * lean - Math.cos(arc) * r : wallX - 0.021
      const tuck = Math.max(lift, reach?.lift ?? 0)
      const y = tree ? across + lateral * lean + r * Math.sin(arc) + side * 0.031
        : offset + side * 0.302 + (reach?.offset ?? 0)
      return [x - 0.119 * tuck, y + side * 0.082 * tuck, height + 0.053 + 0.044 * tuck]
    },
    foot(side) {
      const { height, lift } = hands(side, true)
      const r = tree ? radius(tree, h + height) : 0
      const lean = tree ? fork(a, h + height) : 0
      const step = a.shift && toeStep(a.shift, side)
      const tuck = Math.max(lift, step?.lift ?? 0)
      const x = tree ? bark + along * lean - r * 0.706 - 0.216 : wallX - 0.227
      return {
        x: x - 0.124 * tuck,
        y:
          offset +
          across +
          lateral * lean +
          0.405 * (step?.offset ?? 0) +
          side * ((tree ? 0.114 + 0.36 * r : 0.267) + 0.095 * tuck),
        clearance: tuckHeight(Math.max(-h, height - 0.043 + 0.077 * tuck), hips),
        pitch: -0.367 - 0.37 * lift,
        yaw: side * (tree ? -0.17 : 0.196 + 0.158 * lift),
      }
    },
  }
}
