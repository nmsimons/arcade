import { movedIn } from './home.ts'
import type { Controls, Flight, Point } from './flight.ts'
import type { capturePose } from './poseTransfer.ts'
import { neighbours } from './district.ts'
import { worldPoint } from './buildings/axes.ts'
import { delta, distance, limited } from './dogMotion.ts'
import { prepareRide } from './dogRide.ts'
import { openToDog, type Track } from './dogPath.ts'
import { wakeTime } from './daybook.ts'
import { ease } from './gait.ts'
import { waterLevel } from './lake.ts'
import { walkingHeight } from './valley.ts'
import { advanceBall, ballFloor, leaveBall, type LooseBall, type BallBody } from './ballPhysics.ts'
import { ballContact, ballRadius } from './ballContact.ts'
import type { Ripple } from './swim.ts'

export { ballRadius }
const chargeTime = 0.78
export const swingTime = 13 / 60
export const leadPlant = 0.142
export const gripOffset = 0.071

// The ball leaves on the tangent of the glove's arc. The same point
// and velocity drive both the last frames in the hand and free flight.
export function delivery(charge: number) {
  const power = ease(charge)
  const high = ease((charge - 0.13) / 0.59)
  const side = 4 * high * (1 - high)
  return {
    power,
    high,
    side,
    x: 0.706 + 0.08 * high + 0.101 * side,
    y: -0.264 + 0.013 * high - 0.175 * side,
    z: 1.105 + 0.642 * high,
    speed: 4.1 + power * 6.16,
    rise: 1.49 + power * 3.37,
    recover: 0.42 + 0.135 * power,
  }
}
type Mark = { x: number; y: number; yaw: number }
type Play = {
  kind: 'pick' | 'take' | 'put' | 'throw'
  mark?: Mark
  pick?: number
  put?: Track
  wait: number
  time: number
  go?: number
  aim?: number
  power: number
}

// One live throw. Taking a spare leaves the previous ball exactly where
// it came to rest. A recovered ball can take its turn again, too.
type Chase = {
  time: number
  target: Track
  rethink: number
  scoop: number
  home: Track[]
  shore?: Track
  boarding?: boolean
  returning?: boolean
  checked?: boolean
  nearest?: number
  lastGain?: number
}
const cabin = neighbours.pilot.lot
function tray(cabin: typeof neighbours.pilot.lot) {
  const ballTray = { ...worldPoint(cabin, -1.27, 4.61), z: cabin.z }
  const spareBalls = [-0.151, 0, 0.151].map((offset, i) => ({
    ...worldPoint(cabin, -1.27 - offset, 4.61),
    z: cabin.z + 0.035 + ballRadius,
    spin: i * 1.8 + 0.34,
  }))
  return { ballTray, spareBalls }
}
export const riversideTray = tray(cabin)
const turnoffTray = tray(neighbours.turnoff.lot)
export const { ballTray, spareBalls } = riversideTray
export const ballsAtHome = (f: Flight) => movedIn(f.day) ? turnoffTray : riversideTray

export function tennisBall(home = cabin) {
  return {
    ...worldPoint(home, -0.62, 6.94),
    z: home.z + ballRadius,
    strays: [] as (LooseBall | BallBody)[],
    place: 'ground' as BallBody['place'],
    supported: undefined as boolean | undefined,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    bounces: 0,
    lift: 0,
    play: undefined as Play | undefined,
    unwind: undefined as (ReturnType<typeof capturePose> & { left?: Point; right?: Point }) | undefined,
    watch: undefined as { yaw: number; pitch: number; weight: number } | undefined,
    firstStep: undefined as number | undefined,
    chase: undefined as Chase | undefined,
    ripples: [] as Ripple[],
  }
}
export type Ball = ReturnType<typeof tennisBall>

export function freeHand(f: Flight, airborne = false) {
  const p = f.pilot
  return (
    p.mode === 'walking' &&
    (p.travel.mode === 'ground' || (airborne && p.travel.mode === 'air')) &&
    (!f.rooms?.cut || !f.rooms.contains(p.x, p.y, p.z)) &&
    !f.conversation &&
    !f.carry &&
    !f.pepper?.pet &&
    !f.pepper?.ride?.call &&
    f.hose.place !== 'hands' &&
    !f.hose.transfer &&
    f.kit.place !== 'hands' &&
    !f.kit.transfer &&
    !f.sliders.handle &&
    !f.crash &&
    f.time >= wakeTime
  )
}

function withinReach(f: Flight, ball: LooseBall) {
  const p = f.pilot
  return (
    distance(p, ball) < 1.64 &&
    Math.abs(ball.z - ballRadius - p.z) < 0.28 &&
    openToDog(f, p, { x: ball.x, y: ball.y, z: ball.z - ballRadius })
  )
}

