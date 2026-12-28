/**
 * Render interpolation: each drawn frame shows the world one physics step behind real time, blended between the
 * last two states it captured, so motion is even at any refresh rate (144 Hz, 75 Hz, variable refresh, missed
 * frames), not only where a frame is a whole number of 1/120 s steps.
 *
 * Presentation only. `apply` writes blended values into the live run, the camera and renderers read them, and
 * `restore` writes back the exact current values before anything else runs, so physics, golden traces and recorded
 * runs never see a blended number. It works on the live objects, not copies, because effects, the idle glance, the
 * power-down beat and the camera's smoothing are keyed by the run's and player's identity.
 *
 * A frame that ran steps captures the current state: its continuous fields and each actor's solved pose. The next
 * frame blends from that capture to its own, across however many steps ran between them, at the shown time
 * (steps run, less one, plus the accumulator's leftover fraction). That time always lies inside the pair, so the
 * blend never extrapolates, and poses are solved once per captured frame, never for a state that was not drawn.
 *
 * Discrete state (facing, phases, doors, switches, modes, displays) is always the current step's. A body snaps to
 * its current state when it moves further than it could in the span (a teleport or respawn), when its object or
 * shape changes, or when something changed it outside a physics step (a restart). A pose snaps when facing,
 * inversion, wall or size differ between the two, or when a joint jumps relative to the body.
 */
import type { AthletePose } from './athleteRig.ts'
import { setPresentedAthletePose, presentedAthletePose } from './athletePose.ts'
import { bodySize } from './sizeFrame.ts'
import { STEP } from './model.ts'
import type { Player } from './model.ts'
import type { LightingWorld } from './lightingModel.ts'
import type { Run } from './challenge.ts'
import { WATER_STEP } from './waterSurface.ts'
import { pendingRise, pendingSwimmerLift } from './waterTransport.ts'
import type { WaterLevels } from './waterLevel.ts'
import { crateSliding, pushingSlidingCrate, setDrawOrigin } from './pixelGrid.ts'

type Key = string | number
/** Which fields of one object blend. `angles` turn the short way round; `limit` is the farthest the first two
 * (a position) may move per step before the object counts as teleported. */
interface Channel { keys: readonly Key[]; angles?: readonly boolean[]; limit?: number; points?: boolean }

/** No body in the game moves this far in one step: further is a teleport, respawn or reset. */
const TELEPORT = 40
const PLAYER: Channel = { keys: ['x', 'y', 'vx', 'vy', 'crouch', 'reach'], limit: TELEPORT }
const PROP: Channel = { keys: ['x', 'y', 'angle'], angles: [false, false, true], limit: TELEPORT }
const XY: Channel = { keys: ['x', 'y'], limit: TELEPORT }
const ROBOT: Channel = { keys: ['x', 'y', 'angle', 'collapse', 'time'], angles: [false, false, true], limit: TELEPORT }
const VEC: Channel = { keys: [0, 1], limit: TELEPORT }
const NODES: Channel = { keys: ['x', 'y'], limit: TELEPORT, points: true }
const ELAPSED: Channel = { keys: ['elapsed'] }
const AGE: Channel = { keys: ['age'] }
const DEPRESSION: Channel = { keys: ['depression'] }
const PICKUP: Channel = { keys: ['collectedAge', 'lostAge'] }
const SLIDING: Channel = { keys: ['x', 'y', 'angle', 'amount', 'time'], angles: [false, false, true], limit: TELEPORT }
const AIR_BOOST: Channel = { keys: ['x', 'lift', 'time'] }
const WATER_CAMERA: Channel = { keys: ['y', 'amount'] }
const HELD_TOOL: Channel = { keys: ['angle'], angles: [true] }
const TOOL_PRESENTATION: Channel = { keys: ['forearm', 'upper', 'climbAim'], angles: [true, true, true] }
/** Clocks the drawing animates by: effects, fields, pickups, the exit door. The level clock stays the step's,
 * as its displays read whole digits. */
const RUN_CLOCKS: Channel = { keys: ['activeTime', 'pickupTime', 'goalElapsed'] }

