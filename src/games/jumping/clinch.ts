import type { RobotState, Run } from './challenge.ts'
import type { JumpInput, Player } from './model.ts'
import { NEUTRAL_INPUT, TUNING } from './model.ts'
import { botActive } from './botCombat.ts'
import { AWAKENING_SECONDS } from './goal.ts'
import { repulsePlayer, REPULSOR_BOT_IMPULSE, tripActor } from './actorImpulse.ts'
import { bodySize } from './sizeFrame.ts'
import type { PushPalm } from './propGeometry.ts'
import { clinchHolds, clinchTrunk, restingFeet, stepFeet, tossedPoint } from './clinchStance.ts'
import type { Toss } from './clinchStance.ts'

// The clinch (docs/jumping-melee.md): hands that land on a standing body take hold of it. The two lock up and move
// as one, each driving with its legs, until one throws the other off, a wall or an edge ends it, or one gets away.

/** The pair walks at the difference of what each side drives, toward this pace for an unopposed player. */
export const STRUGGLE_SPEED = 70
/** Rbot's drive beside the player's: head on, it walks them back. */
export const BOT_DRIVE = 1.4
/** A body gathering a throw has its feet set: it resists this much, whatever its legs were doing. */
export const BRACED_DRIVE = .6
/** How fast the pair's pace answers a change in effort: slow enough to carry weight. */
export const STRUGGLE_ACCEL = 260
/** Rbot's mass beside the player's, for what each body's speed brings into the lock. */
export const BOT_MASS = 2
/** The step the one taking hold drives in with, and what a full charge adds to it. */
export const LOCK_DRIVE = 40
export const CHARGE_DRIVE = 170
/** A body walked backward into something solid at this pace or more is slammed into it. */
export const SLAM_SPEED = 85
/** A slam is a body driven into something, not one taken hold of where it already stood against it: the backing
 * body has to have been walked back this far in the hold first. A run in at an Rbot with its back to a wall is a
 * grapple there, pinned; the run is spent on the wall. */
export const SLAM_RUN = 10
export const SLAM_STAGGER = { player: .5, robot: 1.1 }
/** Rbot holds this long before it gathers its throw, and that gather is the tell. */
export const BOT_CLINCH_HOLD = .7
export const BOT_THROW_WINDUP = .4
/** The shoulder throw: pulling away with a press, the player turns in under Rbot in the first of these, back to it,
 * and brings it over their back in the second: it turns forward over the top and comes down on its own back in front
 * of them. */
export const THROW_ENTRY = .14
export const THROW_OVER = .3
/** How far Rbot has turned, in radians forward from upright, as it leaves the player's hands: past upside down. Its
 * back and then its legs come down at these rates, the body dropping the last of the way in `TOSS_FALL` seconds. */
const THROW_RELEASE = 3.5
const TOSS_SPIN = [15, 11]
const TOSS_FALL = .09
const LYING = Math.PI * 1.5
/** Where Rbot's middle is let go, ahead of the player's, in the gap two standing hulls keep: its head comes down at
 * their feet. */
const THROW_REACH = 1.8
/** What it slides off at along the floor from a standstill, and what each unit/s it was walking the player back at
 * adds: the throw is made of its own drive. */
export const THROW_SPEED = 150
export const THROW_LEVERAGE = 1.4
export const THROW_LIMIT = 420
/** How long it is down, from the least throw to the greatest; it spends the last of that getting up. */
export const THROW_STAGGER = [1.3, 1.8]
export const THROW_GETUP = .55
/** How long the thrower's pose takes to come back up once it has let go. */
export const THROW_RECOVERY = .3
/** How long hands take to come onto the body they take hold of. */
export const GRIP_SECONDS = .09
/** How long the stance takes to let go of a body's pose. */
export const CLINCH_RELEASE = .18
/** The hands lose their hold past this distance between middles. */
const CLINCH_REACH = 48

export interface Clinch {
  robot: RobotState
  /** The way from the player to Rbot. */
  side: number
  time: number
  /** The shoulder throw under way: the side Rbot stood on when it began, the pace it was walking the player back at
   * then, and which of the two something solid has stopped on the way. */
  turn?: { time: number; from: number; pace: number; blocked?: 'player' | 'robot' }
  /** The pair's pace along the floor, in world units a second. */
  speed: number
  /** What each body was told to do on the last step, and where it stood, to see what stopped it. */
  last?: { player: number; robot: number; px: number; bx: number }
  /** The way to something solid the pair is backed against (-1 or 1), while it still drives that way. */
  wall?: number
  /** How far the pair has been walked the way it is going now, since it last turned or stood. */
  driven?: number
}

