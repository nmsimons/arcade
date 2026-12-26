import type { Flight, Point } from './flight.ts'
import type { BoardingPose } from './crew.ts'
import { Mesh } from './geometry.ts'
import { form, shell } from './forms.ts'
import { ease } from './gait.ts'
import { capturePose, transferPose } from './poseTransfer.ts'
import {
  ballRadius,
  ballsAtHome,
  riversideTray,
  delivery,
  freeHand,
  gripOffset,
  leadPlant,
  swingTime,
  touchTime,
  type Ball,
} from './ball.ts'

let baked: Mesh | undefined

// A single bent cream seam divides the two panels. The panels actually
// meet on the seam so the ball can tumble without a flickering overlay.
export function ballMesh() {
  if (baked) return baked
  const m = new Mesh()
  const rings = [-1.39, -0.96, -0.53, -0.115, 0.115, 0.53, 0.96, 1.39].map((a) =>
    Array.from({ length: 12 }, (_, i): Point => {
      const u = (i * Math.PI) / 6
      const angle = a + 0.46 * Math.cos(a) * Math.sin(2 * u)
      const r = ballRadius * Math.cos(angle)
      return [r * Math.cos(u), r * Math.sin(u), ballRadius * Math.sin(angle)]
    }),
  )
  shell(m, rings, (band) => (band === 3 ? 0xfff8cb : 0xe5ff24))
  return (baked = m)
}

export function looseBall(m: Mesh, b: Ball['strays'][number]) {
  const before = m.transform
  const c = Math.cos(b.spin),
    s = Math.sin(b.spin)
  m.transform = ([x, y, z]) => before([b.x + c * x + s * z, b.y + y, b.z + c * z - s * x])
  m.stamp(ballMesh())
  m.transform = before
}

// An open timber tray under the porch. Only the remaining balls are
// stamped. A trip back to an empty tray looks like one.
export function drawBallTray(m: Mesh, b: Ball, { ballTray, spareBalls } = riversideTray) {
  const { x, y, z } = ballTray
  m.box(x - 0.258, y - 0.107, z, 0.516, 0.214, 0.035, 0x925736)
  for (const edge of [-0.258, 0.233]) m.box(x + edge, y - 0.107, z + 0.035, 0.025, 0.214, 0.129, 0xae7849)
  for (const edge of [-0.107, 0.085]) m.box(x - 0.234, y + edge, z + 0.035, 0.468, 0.022, 0.06, 0xca9258)
  for (let i = b.strays.length; i < spareBalls.length; i++) looseBall(m, spareBalls[i])
}

const mix = (a: number, b: number, t: number) => a + t * (b - a)
const blend = (a: Point, b: Point, t: number): Point => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
]

// The leather wraps around opposite sides of the ball. The broad
// shape of four curled fingers and an opposing thumb reads at a distance.
let gripBake: Mesh | undefined
export function gripMesh() {
  if (gripBake) return gripBake
  const glove = new Mesh()
  glove.material = 26
  form(
    glove,
    [
      [-0.102, 0, -0.022, 0.043, 0.032],
      [-0.067, 0, -0.039, 0.058, 0.037],
      [-0.023, 0, -0.063, 0.052, 0.025],
      [0.016, 0, -0.068, 0.042, 0.022],
      [0.042, 0.002, -0.048, 0.032, 0.015],
    ],
    [0x79462d, 0x905938, 0x985e3b, 0x915637],
    6,
    true,
  )
  form(
    glove,
    [
      [-0.087, -0.014, 0.012, 0.036, 0.037],
      [-0.059, -0.031, 0.034, 0.039, 0.032],
      [-0.025, -0.044, 0.051, 0.026, 0.026],
      [0.013, -0.037, 0.057, 0.024, 0.021],
      [0.026, -0.034, 0.053, 0.013, 0.014],
    ],
    [0x8c5838, 0x995e3d, 0xa96d44, 0x995e3d],
    6,
    true,
  )
  return (gripBake = glove)
}