export function pepperOffering(f: Flight) {
  const p = f.pilot,
    d = f.pepper
  return (
    f.ball?.place === 'mouth' &&
    d &&
    !d.ride &&
    !d.jump &&
    !d.swim &&
    !f.ball.chase?.shore &&
    distance(p, d) < (d.speed > 1.3 ? 1.29 : 1.84) &&
    Math.abs(p.z - d.z) < 0.3 &&
    openToDog(f, p, d)
  )
}

function available(f: Flight, b: Ball): { kind: Play['kind']; pick?: number } | undefined {
  if (b.place === 'hand') return { kind: 'throw' }
  if (b.place === 'ground' && !b.chase?.scoop) {
    if (withinReach(f, b)) return { kind: 'pick' }
    if (b.chase) return
    const pick = b.strays.findIndex(
      (ball) => (!('place' in ball) || ball.place === 'ground') && withinReach(f, ball),
    )
    if (pick !== -1) return { kind: 'pick', pick }
    const spare = ballsAtHome(f).spareBalls[b.strays.length]
    if (spare && withinReach(f, spare)) return { kind: 'pick', pick: b.strays.length }
  }
  if (pepperOffering(f)) return { kind: 'take' }
}

// Near a porch the natural step backwards can put a boot through the
// wall. Approach from the open side instead, keeping the same reach.
function pickupMark(f: Flight, target: Track, reach: number) {
  const p = f.pilot
  const direction = distance(target, p) < 0.1 ? p.yaw : Math.atan2(target.y - p.y, target.x - p.x)
  for (const angle of [0, 0.44, -0.44, 0.9, -0.9, 1.38, -1.38, 1.9, -1.9, Math.PI]) {
    const yaw = direction + angle
    const x = target.x - reach * Math.cos(yaw),
      y = target.y - reach * Math.sin(yaw)
    if (openToDog(f, p, { x, y, z: p.z })) return { x, y, yaw }
  }
}

function atTray(f: Flight) {
  const { ballTray } = ballsAtHome(f)
  return distance(f.pilot, ballTray) < 1.65 && Math.abs(f.pilot.z - ballTray.z) < 0.28
}

export function ballHint(f: Flight, action: string, drop: string) {
  const b = f.ball
  if (!b || !freeHand(f)) return
  if (b.play) {
    if (b.play.kind === 'throw' && b.play.go === undefined) return 'Release ' + action + ' to throw'
    return
  }
  const offer = available(f, b)
  switch (offer?.kind) {
    case 'pick':
      if (offer.pick === b.strays.length) return action + '  Take spare ball'
      return action + '  Pick up ball'
    case 'take':
      return action + '  Take ball from Pepper'
    case 'throw':
      return action + '  Toss · Hold to throw farther' + (f.pilot.speed < 0.25 ? '    ' + drop + '  Put down' : '')
  }
}

function launch(f: Flight, b: Ball, charge: number, dt: number, elapsed: number) {
  const p = f.pilot,
    c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const { x: u, y: v, z, speed, rise } = delivery(charge)
  b.place = 'flying'
  b.firstStep = elapsed
  b.z = p.z + z
  // A throw made right beside a wall must start on the pilot's side.
  b.x = p.x
  b.y = p.y
  for (let i = 1; i <= 16; i++) {
    const x = p.x + ((c * u - s * v) * i) / 16,
      y = p.y + ((s * u + c * v) * i) / 16
    if (ballFloor(f, x, y, b.z) > b.z - ballRadius || ballContact(f, x, y, b.z)) break
    b.x = x
    b.y = y
  }
  b.vx = speed * c
  b.vy = speed * s
  b.vz = rise
  b.bounces = 0
  const d = f.pepper
  if (d && !d.ride && !d.swim && distance(d, p) < 14) {
    d.trail.length = 0
    d.sidestep = undefined
    d.lost = false
    d.awake = true
    d.nap = 0
    // Lead the throw once, including rebounds. A straight projection
    // would send her over a rail the ball was about to bounce off.
    const future = { ...b }
    for (let i = 0; i < 4 / dt && future.place === 'flying'; i++) advanceBall(f, future, i ? dt : elapsed)
    const { x, y, z: height } = future
    b.chase = { time: 0, target: { x, y, z: height }, rethink: 0, scoop: 0, home: [{ x: p.x, y: p.y, z: p.z }] }
  }
  b.watch = { yaw: 0, pitch: 0, weight: 0 }
}

export function touchTime(play: Play) {
  return play.kind === 'take' ? 0.33 : 0.41
}