const clamp = (n: number, low = -1, high = 1) => Math.max(low, Math.min(high, n))
const smooth = (t: number) => { const n = clamp(t, 0, 1); return n * n * (3 - 2 * n) }
const approach = (from: number, to: number, delta: number) => from + Math.max(-delta, Math.min(delta, to - from))
/** Middles this far apart put the two hulls face to face. */
const clinchGap = (a: Player, b: Player) => TUNING.width / 2 * (bodySize(a) + bodySize(b)) + .6
export const clinched = (actor: Player) => !!actor.clinch && actor.clinch.released === undefined

/** On its feet on level ground with nothing else in hand: a body that can hold or be held. */
function standing(actor: Player) {
  return actor.grounded && !actor.inverted && !actor.wall && !actor.climbing && !actor.hang && !actor.mantle && !actor.waterMotion
    && !actor.releaseTurn && !(actor.stagger && actor.stagger > 0) && Math.abs(actor.groundAngle) < .2
}
function fits(run: Run, robot: RobotState, side?: number, turning = false) {
  const p = run.player, b = robot.actor
  if (!b || !botActive(run, robot) || robot.collapse || robot.awakening && robot.awakening.elapsed < AWAKENING_SECONDS) return false
  if (!standing(p) || !standing(b) || Math.abs(p.y - b.y) > 14) return false
  // Thrown, Rbot goes over the player and past them.
  if (turning) return Math.abs(b.x - p.x) < CLINCH_REACH + 16
  const gap = (b.x - p.x) * (side ?? Math.sign(b.x - p.x))
  return gap > 8 && gap < CLINCH_REACH
}

/** The Rbot a stroke by `actor` landing on `target` would lock up with, when the two can: one of them is the player,
 * armed or not, and both stand awake on level ground. */
export function canClinch(run: Run, actor: Player, target: Player): RobotState | null {
  if (run.clinch || actor === target || actor !== run.player && target !== run.player) return null
  const other = actor === run.player ? target : actor, robot = run.robots.find(r => r.actor === other)
  return robot && !run.player.crouching && fits(run, robot) ? robot : null
}

/** `initiator`'s hands have landed: the two lock up. What each was moving at comes in by its mass, with the step the
 * initiator drives in on; a body that met the hands braced gives that step nothing. */
export function beginClinch(run: Run, robot: RobotState, initiator: Player, power: number, braced: boolean, stroke?: NonNullable<Player['shove']>) {
  const p = run.player, b = robot.actor!, side = Math.sign(b.x - p.x) || p.facing
  const carried = (p.vx + b.vx * BOT_MASS) / (1 + BOT_MASS)
  const lunge = braced ? 0 : initiator === p ? side * (LOCK_DRIVE + CHARGE_DRIVE * power) : -side * LOCK_DRIVE
  run.clinch = { robot, side, time: 0, speed: carried + lunge }
  p.facing = side; b.facing = -side; robot.facing = -side
  for (const body of [p, b]) { body.pushing = null; body.pushRig = null; body.ledgeReach = null; body.clinch = undefined }
  initiator.locks = (initiator.locks ?? 0) + 1
  hold(run, run.clinch, 0, 0)
  // A stroke that took the hold has its hands there already, and its body follows through into the stance. Anyone
  // else's hands (and both bodies', walking in) come onto the other over a moment, not at once.
  for (const body of [p, b]) if (body.clinch) {
    if (body === initiator && stroke) body.clinch.stroke = { ...stroke, struck: true, holding: false, contact: stroke.contact?.map(palm => ({ ...palm })) as typeof stroke.contact }
    else body.clinch.grip = GRIP_SECONDS
  }
}

/** The Rbot whose arms and the player's are drawn a layer at a time, each body with an arm in front of the other and
 * an arm behind it: in the hold, and while the hands that held come away. Not in the throw, where Rbot goes over. */