/** Pose fields that are angles; every other number blends linearly. */
const POSE_ANGLES = new Set(['footAngle', 'toeAngle', 'handAngle', 'headTilt'])
/** A joint moving further than this relative to the body, plus this much per step of the span, is a pose snap. */
const POSE_SNAP = 12, POSE_SNAP_PER_STEP = 3

interface PoseRecord { pose: AthletePose; facing: number; inverted: boolean; wall: Player['wall']; size: number }
type Target = Record<Key, unknown>

class Capture {
  step = 0
  key: object | null = null
  readonly objects: Target[] = []
  readonly channels: Channel[] = []
  readonly offsets: number[] = []
  readonly counts: number[] = []
  readonly values: number[] = []
  readonly index = new Map<object, number>()
  readonly poses = new Map<Player, PoseRecord>()
  readonly lines = new Map<WaterLevels['pools'][number], number>()
  readonly lifts = new Map<object, number>()
  /** Each rope's terrain bends, keyed by its nodes: the corners its drawn path turns at between nodes, NaN where none. */
  readonly bends = new Map<object, number[]>()
  water: { surface: NonNullable<Run['waterSurface']>; accumulator: number } | null = null

  clear() {
    this.objects.length = 0; this.channels.length = 0; this.offsets.length = 0; this.counts.length = 0; this.values.length = 0
    this.index.clear(); this.poses.clear(); this.bends.clear(); this.lines.clear(); this.lifts.clear()
    this.water = null; this.key = null
  }

  add(object: unknown, channel: Channel) {
    if (!object || typeof object !== 'object' || this.index.has(object)) return
    const target = object as Target
    this.index.set(target, this.objects.length)
    this.objects.push(target); this.channels.push(channel); this.offsets.push(this.values.length)
    if (channel.points) for (const node of target as unknown as Target[]) for (const key of channel.keys) this.values.push(number(node[key]))
    else for (const key of channel.keys) this.values.push(number(target[key]))
    this.counts.push(this.values.length - this.offsets[this.offsets.length - 1])
  }
}
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : NaN
const mixAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t

/** The actors whose solved pose is drawn: the player, its entrance stand-in, Rbot and Rbot's entrance stand-in. */
function actors(world: LightingWorld): Player[] {
  const list = [world.player]
  if (world.entrance?.player) list.push(world.entrance.player)
  for (const robot of world.robots) {
    if (robot.actor) list.push(robot.actor)
    if (robot.entrance?.player) list.push(robot.entrance.player)
  }
  return list
}

/** Every blended field of the world, in a fixed order. */
function visit(world: LightingWorld, capture: Capture) {
  const run = 'gadgets' in world ? world as Run : null
  if (run) capture.add(run, RUN_CLOCKS)
  if (world.entrance) capture.add(world.entrance, ELAPSED)
  if (world.exit) capture.add(world.exit, ELAPSED)
  for (const actor of actors(world)) {
    capture.add(actor, PLAYER)
    capture.add(actor.sliding, SLIDING)
    capture.add(actor.airBoost, AIR_BOOST)
    capture.add(actor.waterCamera, WATER_CAMERA)
    capture.add(actor.heldTool, HELD_TOOL)
    capture.add(actor.heldTool?.presentation, TOOL_PRESENTATION)
    // Robot actors share the player's ropes; the capture adds each array once.
    for (const rope of actor.ropes ?? []) {
      if (capture.index.has(rope.nodes)) continue
      capture.add(rope.nodes, NODES)
      capture.bends.set(rope.nodes, rope.bends.flatMap(bend => bend ? [bend[0], bend[1]] : [NaN, NaN]))
    }
  }
  for (const prop of world.props) capture.add(prop, PROP)
  for (const mechanism of world.mechanisms) capture.add(mechanism, XY)
  for (const trigger of world.triggers) capture.add(trigger, DEPRESSION)
  for (const robot of world.robots) {
    capture.add(robot, ROBOT)
    capture.add(robot.awakening, ELAPSED)
    capture.add(robot.entrance, ELAPSED)
  }
  if (!run) return
  // The field and wave spans rebuild at 30 Hz. The pumps have already moved
  // between those ticks, so sample the same continuous level as the gauges.
  let rising = false
  for (const pool of run.water.pools) {
    const rise = pendingRise(pool)
    capture.lines.set(pool, pool.region.y - rise)
    rising ||= rise > 0
  }
  if (rising) {
    const lift = (actor: Player, robot?: Run['robots'][number]) => {
      const dy = pendingSwimmerLift(actor, run.water, run.gravityField, run.platforms)
      if (!dy) return
      capture.lifts.set(actor, dy)
      if (actor.waterCamera) capture.lifts.set(actor.waterCamera, dy)
      if (robot) capture.lifts.set(robot, dy)
    }
    lift(run.player)
    for (const robot of run.robots) if (robot.actor) lift(robot.actor, robot)
  }
  for (const pickup of run.pickups) capture.add(pickup, PICKUP)
  for (const pulse of run.gadgets.pulses) { capture.add(pulse, AGE); capture.add(pulse.from, VEC); capture.add(pulse.to, VEC) }
  for (const bolt of run.gadgets.bolts) capture.add(bolt.position, VEC)
  if (run.waterSurface) capture.water = { surface: run.waterSurface, accumulator: run.waterSurface.accumulator }
}