// Release from the resting glove only after the approach has succeeded.
// A blocked door or an interrupted walk to the truck costs no ball.
function dropAtDoor(f: Flight, b: Ball) {
  const p = f.pilot
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  b.x = p.x + 0.124 * c + 0.35 * s
  b.y = p.y + 0.124 * s - 0.35 * c
  b.z = p.z + 0.824
  b.place = 'flying'
  b.bounces = 0
  b.vx = b.vy = b.vz = 0
  if (f.pepper) prepareRide(f, f.pepper, p.mode === 'mounting' ? 'truck' : 'aircraft')
  const ride = f.pepper?.ride
  const step = ride?.stage === 'approach' && ride.path.at(-1)
  if (!step) return
  // Let the bounce carry it just past the boots, within a muzzle's
  // reach of the last paw print before Pepper hops over the sill.
  const dx = step.x - b.x,
    dy = step.y - b.y
  const gap = Math.max(0.001, Math.hypot(dx, dy))
  const fraction = 1 - 0.41 / gap
  const fall = Math.sqrt((2 * Math.max(0.2, b.z - step.z - ballRadius)) / 9.81)
  const speed = fraction / (fall * 1.82 + 0.025)
  b.vx = dx * speed
  b.vy = dy * speed
  const target = { x: b.x + dx * fraction, y: b.y + dy * fraction, z: step.z + ballRadius }
  b.chase = { time: 0, target, rethink: 0, scoop: 0, home: [], boarding: true }
}

// An X press starts one action. Keeping that press down during a
// pickup never throws the ball. A new press starts the wind-up.
export function playBall(
  f: Flight,
  input: Controls,
  use: boolean,
  dt: number,
  lineUp: (f: Flight, mark: Mark, dt: number) => boolean,
) {
  const p = f.pilot,
    b = f.ball
  if (!b) return false
  const m = input.walk
  if (!freeHand(f) || m?.jump || input.vehicle || input.inspecting) {
    b.play = undefined
    return false
  }
  if (!b.play) {
    const put =
      b.place === 'hand' && m?.drop && !p.travel.dropping && p.speed < 0.25 && Math.hypot(m.x, m.y) < 0.04
    if (!use && !put) return false
    const action = put ? { kind: 'put' as const } : available(f, b)
    if (!action) {
      // Do not turn an early press by the tray into a wall climb.
      if (!atTray(f)) return false
      p.feedback =
        b.place === 'mouth'
          ? 'Pepper has the ball'
          : b.chase || b.place === 'flying'
            ? 'Playing fetch'
            : 'Out of spare balls'
      p.messageUntil = f.time + 1
      return true
    }
    const { kind } = action
    p.feedback = ''
    const a: Play = { ...action, time: 0, wait: 0, power: 0 }
    if (kind === 'put') {
      const x = p.x + 0.58 * Math.cos(p.yaw),
        y = p.y + 0.58 * Math.sin(p.yaw)
      const z = walkingHeight(x, y, p.z, f.parking)
      if (Math.abs(z - p.z) > 0.22 || z <= waterLevel(x, y) || !openToDog(f, p, { x, y, z })) return false
      a.put = { x, y, z: z + ballRadius }
    }
    if (kind === 'pick') {
      const target = a.pick === undefined ? b : (b.strays[a.pick] ?? ballsAtHome(f).spareBalls[a.pick])
      a.mark = pickupMark(f, target, 0.58)
      if (!a.mark) return true
      b.chase = undefined
    }
    b.play = a
    b.unwind = undefined
  }
  const a = b.play
  if (a.kind === 'pick' && b.place !== 'hand') {
    const target = a.pick === undefined ? b : b.strays[a.pick]
    if (target && 'place' in target && target.place !== 'ground') {
      b.play = undefined
      return true
    }
  }
  a.wait += dt
  // Accept X on approach. Let Pepper brake before choosing the handoff
  // point, then she can stay still while the pilot steps into reach.
  if (a.kind === 'take' && !a.mark) {
    const dog = f.pepper!
    if (dog.speed > 0.015 || dog.shake) {
      lineUp(f, { x: p.x, y: p.y, yaw: Math.atan2(dog.y - p.y, dog.x - p.x) }, dt)
      return true
    }
    a.mark = pickupMark(f, dog, 0.965)
    if (!a.mark) {
      b.play = undefined
      return true
    }
  }
  p.travel.crouch *= Math.exp(-dt / 0.084)
  p.travel.landing = Math.max(0, p.travel.landing - dt * 4)
  p.travel.dropping = !!m?.drop
  if (a.kind === 'throw' && a.go === undefined) {
    if (input.actionHeld) {
      a.power = Math.min(1, a.power + dt / chargeTime)
      // Input is expressed as a fraction of sprint speed. A walking
      // keyboard direction is only about 0.14 after that conversion.
      if (m && Math.hypot(m.x, m.y) > 0.05) a.aim = Math.atan2(m.y, m.x)
    } else a.go = Math.max(0.16, a.time)
  }
  // Let a running pilot brake on his actual stride. Aim with the
  // regular turn steps so the boots stay planted under a held throw.
  if (a.kind === 'throw' || a.kind === 'put') {
    const turn = a.aim === undefined ? 0 : delta(a.aim, p.yaw)
    if (
      p.speed ||
      p.turn ||
      p.feet.some((foot) => foot.start) ||
      Math.abs(turn) > 0.009 ||
      Math.abs(p.drive) > 0.01 ||
      Math.abs(p.look) > 0.015
    ) {
      const yaw = p.yaw + limited(turn, dt * 7.5)
      lineUp(f, { x: p.x, y: p.y, yaw }, dt)
      if (p.speed || p.turn || Math.abs(turn) > 0.12 || p.feet.some((foot) => foot.start)) {
        if (a.kind === 'throw' && p.speed < 3.2) a.time += dt
        if (a.go !== undefined) a.go = Math.max(a.time, a.go)
        if (a.wait - a.time > 2.25 && !input.actionHeld) b.play = undefined
        return true
      }
    }
  } else if (a.mark && !a.time && !lineUp(f, a.mark, dt)) {
    if (a.wait > 2.25 || m?.drop) b.play = undefined
    return true
  }
  a.time += dt
  // Release an idle headset check through its normal arc. Reset the
  // idle clock at full reach, when both arms and hips are keyed.
  p.arms.radio = Math.max(0, p.arms.radio - dt / 0.31)
  if (a.time >= (a.kind === 'throw' ? 0.16 : touchTime(a))) p.idle = 0
  if (a.kind === 'throw') {
    if (a.go !== undefined) {
      const since = a.time - a.go - swingTime
      if (since >= 0 && b.place === 'hand') launch(f, b, a.power, dt, since)
      // Keep the planted beat, then make room for the next stride.
      if (since > 0.14 && m) a.time += dt * 0.38 * Math.min(1, Math.hypot(m.x, m.y) * 5)
      if (since > delivery(a.power).recover) b.play = undefined
    }
  } else {
    if (a.time >= touchTime(a)) {
      if (a.kind === 'put' && b.place === 'hand' && a.put) {
        Object.assign(b, a.put)
        b.place = 'ground'
      } else if (a.kind !== 'put' && b.place !== 'hand') {
        if (a.pick !== undefined) {
          const next = b.strays[a.pick] ?? ballsAtHome(f).spareBalls[a.pick]
          b.strays[a.pick] = leaveBall(b)
          b.x = next.x
          b.y = next.y
          b.z = next.z
          b.spin = next.spin
        }
        b.place = 'hand'
      }
    }
    if (a.time > touchTime(a) + 0.38) b.play = undefined
  }
  return true
}