export function heldRobot(run: Run): RobotState | undefined {
  const own = run.player.clinch
  if (!own || run.clinch?.turn) return undefined
  if (run.clinch) return run.clinch.robot.actor?.clinch ? run.clinch.robot : undefined
  const holding = (clinch: NonNullable<Player['clinch']>) => (clinch.released ?? 0) < CLINCH_RELEASE * .7
  return holding(own) ? run.robots.find(robot => robot.actor?.clinch && holding(robot.actor.clinch)) : undefined
}
export function endClinch(run: Run) {
  const clinch = run.clinch
  if (!clinch) return
  run.clinch = undefined
  for (const body of [run.player, clinch.robot.actor]) if (body?.clinch && body.clinch.released === undefined) { body.clinch.released = 0; body.clinch.free = !!body.shove }
}

/** Whether a press in the hold begins the shoulder throw: the stick pulled away from an Rbot whose hands are on the
 * player. Once it has pulled them back to gather its own throw there is nothing to take it over by. */
export function beginTurn(run: Run, input: JumpInput) {
  const clinch = run.clinch, p = run.player, b = clinch?.robot.actor
  if (!clinch || !b || clinch.turn || p.shove || b.shove || input.move * clinch.side > -.3) return false
  clinch.turn = { time: 0, from: clinch.side, pace: Math.max(0, -clinch.speed * clinch.side) }; clinch.wall = undefined
  // The stances let go into the throw.
  for (const body of [p, b]) if (body.clinch && body.clinch.released === undefined) body.clinch.released = 0
  b.tossed = { ...tossAt(0), time: 0 }
  p.throwing = { direction: -clinch.side, time: 0, palms: throwHolds(b) }
  p.turns = (p.turns ?? 0) + 1
  return true
}

/** The stance each body draws, and where its hands hold the other. */
function hold(run: Run, clinch: Clinch, playerDrive: number, robotDrive: number, dt = 0) {
  const p = run.player, b = clinch.robot.actor!, sizes = [bodySize(p), bodySize(b)]
  const relation = (own: number, other: number) => own > other * 1.1 ? 'larger' as const : own < other / 1.1 ? 'smaller' as const : 'equal' as const
  const backed = clinch.speed * clinch.side / 90
  const stance = (drive: number, size: number, other: number, retreat: number) => {
    const held = relation(size, other)
    return { drive, lean: ((held === 'larger' ? .56 : held === 'smaller' ? .5 : .54) + .1 * drive - .12 * clamp(retreat, 0, 1)) }
  }
  const stances = [stance(playerDrive, sizes[0], sizes[1], -backed), stance(robotDrive, sizes[1], sizes[0], backed)]
  const bodies = [p, b], facings = [clinch.side, -clinch.side]
  for (const i of [0, 1]) {
    const body = bodies[i], other = bodies[1 - i], size = sizes[1 - i], facing = facings[1 - i]
    const holds = clinchHolds(clinchTrunk(stances[1 - i].lean, stances[1 - i].drive), relation(sizes[i], sizes[1 - i]))
    const palms = holds.map(({ point, normal }): PushPalm => ({
      x: other.x + point[0] * facing * size, y: other.y + point[1] * size, nx: normal[0] * facing, ny: normal[1] })) as [PushPalm, PushPalm]
    const before = body.clinch?.released === undefined ? body.clinch : undefined
    const feet = !before ? restingFeet() : dt > 0 ? stepFeet(before.feet, (body.x - before.x) * facings[i] / sizes[i], dt) : before.feet
    body.clinch = { side: facings[i], time: clinch.time, lean: stances[i].lean, drive: stances[i].drive, feet, x: body.x, y: body.y, palms,
      ...(before?.grip ? { grip: before.grip } : {}), ...(before?.stroke ? { stroke: before.stroke } : {}) }
  }
}

/** A body walked backward into something solid, hard: it is let go and left reeling, and Rbot goes down. */
function slam(run: Run, clinch: Clinch, victim: Player, driver: Player, direction = Math.sign(clinch.speed)) {
  endClinch(run)
  victim.stagger = victim === run.player ? SLAM_STAGGER.player : SLAM_STAGGER.robot
  victim.shove = undefined; victim.vx = -direction * 40; driver.vx = 0
  if (victim !== run.player) tripActor(victim, direction)
  driver.slams = (driver.slams ?? 0) + 1
}