/** Blend two solved poses joint by joint; anything that is not a number takes the current pose's value. */
export function blendPose(from: AthletePose, to: AthletePose, t: number): AthletePose {
  return blendValue(from, to, t, '') as AthletePose
}
function blendValue(a: unknown, b: unknown, t: number, key: string): unknown {
  if (typeof b === 'number') return typeof a === 'number' ? POSE_ANGLES.has(key) ? mixAngle(a, b, t) : a + (b - a) * t : b
  if (Array.isArray(b)) return Array.isArray(a) && a.length === b.length ? b.map((value, i) => blendValue(a[i], value, t, '')) : b
  if (b && typeof b === 'object') {
    if (!a || typeof a !== 'object') return b
    const out: Record<string, unknown> = {}
    for (const k of Object.keys(b)) out[k] = blendValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], t, k)
    return out
  }
  return b
}

const JOINTS = ['hip', 'waist', 'shoulder', 'head'] as const, LIMBS = ['frontArm', 'backArm', 'frontLeg', 'backLeg'] as const
/** The farthest any joint moves relative to the body between two poses. */
export function poseJump(a: AthletePose, b: AthletePose): number {
  let jump = 0
  const measure = (p: readonly number[] | undefined, q: readonly number[] | undefined) => {
    if (p && q) jump = Math.max(jump, Math.hypot(p[0] - q[0], p[1] - q[1]))
  }
  for (const joint of JOINTS) measure(a[joint], b[joint])
  for (const limb of LIMBS) { measure(a[limb].joint, b[limb].joint); measure(a[limb].end, b[limb].end); measure(a[limb].hand, b[limb].hand) }
  return jump
}

function poseRecord(actor: Player): PoseRecord {
  return { pose: presentedAthletePose(actor), facing: actor.facing, inverted: !!actor.inverted, wall: actor.wall, size: bodySize(actor) }
}
const sameFrame = (a: PoseRecord, b: PoseRecord) => a.facing === b.facing && a.inverted === b.inverted && a.wall === b.wall && a.size === b.size

export class RenderBlend {
  private previous = new Capture()
  private current = new Capture()
  private readonly saved: { object: Target; key: Key; value: unknown }[] = []
  private readonly posed: Player[] = []
  private waterSaved: { surface: { accumulator: number }; value: number } | null = null

  /**
   * Note the state after `step` physics steps. A new step count moves the last capture back to be blended from;
   * a different world (`key`: a new run, a playground player) starts afresh.
   */
  capture(key: object, world: LightingWorld, step: number) {
    if (this.current.key === key && this.current.step === step) return
    const fresh = this.current.key !== key
    const next = this.previous
    this.previous = this.current; this.current = next
    if (fresh) this.previous.clear()
    next.clear(); next.key = key; next.step = step
    visit(world, next)
    for (const actor of actors(world)) next.poses.set(actor, poseRecord(actor))
  }

  /** Live values are borrowed only inside this synchronous drawing scope. */
  draw(key: object, world: LightingWorld, step: number, shown: number, render: () => void) {
    try {
      this.capture(key, world, step)
      this.apply(key, shown)
      render()
    } catch (error) {
      // A failed capture may be incomplete even if the step number is unchanged on retry.
      this.reset()
      throw error
    } finally {
      this.restore()
    }
  }