// Watch the flight, then follow Pepper back to the pilot's feet.
// The player can turn or walk away at any point. Only the head follows.
function watchThrow(f: Flight, b: Ball, dt: number) {
  const p = f.pilot,
    w = b.watch!
  if (b.place === 'hand' || !freeHand(f)) {
    b.watch = undefined
    return
  }
  const dog = b.place === 'mouth' ? f.pepper : undefined
  const at = dog ?? b
  const angle = delta(Math.atan2(at.y - p.y, at.x - p.x), p.yaw)
  const watching = b.place === 'flying' || b.chase || (dog && !dog.ride)
  const interested = watching && Math.abs(angle) < 1.48 && p.speed < 0.45
  const target = Math.atan2(at.z + (dog ? 0.51 : 0) - p.z - 1.65, distance(p, at))
  const follow = 1 - Math.exp(-dt / 0.115)
  w.yaw += (limited(angle, 0.72) - w.yaw) * follow
  w.pitch += (limited(target, 0.64) - w.pitch) * follow
  w.weight = Math.min(1, w.weight + (interested ? 5 : -4) * dt)
  if (w.weight <= 0) b.watch = undefined
  else p.arms.radio = 0
}

export function stepBall(f: Flight, b: Ball, dt: number) {
  if (b.unwind && (f.time >= b.unwind.start + b.unwind.duration || !freeHand(f, true))) b.unwind = undefined
  if (b.watch) watchThrow(f, b, dt)
  if (b.play && !freeHand(f)) b.play = undefined
  if (b.place === 'hand' && (f.pilot.mode === 'mounting' || (f.pilot.mode === 'entering' && !f.pilot.rappel)))
    dropAtDoor(f, b)
  if (b.lift) b.lift = Math.max(0, b.lift - dt)
  if (b.ripples.length) {
    for (const r of b.ripples) r.age += dt
    while (b.ripples[0]?.age >= 0.55) b.ripples.shift()
  }
  for (const left of b.strays) if ('place' in left) advanceBall(f, left, dt, b.ripples)
  advanceBall(f, b, b.firstStep ?? dt, b.ripples)
  b.firstStep = undefined
}