// Carry it behind the knuckles. The fingertips curl back toward the
// thigh and the wrist only turns under the ball to toss or reach.
export function drawBallHand(
  m: Mesh,
  hand: Point,
  elbow: Point,
  place: (x: number, y: number, z: number) => Point,
  holding: boolean,
  grip = 0,
  reach = 1,
) {
  const rise = hand[2] - elbow[2]
  const swing = Math.atan2(rise, hand[0] - elbow[0])
  const pitch = (1 - grip) * (-2.99 + 1.17 * ease((swing + 1.94) / 2.19))
  // As the forearm rises on a sprint, roll out to clear the cuff.
  const out = (1 - grip) * (0.412 + 0.93 * ease((swing + 0.8) / 1.51))
  const roll = mix(-2.54, -0.28 - 2.32 * ease((rise + 0.2) / 0.5), grip)
  const c = Math.cos(pitch),
    s = Math.sin(pitch),
    u = Math.cos(roll),
    v = Math.sin(roll),
    l = Math.cos(out),
    r = Math.sin(out)
  const spread = holding ? 1 : reach * (1 + 0.63 * (1 - reach))
  m.transform = ([a, b, h]) => {
    const along = (a + gripOffset) * reach
    const z = (h * u + b * v) * spread,
      y = (b * u - h * v) * spread,
      x = along * l + r * y
    return place(hand[0] + c * x - s * z, hand[1] + l * y - along * r, hand[2] + s * x + c * z)
  }
  m.stamp(gripMesh())
  if (holding) m.stamp(ballMesh())
}

// Jump or look around straight away. Keep the last shoulder turn and
// elbow directions while the hands swing back into the new action.
export function interruptThrow(f: Flight, pose: BoardingPose) {
  const b = f.ball!
  if (b.play?.time && pose.foot) {
    ballPose(f, pose)
    b.unwind = {
      ...capturePose(pose, 0.21, f.time),
      left: pose.elbowPole?.(-1),
      right: pose.elbowPole?.(1),
    }
  }
  b.play = undefined
}

// The same mesh changes owner only on contact, using the solved glove
// on the way up and the actual moving snout while Pepper has it.
export function ballPose(f: Flight, pose: BoardingPose) {
  const b = f.ball
  if (!b) return
  if (b.place === 'hand' && (f.pilot.mode === 'toTruck' || (f.pilot.mode === 'approaching' && !f.pilot.rappel))) {
    pose.prop = 'ball'
    return
  }
  if (!freeHand(f, true)) return
  if (b.place === 'hand') pose.prop = 'ball'
  if (b.watch) {
    const w = ease(b.watch.weight)
    pose.focus = w
    pose.glance = b.watch.yaw * w
    pose.look = b.watch.pitch * w
  }
  if (b.unwind && pose.foot) {
    const from = b.unwind
    Object.assign(pose, transferPose(from, { ...pose }, f.time))
    pose.elbowPole = (side) => (side < 0 ? from.left : from.right)
    return
  }
  const a = b.play
  if (!a?.time) return
  if (a.kind === 'throw') return throwPose(f, pose, a)

  const p = f.pilot,
    t = a.time,
    take = a.kind === 'take',
    at = touchTime(a)
  const down = ease(t / at) * ease((at + 0.38 - t) / 0.38)
  pose.ballFingers = 1 - ease(Math.abs(t - at) / 0.17)
  const target = a.pick !== undefined && b.place !== 'hand' ? (b.strays[a.pick] ?? ballsAtHome(f).spareBalls[a.pick]) : b
  const goal: Point = take
    ? [0.479, -0.013, (f.pepper?.z ?? p.z) - p.z + 0.512]
    : [0.58 - gripOffset, -0.014, 0.081 + (a.put ?? target).z - ballRadius - p.z]
  pose.hips = mix(pose.gait!.height, take ? 0.673 : 0.427, down)
  pose.hipX = -(take ? 0.019 : 0.07) * down
  pose.duck = (take ? 0.855 : 1.29) * down
  pose.focus = mix(pose.focus ?? 0, 1, down)
  pose.look = mix(pose.look ?? 0, -0.55, down)
  pose.kneeOut = 0.44 * down
  pose.twist = 0.14 * down
  pose.shift = mix(pose.gait!.shift, -0.041, down)
  pose.gripWeight = () => down
  pose.hand = (side) => (side < 0 ? [...goal] : [0.25, 0.375, 0.741])
  const legs = pose.foot!
  pose.foot = (side) => {
    const foot = legs(side)
    return { ...foot, pitch: foot.pitch - (side < 0 ? 0.84 : 0.22) * down }
  }
}