  /** Show the current capture alone, as when play pauses: blending from the one before would step back in time. */
  collapse() { this.previous.clear() }

  /** Forget everything, as when the game's world goes away. */
  reset() { this.previous.clear(); this.current.clear() }

  /**
   * Write the state at `shown` steps (a fraction of the way between the two captures) into the world, until
   * `restore`. Fields that cannot blend stay current. Every actor's pose is set from the captures, so the renderers'
   * repeated pose queries in one frame cost nothing.
   */
  apply(key: object, shown: number) {
    this.restore()
    const previous = this.previous, current = this.current
    if (current.key !== key) return
    const span = current.step - previous.step
    const blending = previous.key === key && span > 0
    const t = blending ? Math.max(0, Math.min(1, (shown - previous.step) / span)) : 1
    const unchanged = new Set<object>()
    for (let i = 0; i < current.objects.length; i++) {
      const object = current.objects[i], channel = current.channels[i], offset = current.offsets[i]
      if (!matchesLive(object, channel, current.values, offset, current.counts[i])) continue
      unchanged.add(object)
      if (!blending || t >= 1) continue
      const p = previous.index.get(object)
      if (p === undefined || previous.channels[p] !== channel) continue
      const from = previous.offsets[p]
      // A rope whose node count changed between the captures snaps. So does one whose bends changed: the drawn path
      // runs through the current bends, and blended nodes on either side of a corner that came or went cut through it.
      if (previous.counts[p] !== current.counts[i]) continue
      if (channel.points && !sameNumbers(previous.bends.get(object), current.bends.get(object))) continue
      if (channel.points) this.blendPoints(object as unknown as Target[], channel, previous.values, from, current.values, offset, t, span)
      else this.blendFields(object, channel, previous.values, from, current.values, offset, t, span)
    }
    if (current.lines.size) {
      if (current.lifts.size || previous.lifts.size) {
        for (const object of new Set([...previous.lifts.keys(), ...current.lifts.keys()])) {
          if (!unchanged.has(object)) continue
          const before = previous.lifts.get(object) ?? 0, lift = current.lifts.get(object) ?? 0
          this.shift(object, 'y', -(before + (lift - before) * t))
        }
      }
      const waves = current.water?.surface
      const shifted = new Set<object>()
      for (const [pool, y] of current.lines) {
        if (pool.region.y - pendingRise(pool) !== y) continue
        const before = previous.lines.get(pool) ?? y
        const dy = before + (y - before) * t - pool.region.y
        if (!dy) continue
        this.shift(pool.region, 'y', dy)
        this.shift(pool.region, 'h', -dy)
        // One exposed span can cross the boundary of two adjacent reservoirs.
        if (waves?.enabled) for (const { surface } of waves.regions.get(pool.region) ?? []) {
          if (!shifted.has(surface)) this.shift(surface, 'y', dy)
          shifted.add(surface)
        }
      }
    }
    if (current.water && blending && t < 1) {
      const surface = current.water.surface
      if (surface.accumulator === current.water.accumulator) {
        // The water's own 30 Hz blend reads this accumulator: set it back by the time the frame is behind.
        this.waterSaved = { surface, value: surface.accumulator }
        surface.accumulator = Math.max(0, Math.min(WATER_STEP, surface.accumulator - (current.step - shown) * STEP))
      }
    }
    for (const [actor, record] of current.poses) {
      // A body moved outside a step (a restart, respawn or editor change) solves its own pose afresh.
      if (!unchanged.has(actor) || actor.facing !== record.facing || !!actor.inverted !== record.inverted || actor.wall !== record.wall) continue
      const before = blending && t < 1 ? previous.poses.get(actor) : undefined
      const pose = before && sameFrame(before, record) && poseJump(before.pose, record.pose) <= POSE_SNAP + POSE_SNAP_PER_STEP * span
        ? blendPose(before.pose, record.pose, t) : record.pose
      setPresentedAthletePose(actor, pose); this.posed.push(actor)
    }
  }