/**
 * One step of the struggle, before either body moves: the pace the pair walks at follows what each side drives, and
 * both bodies are given that pace, so what stops one (a wall, an edge) stops or ends the pair. Returns the player's
 * controls for the step: in a clinch the stick drives the pair rather than the walk.
 */
export function stepClinch(run: Run, input: JumpInput, dt: number): JumpInput {
  for (const body of [run.player, ...run.robots.map(r => r.actor)]) {
    if (body?.clinch?.released === undefined) continue
    body.clinch.released += dt
    if (body.clinch.released >= CLINCH_RELEASE) body.clinch = undefined
  }
  advanceThrown(run, dt)
  // Walking into a standing Rbot, the hands that reach it take hold of it rather than push on it like a wall, and
  // what the walker was moving at comes into the hold: a run in is a tackle.
  const reached = run.player.contacts?.push
  if (!run.clinch && reached?.collider.robot?.actor && !reached.passive && input.move * reached.direction > .3 && !run.player.shove) {
    const robot = canClinch(run, run.player, reached.collider.robot.actor)
    // A stroke Rbot had only begun goes into the hold with its hands: it does not land a moment later as a throw.
    if (robot) {
      // Walked into its guard, the player has hold of a body with its throw already gathered: it lets go at once.
      const guard = robot.actor!.shove?.guard && !robot.actor!.shove.struck
      beginClinch(run, robot, run.player, 0, false)
      if (guard) { robot.actor!.shove!.holding = false; robot.actor!.battered = undefined }
      else if (robot.actor!.shove && !robot.actor!.shove.struck) robot.actor!.shove = undefined
    }
  }
  const clinch = run.clinch
  if (!clinch) return input
  const p = run.player, b = clinch.robot.actor
  if (!b || !fits(run, clinch.robot, clinch.side, !!clinch.turn)) {
    // Rbot already on the player's back goes over all the same: off an edge it has been carried past, say.
    if (b && clinch.turn && clinch.turn.time >= THROW_ENTRY) release(run, clinch); else { dropThrow(run, clinch); endClinch(run) }
    return input
  }
  clinch.time += dt
  if (clinch.turn) return carry(run, clinch, dt)
  // A body that did not go where the last step sent it met something solid.
  if (clinch.last) {
    // Judged only at a real pace: a body barely told to move may not, without anything in its way.
    const short = (moved: number, sent: number) => Math.abs(sent) > 8 * dt && moved * Math.sign(sent) < Math.abs(sent) * .5
    const playerStopped = short(p.x - clinch.last.px, clinch.last.player * dt), robotStopped = short(b.x - clinch.last.bx, clinch.last.robot * dt)
    const backing = clinch.speed * clinch.side < 0 ? p : b, moved = (backing === p ? p.x - clinch.last.px : b.x - clinch.last.bx) * Math.sign(clinch.speed)
    clinch.driven = clinch.speed && moved > 0 ? (clinch.driven ?? 0) + moved : clinch.speed ? clinch.driven ?? 0 : 0
    if (playerStopped || robotStopped) {
      if ((backing === p ? playerStopped : robotStopped) && Math.abs(clinch.speed) >= SLAM_SPEED && clinch.driven >= SLAM_RUN) { slam(run, clinch, backing, backing === p ? b : p); return input }
      if (clinch.speed) clinch.wall = Math.sign(clinch.speed)
      clinch.speed = 0; clinch.driven = 0
    }
  }
  // A body gathering a throw sets its feet; otherwise the player's stick and Rbot's legs drive.
  const playerDrive = p.shove ? clinch.side * BRACED_DRIVE : clamp(input.move), robotDrive = b.shove ? 0 : 1
  const wanted = STRUGGLE_SPEED * (playerDrive - clinch.side * robotDrive * BOT_DRIVE)
  // Backed against something solid, the pair stays pinned there until the struggle turns the other way. Neither
  // body is sent into it: a body told to walk into a wall braces off it with its hands.
  if (clinch.wall && wanted * clinch.wall <= 0) clinch.wall = undefined
  clinch.speed = clinch.wall ? 0 : approach(clinch.speed, wanted, STRUGGLE_ACCEL * dt)
  // The two close to where their hulls meet, the lighter body making up most of the distance.
  const closing = clamp(((b.x - p.x) * clinch.side - clinchGap(p, b)) * 12, -120, 120)
  let player = clinch.speed + clinch.side * closing * BOT_MASS / (1 + BOT_MASS), robot = clinch.speed - clinch.side * closing / (1 + BOT_MASS)
  if (clinch.wall && clinch.wall * clinch.side < 0 && player * clinch.wall > 0) { robot = clinch.speed - clinch.side * closing; player = 0 }
  if (clinch.wall && clinch.wall * clinch.side > 0 && robot * clinch.wall > 0) { player = clinch.speed + clinch.side * closing; robot = 0 }
  clinch.last = { player, robot, px: p.x, bx: b.x }
  p.vx = player; b.vx = robot
  hold(run, clinch, playerDrive * clinch.side, robotDrive, dt)
  return { ...NEUTRAL_INPUT, move: player / TUNING.runSpeed, jump: input.jump, jumpStrength: input.jumpStrength, shove: input.shove }
}