function bezier(a: Point, b: Point, c: Point, d: Point, t: number): Point {
  const s = 1 - t
  const at = (i: number) => s * s * s * a[i] + 3 * t * s * s * b[i] + 3 * t * t * s * c[i] + t * t * t * d[i]
  return [at(0), at(1), at(2)]
}

function throwPose(f: Flight, pose: BoardingPose, a: NonNullable<Ball['play']>) {
  const { power, high, side: wide, x, y, z, speed, rise, recover } = delivery(a.power)
  const go = a.go ?? a.time
  const coil = ease(Math.min(a.time, go) / 0.16)
  const cast = Math.max(0, a.time - go)
  const after = Math.max(0, cast - swingTime)
  pose.ballFingers = 1 - ease(after / 0.133)
  const settle = ease((after - 0.115) / (recover - 0.115))
  const weight = coil * (1 - settle)
  // First load the back leg. The hips lead the chest, the chest leads
  // the elbow, and only then does the glove come over the top.
  const drive = ease((cast - 0.026) / 0.18)
  const turn = ease((cast - 0.078) / 0.213)
  const across = ease((cast - 0.142) / 0.206)
  const follow = ease((cast - 0.167) / 0.186)
  const replant = ease((after - 0.092) / (0.54 * recover - 0.092))
  const rock = ease((after - 0.095) / (0.804 * recover - 0.095))
  const load = coil * (1 - rock)
  // Settle into a long hold. Soften the guiding arm and take a breath
  // over the back leg without waving the ball or moving either boot.
  const rest = ease((a.time - 0.76) / 0.38) * (1 - drive) * (0.026 + 0.013 * Math.sin(2.62 * (a.time - 0.8)))
  const gait = pose.gait!,
    motion = pose.action!
  gait.pelvis = mix(gait.pelvis, mix(-0.24 - 0.53 * power, 0.25 + 0.255 * power, drive), weight)
  motion.hipRoll = mix(motion.hipRoll, mix(0.06, -0.09, drive), weight)
  motion.swing *= 1 - weight
  motion.lean *= 1 - weight
  gait.lead *= 1 - weight
  pose.twist = mix(-0.44 - 0.91 * power, 0.61 + 0.59 * power, turn) * weight
  pose.roll = mix(0.043 + 0.067 * power, -0.09 - 0.155 * power, turn) * weight
  pose.shift =
    mix(gait.shift, mix(-0.081 - 0.041 * power, 0.056 + 0.058 * power, drive), load) - 0.067 * (rock - settle)
  pose.hipX = mix(-0.066 - 0.056 * power, 0.16 + 0.152 * power, drive) * load
  pose.hips = mix(gait.height, 0.896 - 0.047 * power + 0.047 * drive - 0.058 * follow - rest * 0.68, weight)
  pose.duck = mix(-0.073 - 0.1 * power, 0.341 + 0.405 * power, across) * weight
  pose.kneeOut = weight * (0.17 + 0.27 * (1 - drive))
  // Keep sight of the target when the shoulders turn underneath.
  pose.focus = mix(pose.focus ?? 0, 1, weight)
  pose.glance = mix(pose.glance ?? 0, 0, weight) + pose.twist * 0.097
  pose.look = mix(pose.look ?? 0, 0.053 + 0.115 * high, weight) + 0.42 * pose.duck
  const legs = pose.foot!
  pose.foot = (side) => {
    const foot = legs(side)
    // Pivot around the toe of the driving foot. The other boot lands
    // ahead of the hips and stays there right through the follow-through.
    if (side < 0)
      return { ...foot, pitch: foot.pitch - (0.54 + 0.51 * power) * ease((cast - 0.095) / 0.175) * (1 - replant) }
    const out = ease(cast / leadPlant)
    const back = ease((after - 0.54 * recover) / (0.46 * recover))
    const step = out - back
    const lift = Math.sin(Math.PI * step) * (out === 1 ? 0.47 : 1)
    const dx = step * (0.243 + 0.19 * power)
    const dy = step * 0.035 + 0.065 * lift
    const p = f.pilot,
      c = Math.cos(p.yaw),
      s = Math.sin(p.yaw)
    const grade = p.gradeX * (c * dx - s * dy) + p.gradeY * (s * dx + c * dy)
    return {
      ...foot,
      x: foot.x + dx,
      y: foot.y + dy,
      yaw: foot.yaw - 0.16 * step,
      pitch: foot.pitch + lift * (out < 1 ? -0.33 + 0.61 * out : -0.29),
      clearance: foot.clearance + grade + (0.076 + 0.066 * power) * lift,
    }
  }

  const swing = Math.min(1, cast / swingTime)
  const set: Point = [
    -0.288 - 0.328 * high + 0.285 * wide,
    -0.402 - 0.275 * wide + 0.023 * high,
    0.908 + 0.813 * high - rest,
  ]
  const letGo: Point = [x - gripOffset, y, z]
  const reachTime = 0.17 + 0.061 * power
  const tangent = (t: number): Point => [letGo[0] + (speed * t) / 3, letGo[1], z + (rise * t) / 3]
  // Carry the hand past release before folding over the leading leg.
  const extension: Point = [0.923 + 0.209 * high, -0.125 + 0.168 * high, 1.305 + 0.026 * high]
  const end: Point = [0.821 + 0.012 * high, 0.032 + 0.296 * high, 1.36 - 0.454 * high]
  const reachT = 0.095
  const cross = (t: number): Point => [
    extension[0] + 0.33 * t,
    extension[1] + (0.54 + 0.42 * high) * t,
    extension[2] + (0.59 - 2.84 * high) * t,
  ]
  const hand =
    after === 0
      ? bezier(
          set,
          [set[0] - 0.076, -0.412 - 0.16 * high - 0.19 * wide, set[2] - 0.089 + 0.084 * high],
          tangent(-swingTime),
          letGo,
          swing,
        )
      : after < reachT
        ? bezier(letGo, tangent(reachT), cross(-reachT), extension, after / reachT)
        : bezier(
            extension,
            cross(reachTime - reachT),
            end,
            end,
            Math.min(1, (after - reachT) / (reachTime - reachT)),
          )
  // The free arm points the throw, then pulls back against the ribs.
  pose.gripWeight = (side) => (side < 0 ? coil * (1 - ease((after - reachTime) / (recover - reachTime))) : weight)
  pose.hand = (side) =>
    side < 0
      ? hand
      : blend(
          [0.52 + 0.038 * power, 0.277 - 0.072 * power, 1.23 + 0.188 * high - 2.1 * rest],
          [0.372 + 0.14 * power, 0.482, 1.097],
          turn,
        )
  pose.elbowPole = (side) =>
    side < 0
      ? blend(
          blend(
            [-1, -0.575, -0.123 - 0.786 * high],
            [-0.87 + 1.58 * high, -0.69, -0.69 * high - 0.19],
            ease((swing - 0.15) / 0.66),
          ),
          [-0.41, -0.98, -0.24],
          ease(after / 0.13),
        )
      : [-1.17, 0.47, -0.55]
}