  private shift(object: object, key: string, delta: number) {
    if (!delta) return
    const target = object as Target, value = target[key] as number
    this.saved.push({ object: target, key, value })
    target[key] = value + delta
  }

  /** Scenery needs a whole-pixel camera. Give moving bodies its remainder
   * before their own grid alignment, so they round (body - camera) once.
   * Otherwise a centred push can step backwards when only the camera rounds. */
  alignCamera(world: LightingWorld, dx: number, dy: number) {
    const place = (body: object) => { this.shift(body, 'x', dx); this.shift(body, 'y', dy) }
    for (const actor of this.posed) setDrawOrigin(actor, { x: actor.x + dx, y: actor.y + dy })
    // A sliding stack shares the horizontal motion of the android pushing it.
    // Other props and shovebot wheels sit in the terrain's coordinate system.
    if (dx && pushingSlidingCrate(world.player)) {
      for (const prop of world.props) if (prop.kind === 'box' && !prop.gadget && crateSliding(prop)) this.shift(prop, 'x', dx)
    }
    for (const robot of world.robots) if (robot.actor) place(robot)
  }

  /** Put back the exact current values and poses. */
  restore() {
    for (let i = this.saved.length - 1; i >= 0; i--) { const { object, key, value } = this.saved[i]; object[key] = value }
    this.saved.length = 0
    for (const actor of this.posed) { setPresentedAthletePose(actor, null); setDrawOrigin(actor, null) }
    this.posed.length = 0
    if (this.waterSaved) { this.waterSaved.surface.accumulator = this.waterSaved.value; this.waterSaved = null }
  }

  private blendFields(object: Target, channel: Channel, before: number[], from: number, after: number[], to: number, t: number, span: number) {
    if (channel.limit !== undefined && teleported(before[from] - after[to], before[from + 1] - after[to + 1], channel.limit * span)) return
    channel.keys.forEach((key, k) => {
      const a = before[from + k], b = after[to + k]
      if (Number.isNaN(a) || Number.isNaN(b) || a === b) return
      this.saved.push({ object, key, value: object[key] })
      object[key] = channel.angles?.[k] ? mixAngle(a, b, t) : a + (b - a) * t
    })
  }

  private blendPoints(nodes: Target[], channel: Channel, before: number[], from: number, after: number[], to: number, t: number, span: number) {
    const width = channel.keys.length, count = nodes.length * width
    for (let i = 0; i < count; i += width) if (teleported(before[from + i] - after[to + i], before[from + i + 1] - after[to + i + 1], channel.limit! * span)) return
    nodes.forEach((node, n) => channel.keys.forEach((key, k) => {
      const a = before[from + n * width + k], b = after[to + n * width + k]
      if (Number.isNaN(a) || Number.isNaN(b) || a === b) return
      this.saved.push({ object: node, key, value: node[key] })
      node[key] = a + (b - a) * t
    }))
  }
}

const sameNumbers = (a: number[] | undefined, b: number[] | undefined) =>
  a === b || !!a && !!b && a.length === b.length && a.every((value, i) => Object.is(value, b[i]))

const teleported = (dx: number, dy: number, limit: number) => !(Math.abs(dx) <= limit && Math.abs(dy) <= limit)

/** Whether nothing changed the object since its capture: a restart or respawn between steps must snap. */
function matchesLive(object: Target, channel: Channel, values: number[], offset: number, count: number) {
  if (channel.points) {
    const nodes = object as unknown as Target[]
    if (nodes.length * channel.keys.length !== count) return false
    for (let n = 0; n < nodes.length; n++) for (let k = 0; k < channel.keys.length; k++)
      if (!Object.is(number(nodes[n][channel.keys[k]]), values[offset + n * channel.keys.length + k])) return false
    return true
  }
  for (let k = 0; k < channel.keys.length; k++) if (!Object.is(number(object[channel.keys[k]]), values[offset + k])) return false
  return true
}

/** Interpolation is on unless `?interpolate=0` or localStorage `jumping:interpolate` = `0` asks to draw steps as run. */
export function renderBlendEnabled() {
  if (typeof window === 'undefined') return false
  try { return (new URLSearchParams(window.location.search).get('interpolate') ?? window.localStorage.getItem('jumping:interpolate')) !== '0' }
  catch { return true }
}