/** How Rbot is turned `time` into the throw: drawn forward onto its toes as the player turns in, then over. Folded
 * over the player's back, its trunk leads and its legs trail. */
function tossAt(time: number): Toss {
  const u = smooth(time / THROW_ENTRY), v = clamp((time - THROW_ENTRY) / THROW_OVER, 0, 1)
  const angle = .3 * u + (THROW_RELEASE - .3) * v ** 1.6, fold = .25 * u + .5 * Math.sin(Math.PI * v)
  return { trunk: angle + fold / 2, legs: angle - fold / 2, rise: 2 * u + 3 * Math.sin(Math.PI * v), rest: 0, tuck: 0 }
}
/** Where the thrower's hands have Rbot, in the world: by the forearm of the arm it had on them, held out in front of
 * its chest (athletePose.ts tossedPose), wherever the throw has carried that. */
function throwHolds(b: Player): [PushPalm, PushPalm] {
  const size = bodySize(b), toss = b.tossed!
  return ([[16, -44.2], [12.5, -44.1]] as const).map(point => {
    const [x, y] = tossedPoint([point[0], point[1]], toss)
    return { x: b.x + x * b.facing * size, y: b.y + y * size, nx: 0, ny: -1 }
  }) as [PushPalm, PushPalm]
}
/** A throw that cannot be finished: both bodies are as they stood. */
function dropThrow(run: Run, clinch: Clinch) {
  const b = clinch.robot.actor
  if (!clinch.turn) return
  clinch.turn = undefined
  if (b) b.tossed = undefined
  run.player.throwing = undefined
}

/** One step of the shoulder throw. The player plants: the pace the pair had dies away, they turn their back to Rbot,
 * and it is drawn in against them and then over, its hull passing through theirs to the far side while its body turns
 * over the top. One that something solid stops on the way leaves the rest of the way to the other. */
function carry(run: Run, clinch: Clinch, dt: number): JumpInput {
  const p = run.player, b = clinch.robot.actor!, turn = clinch.turn!, gap = clinchGap(p, b), d = -turn.from
  if (clinch.last) {
    const short = (moved: number, sent: number) => Math.abs(sent) > 8 * dt && moved * Math.sign(sent) < Math.abs(sent) * .5
    const playerStopped = short(p.x - clinch.last.px, clinch.last.player * dt), robotStopped = short(b.x - clinch.last.bx, clinch.last.robot * dt)
    if (playerStopped || robotStopped) { turn.blocked ??= robotStopped ? 'robot' : 'player'; clinch.speed = 0 }
  }
  turn.time += dt
  // A step under way is finished; the thrower sets their feet.
  for (const body of [p, b]) if (body.clinch && body.clinch.released === undefined) {
    body.clinch.feet = stepFeet(body.clinch.feet, (body.x - body.clinch.x) * body.clinch.side / bodySize(body), dt, true); body.clinch.x = body.x
  }
  const between = (b.x - p.x) * d
  if (turn.time >= THROW_ENTRY + THROW_OVER) {
    // Rbot that could not be got past the player (a wall each side) is set back down.
    if (between > gap * .5) release(run, clinch); else { dropThrow(run, clinch); clinch.speed = 0 }
    return NEUTRAL_INPUT
  }
  if (turn.time >= THROW_ENTRY / 2) p.facing = d
  b.tossed = { ...tossAt(turn.time), time: turn.time }
  p.throwing = { direction: d, time: turn.time, palms: throwHolds(b) }
  const u = smooth(turn.time / THROW_ENTRY), v = smooth((turn.time - THROW_ENTRY) / THROW_OVER)
  const target = gap * (-1 + .5 * u + (.5 + THROW_REACH) * v)
  const closing = clamp((target - between) / dt, -420, 420) * d
  // The thrower is the pivot: Rbot makes the way, unless something solid stops it.
  const share = turn.blocked === 'robot' ? 1 : 0
  clinch.speed = approach(clinch.speed, 0, 700 * dt)
  const player = clinch.speed - closing * share, robot = clinch.speed + closing * (1 - share)
  clinch.last = { player, robot, px: p.x, bx: b.x }
  p.vx = player; b.vx = robot
  return { ...NEUTRAL_INPUT, move: player / TUNING.runSpeed }
}

/** Rbot leaves the player's hands upside down in front of them: it comes down on its back and slides on, the harder
 * for what it was driving with, and is a long time getting up. */
function release(run: Run, clinch: Clinch) {
  const p = run.player, b = clinch.robot.actor!, turn = clinch.turn!, d = -turn.from
  const speed = Math.min(THROW_LIMIT, THROW_SPEED + THROW_LEVERAGE * turn.pace), power = (speed - THROW_SPEED) / (THROW_LIMIT - THROW_SPEED)
  clinch.turn = undefined
  endClinch(run)
  b.vx = 0
  repulsePlayer(b, [d * speed / REPULSOR_BOT_IMPULSE, 0])
  b.stagger = THROW_STAGGER[0] + (THROW_STAGGER[1] - THROW_STAGGER[0]) * power; b.shoveDrift = true
  if (b.tossed) b.tossed.released = 0
  p.vx = 0; p.facing = d; p.throws = (p.throws ?? 0) + 1
  if (p.throwing) p.throwing.released = 0
}

/** After the hands let go: the thrower comes back up; the thrown body finishes turning onto its back, lies there
 * while it is down, and sits up and gets its feet under it as that ends. */
function advanceThrown(run: Run, dt: number) {
  const p = run.player
  if (p.throwing?.released !== undefined) {
    p.throwing.released += dt; p.throwing.time += dt
    if (p.throwing.released >= THROW_RECOVERY) p.throwing = undefined
  }
  for (const robot of run.robots) {
    const b = robot.actor, toss = b?.tossed
    if (!b || !toss || toss.released === undefined) continue
    toss.released += dt; toss.time += dt
    if (toss.up === undefined) {
      toss.trunk = Math.min(LYING, toss.trunk + TOSS_SPIN[0] * dt); toss.legs = Math.min(LYING, toss.legs + TOSS_SPIN[1] * dt)
      toss.rest = Math.min(1, (toss.released / TOSS_FALL) ** 2)
      if (!toss.landed && b.grounded && toss.rest >= 1 && toss.trunk >= LYING) { toss.landed = true; p.slams = (p.slams ?? 0) + 1 }
      if (toss.landed && toss.legs >= LYING && (b.stagger ?? 0) <= THROW_GETUP) toss.up = 0
      continue
    }
    toss.up = Math.min(1, toss.up + dt / THROW_GETUP)
    toss.trunk = LYING + Math.PI / 2 * smooth(toss.up / .7); toss.legs = LYING + Math.PI / 2 * smooth((toss.up - .35) / .65)
    toss.tuck = smooth(toss.up / .45) * (1 - smooth((toss.up - .6) / .4))
    if (toss.up >= 1) b.tossed = undefined
  }
}

/** After the player's own step: thrown from a planted stance, they keep their back to Rbot whichever way they were
 * made to give ground. */
export function settleThrow(run: Run) {
  const throwing = run.player.throwing
  if (throwing && throwing.released === undefined && throwing.time >= THROW_ENTRY / 2) run.player.facing = throwing.direction
}

/** The pace Rbot's body is to keep this step. */
export const clinchRobotPace = (run: Run, robot: RobotState) => run.clinch?.robot === robot ? run.clinch.last?.robot ?? 0 : 0
