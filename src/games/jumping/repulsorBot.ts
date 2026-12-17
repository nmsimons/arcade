import type { RobotState, Run } from './challenge.ts'
import type { ContactWorld } from './playerContacts.ts'
import { followPropGrip, playerContactBody } from './playerContacts.ts'
import { createPlayer, gaitPose, NEUTRAL_INPUT, passesThrough, stepPlayer, TUNING } from './model.ts'
import type { JumpInput } from './model.ts'
import type { Player, Platform } from './model.ts'
import { bodyIntersects, bodyPolygon, lineBlocked } from './geometry.ts'
import type { Vec } from './geometry.ts'
import { pulseHit } from './gadgets.ts'
import { repulseProp } from './propPhysics.ts'
import { ballShape, boxShape, propHeight } from './propGeometry.ts'
import { forceFieldPlatforms } from './forceField.ts'
import { faceRobotToward, robotPlatforms, robotSensesPlayer, robotSightObstacles, robotTouchesPlayer } from './robotPhysics.ts'
import { botActive, hitRobot, visibleShovebotRival } from './botCombat.ts'
import { botEscapingWater, botInWater, botMovement } from './botNavigation.ts'
import { botFloating, weightlessPoint } from './botFloatNavigation.ts'
import { rightArmSupporting } from './armSupport.ts'
import { createRope } from './climbables.ts'
import { REPULSOR_BOT_SIZE, repulsorBotChestY, repulsorBotPoint, repulsorBotPose, repulsorBotTurn } from './repulsorBotRig.ts'
import { disablePlatformLedges } from './terrainLedges.ts'
import { rememberStartState } from './botPrediction.ts'
import { botSeesProp, chooseBotTactic, SHOT_REACH, SHOT_REACH_X, SHOT_REACH_Y, VANTAGE_REACH_X, VANTAGE_REACH_Y } from './botTactics.ts'
import type { BotSighting, BotTactic } from './botTactics.ts'
import { hearPlayer } from './botHearing.ts'
import { BOT_AIR_SPEED_SCALE } from './botMovementTuning.ts'
import { repulsePlayer } from './actorImpulse.ts'
import { advanceShove, beginShove, BOT_SHOVE_WINDUP, canShove, GUARD_AFTER, GUARD_MEMORY, GUARD_SECONDS, guarding, pressesOn, SHOVE_RECOVERY, shoveReaches } from './shove.ts'
import { BOT_CLINCH_HOLD, BOT_THROW_WINDUP, canClinch, clinchRobotPace } from './clinch.ts'
import { AWAKENING_SECONDS } from './goal.ts'
import { stepLimpBody } from './repulsorCollapse.ts'
import { athletePose } from './athletePose.ts'
import { physicsView } from './gameplayPose.ts'
import { turnFromDrawnFacing } from './athleteAnimation.ts'
import { bodySize, sizedBodyOutline } from './sizeFrame.ts'
export { repulsePlayer, REPULSOR_BOT_IMPULSE } from './actorImpulse.ts'
export { botLastHeard } from './botHearing.ts'

export const REPULSOR_BOT_WINDUP = .8
/** Without power Rbot goes limp this fast, and gets up this fast when power returns. */
export const REPULSOR_BOT_COLLAPSE = .35, REPULSOR_BOT_GET_UP = .6
/** A slumped Rbot slides under a player's push at this pace: heavier going than a crate's 90. */
export const COLLAPSED_PUSH_SPEED = 60
export const REPULSOR_BOT_RECOVERY = 1.4
export const REPULSOR_BOT_RANGE = 1000
/** Floating, Rbot fires once it has all but stopped (speed below this), and the pulse pushes it back at this speed. */
const FLOAT_FIRING_SPEED = 45, FLOAT_RECOIL = 70
/** After a floating shot, Rbot lets the recoil carry it this long before it steers again. */
const FLOAT_RECOVERY_HOLD = .35
/** After a shot Rbot stands this long, then moves on while its arm recovers. */
const SHOT_STANDING = .45
/** The furthest a shot leads a moving player. */
const SHOT_LEAD = 160

const memories = new WeakMap<RobotState, BotSighting>(), plans = new WeakMap<RobotState, BotTactic>()
const turnedToNoise = new WeakMap<RobotState, number>()
const rivalTargets = new WeakMap<RobotState, RobotState>()
/** When this bot's own pulse last struck the player: the flight that follows is theirs to land, not a direction they chose. */
const hitTimes = new WeakMap<RobotState, number>()
export const botLastSighting = (robot: RobotState) => { const memory = memories.get(robot); return memory && { ...memory } }
/** The hunter's current tactic, for inspection and tests. */
export const botLastTactic = (robot: RobotState) => { const plan = plans.get(robot); return plan && { ...plan } }

export function createRepulsorActor(x: number, y: number) {
  const actor = createPlayer({ x, y }); actor.facing = -1; actor.size = REPULSOR_BOT_SIZE
  actor.armAim = { angle: Math.PI, aiming: false }
  return actor
}

/** The palm the artwork draws, and the line of the arm it fires along. */
export function repulsorBotHand(robot: RobotState) {
  // Firing decisions use the physics rig, so the robot's animation cannot steer them.
  const actor = physicsView(robot.actor!), pose = repulsorBotPose(actor, athletePose(actor)), arm = actor.facing < 0 ? pose.backArm : pose.frontArm
  const flip = actor.inverted ? -1 : 1, angle = Math.atan2((arm.end[1] - arm.joint[1]) * flip, (arm.end[0] - arm.joint[0]) * actor.facing)
  const palm = arm.hand ?? arm.end
  // On a wall the rig stands in that wall's frame, so the palm and the arm's line turn with it.
  return { from: repulsorBotPoint(actor, palm) as Vec, direction: repulsorBotTurn(actor, [Math.cos(angle), Math.sin(angle)]) as Vec }
}

function fire(run: Run, robot: RobotState) {
  const { from, direction } = repulsorBotHand(robot), body = playerContactBody(run.player, true)
  const points = bodyPolygon(body.x, body.y, body.height, run.player.inverted ? -1 : 1, 0, body.outline)
  const x = Math.min(...points.map(p => p[0])), y = Math.min(...points.map(p => p[1]))
  const playerShape: Platform = { x, y, w: Math.max(...points.map(p => p[0])) - x, h: Math.max(...points.map(p => p[1])) - y,
    polygon: points.map(p => [p[0] - x, p[1] - y]) }
  const targets = [
    ...run.terrain.map(shape => ({ shape, prop: null, robot: null, player: false })),
    ...run.mechanisms.map(m => ({ shape: { ...m.definition, x: m.x, y: m.y }, prop: null, robot: null, player: false })),
    ...forceFieldPlatforms(run.forceFields, 'objects').map(shape => ({ shape, prop: null, robot: null, player: false })),
    ...run.props.map(prop => ({ shape: prop.kind === 'ball' ? ballShape(prop) : boxShape(prop), prop, robot: null, player: false })),
    ...run.robots.filter(other => other !== robot).flatMap(other => robotPlatforms(other).map(shape => ({ shape, prop: null, robot: other, player: false }))),
    { shape: playerShape, prop: null, robot: null, player: true },
  ]
  const shapes = targets.map(target => target.shape)
  const blockedArm = lineBlocked([robot.x, repulsorBotChestY(robot)], from, shapes.filter((_, i) => !targets[i].player))
  const hit = pulseHit(from, direction, shapes, blockedArm ? 0 : REPULSOR_BOT_RANGE), target = blockedArm ? undefined : targets[hit.index]
  if (target?.player) { repulsePlayer(run.player, direction); hitTimes.set(robot, run.activeTime); recordAttack(run, robot) }
  if (target?.prop) repulseProp(run, target.prop, direction)
  if (target?.robot) hitRobot(run, target.robot, direction[0], robot.x)
  run.gadgets.pulses.push({ from, to: hit.point, age: 0 })
  robot.shots = (robot.shots ?? 0) + 1
}

function hasFiringLine(run: Run, robot: RobotState, target: Vec, prop?: Run['props'][number], obstruction?: RobotState) {
  const angle = Math.atan2(target[1] - repulsorBotChestY(robot), target[0] - robot.x)
  const actor = { ...robot.actor!, facing: Math.cos(angle) < 0 ? -1 : 1,
    armAim: { angle, aiming: true } }
  const { from, direction } = repulsorBotHand({ ...robot, actor })
  const solids = [...run.terrain, ...run.mechanisms.map(m => ({ ...m.definition, x: m.x, y: m.y })),
    ...forceFieldPlatforms(run.forceFields, 'objects'), ...run.props.filter(p => p !== prop && !p.gadget).map(p => p.kind === 'ball' ? ballShape(p) : boxShape(p)),
    ...run.robots.filter(r => r !== robot && r !== obstruction).flatMap(robotPlatforms)]
  // The pulse leaves the hand along the arm, a little off the line to the target: a shot that only just clears
  // an edge on that line can clip it. Both must be clear.
  const reach = Math.hypot(target[0] - from[0], target[1] - from[1]), path: Vec = [from[0] + direction[0] * reach, from[1] + direction[1] * reach]
  return reach <= REPULSOR_BOT_RANGE
    && !lineBlocked([robot.x, repulsorBotChestY(robot)], from, solids) && !lineBlocked(from, target, solids) && !lineBlocked(from, path, solids)
}

/** In range for a shot: the ordinary reach, or farther from a firing position it chose for a player it cannot reach. */
function inShotReach(robot: RobotState, player: Player, vantage: boolean) {
  const dx = Math.abs(player.x - robot.x), dy = Math.abs(player.y - robot.y)
  return dx <= SHOT_REACH_X && dy < SHOT_REACH_Y || vantage && dx <= VANTAGE_REACH_X && dy < VANTAGE_REACH_Y && Math.hypot(dx, dy) <= SHOT_REACH
}

const stepOffSides = new WeakMap<RobotState, number>()
/** Since when this bot has been stuck on a wall without weight and without a shot. */
const wallTimes = new WeakMap<RobotState, number>(), leaveWall = new WeakMap<RobotState, number>()
/** The loose props this bot has shot out of its way, and when. */
const propShots = new WeakMap<RobotState, Map<Run['props'][number], number>>()
const windupProps = new WeakMap<RobotState, Run['props'][number] | undefined>()
/** Shots at the player that missed, from about the same spot: where, and how many. */
const misses = new WeakMap<RobotState, { x: number; y: number; count: number }>()
/** Terrain low over a prop: too little room above it for Rbot to jump onto it and over. */
function ceilingOver(run: Run, prop: Run['props'][number]) {
  const top = prop.y - propHeight(prop), half = propHeight(prop) / 2 + 10, room = TUNING.height * REPULSOR_BOT_SIZE + 40
  return run.terrain.some(t => t.x < prop.x + half && t.x + t.w > prop.x - half && t.y + t.h > top - room && t.y + t.h <= top + 1)
}
/** The loose prop this bot has been pressing against, and since when. */
const blockedBy = new WeakMap<RobotState, { id: string; since: number } | undefined>()
/** Its last attack that landed on the player (a shot or a shove), and where they were, to see what it did. */
const attacks = new WeakMap<RobotState, { time: number; x: number; y: number }>()
/** Attacks in a row that barely moved the player, and a hold-off after them: until when, and which way it backs. */
const futile = new WeakMap<RobotState, number>()
const holdOffs = new WeakMap<RobotState, { until: number; stepUntil: number; side: number
  /** Pinned: where the player stood. It stands off facing them until they move from there, or until `until`. */
  pinnedAt?: Vec
  /** Pinned: until when it holds off attacking whatever they do, their moment to get out. */
  grace?: number }>()
/** How long a stand-off over a pinned player lasts at most, and the part of it they may use to get out. */
const STANDOFF_SECONDS = 2, STANDOFF_GRACE = 1.5
/** How near the player has to be for a battered Rbot to put its guard up (shove.ts GUARD_AFTER). */
const GUARD_RANGE = 150
/** An attack on the player it can see: where it saw them as it struck. */
function recordAttack(run: Run, robot: RobotState) {
  const seen = memories.get(robot)
  if (seen && run.activeTime - seen.time < .05) attacks.set(robot, { time: run.activeTime, x: seen.x, y: seen.y })
}
/** Half a second after an attack lands, see whether it moved the player; after two that did not, back off. */
function watchAttack(run: Run, robot: RobotState) {
  const attack = attacks.get(robot)
  if (!attack || run.activeTime - attack.time < .5) return false
  attacks.delete(robot)
  // Judged only from what it has seen since: an attack whose result it did not see tells it nothing.
  const seen = memories.get(robot)
  if (!seen || seen.time < attack.time + .3) return false
  const moved = Math.hypot(seen.x - attack.x, seen.y - attack.y)
  const count = moved < 40 ? (futile.get(robot) ?? 0) + 1 : 0
  futile.set(robot, count)
  if (count < 2) return false
  futile.set(robot, 0)
  holdOffs.set(robot, { until: run.activeTime + STANDOFF_SECONDS, stepUntil: run.activeTime, side: Math.sign(robot.x - seen.x) || -robot.facing,
    pinnedAt: [seen.x, seen.y], grace: run.activeTime + STANDOFF_GRACE })
  return true
}
/** Standing off a pinned player, facing them: waiting on purpose, as an ambush in view is. */
export function botStandingOff(run: Run, robot: RobotState) {
  const standoff = holdOffs.get(robot)
  return !!standoff?.pinnedAt && run.activeTime < standoff.until
}
/** When this bot last started a shove at the player. */
const shoveTimes = new WeakMap<RobotState, number>()
const playerFooting = new WeakMap<RobotState, number | undefined>()
/** Since when this bot has seen the player standing: out of its sight, it does not know. */
function groundedSince(run: Run, robot: RobotState, seen: boolean) {
  const since = seen && run.player.grounded ? playerFooting.get(robot) ?? run.activeTime : undefined
  playerFooting.set(robot, since)
  return since
}
const airborneFacings = new WeakMap<Player, number>()

/** The motor has already committed this step's turn. A late contact must
 * carry the old pose into this frame, before the next motor step. */
export function faceAfterMovement(robot: RobotState, x: number) {
  const drawn = robot.actor?.facing
  faceRobotToward(robot, x)
  if (robot.actor && drawn !== undefined) turnFromDrawnFacing(robot.actor, drawn)
}

export function stepRepulsorBot(run: Run, robot: RobotState, dt: number, world: ContactWorld, powered = true) {
  // Other bots may already have moved this step. A stale chassis at a ladder
  // exit lets a growing mantle envelope enter its actual wheel/body position.
  const colliders = [...world.colliders.filter(collider => !collider.robot),
    ...run.robots.flatMap((other, index) => robotPlatforms(other).map((platform, piece) => ({ id: `robot:${index}:${piece}`, platform, robot: other })))]
  world = { ...world, colliders, platforms: colliders.map(collider => collider.platform) }
  const actor = robot.actor ??= createRepulsorActor(robot.x, robot.y)
  rememberStartState(run)
  actor.facing = robot.facing
  if (robot.awakening && (robot.recoilVx || actor.stagger || actor.shoveDrift)) robot.awakening.triggered = true
  if (robot.recoilVx) { repulsePlayer(actor, [robot.recoilVx / 1100, 0]); robot.recoilVx = 0 }
  if (!powered) actor.shove = undefined
  advanceShove(run, actor, [run.player], dt, world)
  if (!powered) { collapse(run, robot, dt, world); return }
  // Power back: recover from the fall before anything else.
  if (robot.collapse) {
    robot.collapse = Math.max(0, robot.collapse - dt / REPULSOR_BOT_GET_UP)
    actor.armAim = { angle: robot.aim ?? 0, aiming: false }; robot.phase = 'recover'; robot.time = 0; robot.shotRecovery = undefined
    if (robot.collapse > 0) {
      const { vx, vy } = actor
      moveRepulsorActor(run, robot, dt, world, { ...NEUTRAL_INPUT, crouch: true })
      stepLimpBody(robot, vx, vy, dt)
      return
    }
    robot.limp = undefined
  }
  if ((actor.stagger ?? 0) > 0) {
    actor.shove = undefined; actor.armAim = { angle: robot.aim ?? 0, aiming: false }
    robot.phase = 'recover'; robot.time = powered ? REPULSOR_BOT_RECOVERY : 0; robot.shotRecovery = undefined
    moveRepulsorActor(run, robot, dt, world, NEUTRAL_INPUT)
    return
  }
  let memory = memories.get(robot)
  const noise = hearPlayer(run, robot)
  if (noise && noise.serial !== turnedToNoise.get(robot)) {
    if ((!memory || noise.time > memory.time) && robot.phase !== 'windup') faceRobotToward(robot, noise.x)
    turnedToNoise.set(robot, noise.serial)
  }
  let seen = robotSensesPlayer(robot, run.player, robotSightObstacles(world, robot))
  // An alerted hunter checks behind itself too, but cover still prevents a new
  // sighting. This avoids losing a visible player merely because a route turns.
  // In the air it still sees them there, but does not turn round: a jump away from a player behind it flipped it back
  // to face them and round again within a fifth of a second.
  if (!seen && (memory || noise) && robot.phase !== 'windup'
    && robotSensesPlayer({ ...robot, facing: -robot.facing }, run.player, robotSightObstacles(world, robot))) {
    seen = true
    if (actor.grounded || actor.climbing) faceRobotToward(robot, run.player.x)
  }
  robot.seesPlayer = seen
  if (seen) {
    const support = run.player.contacts?.support?.collider.id, index = support?.startsWith('mechanism:') ? Number(support.split(':')[1]) : -1
    const held = !!(run.player.climbing || run.player.hang || run.player.mantle || run.player.waterMotion)
    memory = { x: run.player.x, y: run.player.y, vx: run.player.vx, vy: run.player.vy, inverted: !!run.player.inverted,
      time: run.activeTime, support: run.mechanisms[index]?.definition.id, ...(!run.player.grounded && !held ? { airborne: true } : {}),
      ...(run.player.wallBrace?.active || run.player.wallJump ? { walled: true } : {}),
      ...(run.activeTime - (hitTimes.get(robot) ?? -Infinity) < 1.2 && !run.player.grounded ? { thrown: true } : {}) }
    memories.set(robot, memory)
  }
  // A run of the player's strokes that has stopped is forgotten.
  if (actor.battered && run.activeTime - actor.battered.at > GUARD_MEMORY + GUARD_SECONDS) actor.battered = undefined
  // Locked up with the player it drives them back, then gathers its throw: that gather is the tell (clinch.ts).
  const clinch = run.clinch?.robot === robot ? run.clinch : undefined
  if (clinch) {
    robot.phase = 'recover'; robot.time = 0; robot.shotRecovery = undefined; actor.armAim = { angle: robot.aim ?? 0, aiming: false }
    actor.facing = -clinch.side; robot.facing = -clinch.side
    // It throws once it has held a while, or at once to answer a throw the player starts gathering.
    if (!actor.shove && !clinch.turn && (clinch.time >= BOT_CLINCH_HOLD || run.player.shove) && canShove(actor)) {
      beginShove(actor, BOT_THROW_WINDUP)
      shoveTimes.set(robot, run.activeTime); recordAttack(run, robot)
    }
    actor.vx = clinchRobotPace(run, robot)
    moveRepulsorActor(run, robot, dt, world, { ...NEUTRAL_INPUT, move: actor.vx / TUNING.runSpeed })
    actor.facing = -clinch.side; robot.facing = -clinch.side
    return
  }
  // Hearing supplies a remembered search point, never a confirmed sighting or
  // hidden velocity. Keep pursuing that clue through cover while making progress.
  // Before any sighting or sound, the hunter still knows where the player comes in: the entrance, as the run began.
  // It hunts from there (what the player is likely to go for, and the way there) rather than wait to be found.
  // A hunter whose home is without weight keeps to its beat until it has a real clue (botFloatNavigation.ts).
  const floatingHome = weightlessPoint(run, robot.definition.x, robot.definition.y - 40)
  const entrance = !memory && !noise && !robot.awakening && !floatingHome ? { x: run.level.entrance.x, y: run.level.entrance.y, vx: 0, vy: 0, inverted: false, time: 0 } : undefined
  const clue = noise && (!memory || noise.time > memory.time) ? { ...noise, vx: 0, vy: 0, inverted: false } : memory ?? entrance
  const hunting = !!clue
  // A nearby rival can demand a fight even before the player has been seen.
  // Keep the player's last real sighting intact while dealing with that threat.
  const lockedRival = robot.phase === 'windup' ? rivalTargets.get(robot) : undefined
  const rival = lockedRival && run.robots.includes(lockedRival) && botActive(run, lockedRival) ? lockedRival
    : robot.phase === 'windup' ? undefined : visibleShovebotRival(run, robot, world)
  // A docked robot does not patrol toward the entrance before the encounter.
  // Only normal senses or physical disturbance wake it; the player keeps control.
  const awakening = robot.awakening
  if (awakening && awakening.elapsed < AWAKENING_SECONDS) {
    awakening.triggered ||= !!clue || !!rival || robotTouchesPlayer(robot, run.player)
    if (awakening.triggered) awakening.elapsed = Math.min(AWAKENING_SECONDS, awakening.elapsed + dt)
    robot.phase = 'patrol'; robot.time = 0; actor.armAim = { angle: Math.PI, aiming: false }
    moveRepulsorActor(run, robot, dt, world, NEUTRAL_INPUT)
    return
  }
  if (botInWater(run, actor) || botEscapingWater(robot)) {
    // Finish getting onto dry footing before resuming combat, even if the
    // player dives, changes banks or offers a tempting shot during recovery.
    actor.shove = undefined; actor.armAim = { angle: robot.aim ?? 0, aiming: false }
    robot.phase = hunting ? 'chase' : 'patrol'; robot.time = 0
    moveRepulsorActor(run, robot, dt, world, botMovement(run, robot, dt, clue))
    return
  }
  const standingOnPlayer = actor.contacts?.support?.collider.id === 'player'
  // Pressing on a crate it means to shoot is no hold on anything: the arm is free for the shot.
  // Hit over and over, it puts its guard up the moment it has its feet (shove.ts GUARD_AFTER): palms raised toward
  // the player, standing its ground. What lands on them is stopped and answered. Nothing landing, it brings them
  // down: as its own stroke if the player is still in reach, which they can meet like any other.
  if (guarding(actor)) {
    faceRobotToward(robot, run.player.x); actor.shove!.direction = actor.facing
    robot.phase = 'recover'; robot.time = 0; robot.shotRecovery = undefined; actor.armAim = { angle: robot.aim ?? 0, aiming: false }
    if ((actor.shove!.charge ?? 0) >= GUARD_SECONDS || !seen) {
      actor.battered = undefined
      if (seen && shoveReaches(run, actor, run.player, actor.facing, world)) { actor.shove!.holding = false; shoveTimes.set(robot, run.activeTime); recordAttack(run, robot) }
      else actor.shove = undefined
    }
    moveRepulsorActor(run, robot, dt, world, NEUTRAL_INPUT)
    return
  }
  if ((actor.battered?.hits ?? 0) >= GUARD_AFTER && !actor.shove && seen && actor.grounded && canShove(actor)
    && Math.abs(run.player.x - actor.x) < GUARD_RANGE && Math.abs(run.player.y - actor.y) < 90) {
    faceRobotToward(robot, run.player.x)
    beginShove(actor, BOT_SHOVE_WINDUP); actor.shove!.holding = true; actor.shove!.guard = true
    moveRepulsorActor(run, robot, dt, world, NEUTRAL_INPUT)
    return
  }
  const push = actor.contacts?.push
  const pressingProp = !!push?.collider.prop && !actor.climbing && !actor.hang && !actor.mantle
  const free = !standingOnPlayer && (!rightArmSupporting(actor) || pressingProp) && !actor.climbing && !actor.hang && !actor.mantle
  const touchingRival = rival && Math.abs(rival.y - actor.y) < 30 && robotTouchesPlayer(rival, actor)
  if (touchingRival && !actor.shove) faceRobotToward(robot, rival.x)
  // One shove, then a moment for the player to find their feet: shoving them again and again before they land
  // would juggle them with no way out.
  // Standing again lifts the wait only once a second has passed since anything of its own landed on them.
  const lastLanded = Math.max(hitTimes.get(robot) ?? -Infinity, shoveTimes.get(robot) ?? -Infinity)
  const standing = groundedSince(run, robot, seen)
  const settled = standing !== undefined && run.activeTime - standing >= .3 && run.activeTime - lastLanded > 1
  // Attacks that barely move them (pinned in a corner, against a wall) are no use and leave them no way out: after two
  // of those it stands off where it is, facing them, and attacks nothing for a moment whatever they do, their chance
  // to get out. Coming out of the spot ends the stand-off, though not that moment. (It used to walk away a stride and
  // straight back, again and again, turning about each time: the bot cannot step back without turning its back.)
  const pinned = watchAttack(run, robot)
  if (pinned) { robot.phase = 'chase'; robot.time = 0 }
  const standoff = holdOffs.get(robot)
  if (standoff?.pinnedAt && seen && Math.hypot(run.player.x - standoff.pinnedAt[0], run.player.y - standoff.pinnedAt[1]) > 40)
    holdOffs.set(robot, { ...standoff, pinnedAt: undefined, until: Math.min(standoff.until, standoff.grace ?? run.activeTime) })
  const holdingOff = run.activeTime < (holdOffs.get(robot)?.until ?? -Infinity)
  const shoveReady = !holdingOff && (run.activeTime - (shoveTimes.get(robot) ?? -Infinity) > 1.5 || settled)
  // A windup is the tell, and it ends in the shot it promised: a shove does not cut in on it, except to answer the
  // player's own shove under way.
  const answering = !!run.player.shove
  // Walked into a player it can take hold of, it does: its hands go on them rather than stop at arm's length.
  const walkedIn = !touchingRival && pressesOn(run, actor, run.player) && !!canClinch(run, actor, run.player)
  if (!actor.shove && (!actor.waterMotion || actor.grounded) && canShove(actor) && (seen && (shoveReady || answering) && (robot.phase !== 'windup' || answering)
    && (shoveReaches(run, actor, run.player, actor.facing, world) || walkedIn)
    || touchingRival)) {
    beginShove(actor, BOT_SHOVE_WINDUP)
    if (walkedIn) actor.shove!.pressed = true
    if (!touchingRival) { shoveTimes.set(robot, run.activeTime); recordAttack(run, robot) }
    robot.phase = 'recover'; robot.time = REPULSOR_BOT_RECOVERY - BOT_SHOVE_WINDUP - SHOVE_RECOVERY; robot.shotRecovery = undefined
  }
  const playerTarget: Vec | undefined = seen ? [run.player.x, run.player.y - (run.player.inverted ? -1 : 1) * TUNING.height / 2] : undefined
  // The aim locks part way through the windup. Aim where a player keeping on at this pace will be when the pulse
  // leaves; a jump after the lock takes them off the line.
  // A climber is not led: a rope already leaves them exposed, and stopping is their only dodge.
  const climbingPlayer = !!(run.player.climbing || run.player.hang || run.player.mantle)
  const lead = climbingPlayer ? 0 : seen && robot.phase === 'windup' ? Math.max(0, REPULSOR_BOT_WINDUP - robot.time) : REPULSOR_BOT_WINDUP * .45
  const ledX = playerTarget && playerTarget[0] + Math.max(-SHOT_LEAD, Math.min(SHOT_LEAD, run.player.vx * lead))
  // A player coming at it is not led past it: the aim behind turned it round, its back to them, and straight back as
  // they stopped or the sighting dropped. It aims at them where they are.
  const playerSide = playerTarget ? Math.sign(playerTarget[0] - robot.x) : 0
  const ledTarget: Vec | undefined = playerTarget && [playerSide && Math.sign(ledX! - robot.x) !== playerSide ? playerTarget[0] : ledX!,
    playerTarget[1] + (run.player.grounded ? 0 : Math.max(-SHOT_LEAD / 2, Math.min(SHOT_LEAD / 2, run.player.vy * lead * .5)))]
  // A rope leaves the player exposed: take an available shot before following
  // the climb route or diverting to a control, cargo, or another bot.
  // Weightless, footing is wherever the body has stopped: a hover steady enough to aim from serves as well as a floor.
  const footed = actor.grounded || botFloating(actor) && Math.hypot(actor.vx, actor.vy) < FLOAT_FIRING_SPEED
  const ropeShot = footed && free && run.player.climbing?.kind === 'rope' && !!playerTarget
    && hasFiringLine(run, robot, playerTarget)
  // Whether a shot from somewhere else would be clear: the same check as here, with the body moved there.
  const canFire = (at: { x: number; y: number }, target: Vec) => hasFiringLine(run, { ...robot, x: at.x, y: at.y, actor: { ...actor, x: at.x, y: at.y } }, target)
  const plan = robot.phase === 'windup' ? plans.get(robot) : clue ? chooseBotTactic(run, robot, clue, seen, dt, canFire) : undefined
  if (plan) plans.set(robot, plan)
  // A loose prop it has been pressing against for a second, with no way over it (a crate in a low passage), is
  // shot out of the way.
  const pressed = actor.grounded && push?.collider.prop && Math.abs(actor.vx) < 5 ? push.collider.id : undefined
  const blocking = blockedBy.get(robot)
  if (!pressed || blocking?.id !== pressed) blockedBy.set(robot, pressed ? { id: pressed, since: run.activeTime } : undefined)
  const stuckIndex = blocking && pressed === blocking.id && run.activeTime - blocking.since > 1 ? Number(pressed.split(':')[1]) : -1
  // Only a crate it truly cannot get over (a ceiling low above it), and not the same one again soon: shooting it to
  // and fro on every pass is no better than standing.
  const candidate = run.props[stuckIndex]
  const stuckProp = candidate && (propShots.get(robot)?.get(candidate) ?? -Infinity) < run.activeTime - 30 && ceilingOver(run, candidate) ? candidate : undefined
  const prop = !ropeShot && !rival ? plan?.kind === 'dislodge' && plan.prop && run.props.includes(plan.prop) && botSeesProp(run, robot, plan.prop) ? plan.prop
    : stuckProp : undefined
  const obstruction = !ropeShot ? rival ?? (plan?.kind === 'clear' && plan.robot && run.robots.includes(plan.robot) ? plan.robot : undefined) : undefined
  const approachingControl = !ropeShot && !rival && plan?.kind === 'operate' && Math.hypot(robot.x - plan.x, robot.y - plan.y) > 40
  const aimed = ledTarget && hasFiringLine(run, robot, ledTarget) ? ledTarget : playerTarget
  const shotTarget: Vec | undefined = obstruction ? [obstruction.x, obstruction.y - 28] : prop ? [prop.x, prop.y - propHeight(prop) / 2] : aimed
  robot.time += dt
  if ((robot.phase === 'patrol' || robot.phase === 'chase') && footed && free && !approachingControl
    && (ropeShot || obstruction || prop || seen && !holdingOff && inShotReach(robot, run.player, plan?.kind === 'vantage' || plan?.kind === 'ambush'))
    && shotTarget && (ropeShot || hasFiringLine(run, robot, shotTarget, prop, obstruction))) {
    robot.phase = 'windup'; robot.time = 0
    // The crate it means to clear is remembered now: it stops pressing it while it winds up.
    windupProps.set(robot, !ropeShot && !obstruction && prop === stuckProp ? stuckProp : undefined)
    if (rival && !ropeShot) rivalTargets.set(robot, rival)
    else rivalTargets.delete(robot)
  }
  let movement: JumpInput = { ...NEUTRAL_INPUT }
  if (robot.phase === 'windup') {
    movement = { ...movement, move: 0, jump: false, climb: false, descend: false, crouch: false }
    if (shotTarget && robot.time < REPULSOR_BOT_WINDUP * .55) {
      robot.aim = Math.atan2(shotTarget[1] - repulsorBotChestY(robot), shotTarget[0] - robot.x)
      actor.facing = Math.cos(robot.aim) < 0 ? -1 : 1
    }
    // Floating, the windup may drift a little; only footing lost on the ground, or a real drift, spoils it.
    if (!free || !(actor.grounded || botFloating(actor) && Math.hypot(actor.vx, actor.vy) < FLOAT_FIRING_SPEED * 2)) { robot.phase = 'chase'; robot.time = 0 }
    else if (robot.time >= REPULSOR_BOT_WINDUP) {
      const { direction } = repulsorBotHand(robot)
      fire(run, robot); robot.phase = 'recover'; robot.time = 0; robot.shotRecovery = true
      const shotProp = windupProps.get(robot)
      // A shot at the player that met something else on the way (an edge too close to the arm, a lip between) is a
      // miss; two from the same spot and it backs off to find another.
      if (!shotProp && !rivalTargets.get(robot) && hitTimes.get(robot) !== run.activeTime) {
        const last = misses.get(robot), same = last && Math.hypot(last.x - robot.x, last.y - robot.y) < 60
        const count = same ? last.count + 1 : 1
        misses.set(robot, { x: robot.x, y: robot.y, count })
        const seenAt = memories.get(robot)
        if (count >= 2 && seenAt) {
          holdOffs.set(robot, { until: run.activeTime + 2, stepUntil: run.activeTime + .7, side: Math.sign(robot.x - seenAt.x) || -robot.facing })
          misses.delete(robot)
        }
      } else if (hitTimes.get(robot) === run.activeTime) misses.delete(robot)
      if (shotProp) { const shots = propShots.get(robot) ?? new Map(); shots.set(shotProp, run.activeTime); propShots.set(robot, shots) }
      // Nothing holds a floating body still: the pulse pushes it back.
      if (!actor.grounded && botFloating(actor)) { actor.vx -= direction[0] * FLOAT_RECOIL; actor.vy -= direction[1] * FLOAT_RECOIL }
    }
  } else if (robot.phase === 'recover') {
    movement = { ...movement, move: 0, jump: false, climb: false, descend: false, crouch: false }
    // Floating, recovery would leave the recoil to drift on: once the shot has settled, it brakes and holds its ground.
    if (botFloating(actor) && !actor.grounded && robot.time > FLOAT_RECOVERY_HOLD) movement = botMovement(run, robot, dt, plan ?? clue)
    // After a shot the arm comes back down, but the legs need not wait for it: it is moving again while it recovers.
    else if (robot.shotRecovery && robot.time > SHOT_STANDING) {
      movement = botMovement(run, robot, dt, plan ?? clue)
      // Recovering in sight of the player, it does not turn its back on them for a step or two of route.
      if (seen && actor.grounded && Math.sign(movement.move) === -robot.facing && (run.player.x - robot.x) * robot.facing > -60) movement = { ...movement, move: 0 }
    }
    if (robot.time >= REPULSOR_BOT_RECOVERY) { robot.phase = hunting ? 'chase' : 'patrol'; robot.time = 0; robot.shotRecovery = undefined }
  } else { robot.phase = hunting ? 'chase' : 'patrol'; movement = botMovement(run, robot, dt, plan ?? clue) }
  // Weightless and standing on a wall, the arm cannot bring the pulse to bear: in view of the player but without a
  // shot for a second there, it pushes off the wall on its boots and floats free to aim.
  const walled = (actor.weightless ?? 0) > 0 && !!actor.wall && seen && robot.phase !== 'windup' && !(playerTarget && hasFiringLine(run, robot, playerTarget))
  if (!walled) wallTimes.delete(robot); else if (!wallTimes.has(robot)) wallTimes.set(robot, run.activeTime)
  if (walled && run.activeTime - wallTimes.get(robot)! > 1) { leaveWall.set(robot, run.activeTime + .5); wallTimes.delete(robot) }
  // It presses away from the wall a moment, with Jump, and the boots carry it off.
  if (run.activeTime < (leaveWall.get(robot) ?? -Infinity))
    movement = { ...NEUTRAL_INPUT, move: actor.wall === 'left' ? 1 : actor.wall === 'right' ? -1 : 0, jump: !!actor.wall, jumpStrength: 1 }
  const backing = holdOffs.get(robot)
  if (backing && run.activeTime < backing.stepUntil && actor.grounded && robot.phase !== 'windup') movement = { ...NEUTRAL_INPUT, move: backing.side * .8 }
  else if (backing?.pinnedAt && run.activeTime < backing.until && seen && actor.grounded && robot.phase !== 'windup') {
    movement = { ...NEUTRAL_INPUT }; faceRobotToward(robot, run.player.x)
  }
  if (standingOnPlayer && !botFloating(actor)) {
    // A person is temporary support, not a firing perch. Step to the clear side
    // through the ordinary motor instead of charging forever on their head.
    // Keep that choice until stepping off; crossing the room's center must
    // not reverse it on every frame.
    const preferred = stepOffSides.get(robot) ?? (actor.x < run.level.width / 2 ? 1 : -1)
    const size = bodySize(actor), clear = (side: number) => !world.platforms.some(platform => bodyIntersects(actor.x + side * 45 * size, actor.y, platform, TUNING.height * size, 1, 0, sizedBodyOutline(size)))
    const side = clear(preferred) ? preferred : -preferred
    stepOffSides.set(robot, side)
    movement = { ...NEUTRAL_INPUT, move: side * .6 }
  }
  if (!standingOnPlayer) stepOffSides.delete(robot)
  // Holding an ambush, it watches the player rather than the way it last walked.
  if (plan?.kind === 'ambush' && seen && robot.phase !== 'windup' && actor.grounded && !movement.move) faceRobotToward(robot, run.player.x)
  const aiming = robot.phase === 'windup' && free
  actor.armAim = { angle: robot.aim ?? 0, aiming }
  moveRepulsorActor(run, robot, dt, world, movement)
}

/**
 * Without power (an EMP hit or a blackout) Rbot stops deciding and goes limp, at crouch height. Its body
 * still falls and settles; it lets go of whatever it holds, and a player pushing into it slides it along like a
 * heavy crate. It keeps facing the way it fell. When power returns it gets up where it was left.
 */
function collapse(run: Run, robot: RobotState, dt: number, world: ContactWorld) {
  const actor = robot.actor!
  robot.collapse = Math.min(1, (robot.collapse ?? 0) + dt / REPULSOR_BOT_COLLAPSE)
  actor.shove = undefined; actor.armAim = { angle: robot.aim ?? 0, aiming: false }
  robot.phase = 'recover'; robot.time = 0; robot.seesPlayer = false; robot.shotRecovery = undefined
  const push = run.player.contacts?.push
  // It slides only where there is room: pinned against a wall, the push has nowhere to send it.
  const body = playerContactBody(actor), solids = world.colliders.filter(c => c.robot !== robot && c.id !== 'player').map(c => c.platform)
  const pushed = !!push && push.collider.robot === robot && !push.anticipation && push.effort > 0 && actor.grounded
    && !solids.some(solid => bodyIntersects(body.x + push.direction * 2, body.y - .05, solid, body.height, 1, 0, body.outline))
  const holding = !!(actor.climbing || actor.hang || actor.mantle), { facing, vx, vy } = actor
  // Slid along, it faces the way it goes for the step, so the motor shuffles it rather than starting a turn; the
  // slump keeps the facing it fell with.
  if (pushed) actor.facing = push.direction
  // It keeps letting go after it has let go: a limp body falling past a rope, ladder or ledge must not take hold
  // again when the grab cooldown runs out, or it falls in spurts, catching and dropping each time.
  moveRepulsorActor(run, robot, dt, world, { ...NEUTRAL_INPUT, crouch: !holding, drop: holding, detach: true, descend: holding,
    move: pushed ? push.direction * push.effort * COLLAPSED_PUSH_SPEED / TUNING.crouchSpeed : 0 })
  actor.facing = facing; robot.facing = facing
  drawnFacings.set(actor, facing)
  stepLimpBody(robot, vx, vy, dt)
}

function moveRepulsorActor(run: Run, robot: RobotState, dt: number, world: ContactWorld, movement: JumpInput) {
  const actor = robot.actor!
  // Senses may look toward a new clue. Keep the outgoing body's orientation
  // until the motor chooses a real travel turn or acquires a physical contact.
  if (!actor.grounded && !actor.waterMotion && !actor.shove) {
    actor.facing = airborneFacings.get(actor) ?? actor.facing
  }
  run.player.ropes ??= run.level.climbables.ropes.map(createRope)
  actor.ropes = run.player.ropes
  const colliders = [...world.colliders.filter(c => c.robot !== robot && !c.playerOnly),
    ...forceFieldPlatforms(run.forceFields, 'objects').map((platform, i) => ({ id: `red:${i}`, platform })),
    // Holding the player's rope, Rbot shares it: the player's body does not block its own (model.ts passesThrough).
    // Locked up with them, their arms hold it off, not their hull (clinch.ts).
    ...(passesThrough(actor, run.player) || run.clinch?.robot === robot ? [] : [{ id: 'player', platform: playerShapeForNavigation(run.player) }])]
  const botWorld = { colliders, platforms: colliders.map(c => c.platform), ropePlatforms: world.ropePlatforms }
  followPropGrip(actor, botWorld)
  const drawn = drawnFacings.get(actor)
  if (drawn !== undefined) turnFromDrawnFacing(actor, drawn)
  stepPlayer(actor, repulsorSteering(actor, movement), dt, botWorld.platforms, run.level.climbables, { checkpoints: [], fallY: Infinity }, botWorld, run.gravityField,
    undefined, 1, undefined, { advanceRopes: false, ropeRiders: [run.player], airSpeedScale: BOT_AIR_SPEED_SCALE, airFacing: 'travel', water: run.water })
  // Only a body in flight has an outgoing flight orientation to keep.
  if (actor.grounded) airborneFacings.delete(actor); else airborneFacings.set(actor, actor.facing)
  drawnFacings.set(actor, actor.facing)
  // A blocked shove must not freeze an EMP-disabled body in its incoming run pose.
  if (actor.grounded && (actor.contacts?.motion.speed ?? Math.abs(actor.vx)) < .01) actor.anim.gait = gaitPose(0)
  robot.x = actor.x; robot.y = actor.y; robot.vx = actor.vx; robot.facing = actor.facing; robot.angle = actor.groundAngle
  if (actor.grounded && Math.abs(actor.vx) < 1 && Math.abs(actor.vy) < 1) actor.shoveDrift = false
}

/**
 * The facing each Rbot body came out of its last step with: the way it was last drawn. Its senses and aim turn it
 * outside the motor (toward a noise, a player noticed behind it, a shot it lines up), and such a turn mirrored the
 * whole figure in one frame, and back in another when it was undone: it turns through depth instead
 * (turnFromDrawnFacing).
 */
const drawnFacings = new WeakMap<Player, number>()

/**
 * A larger body would cover ground in proportion to its size. Steer it at its size's share, so it keeps the
 * player's pace across the ground, through the air and in water, while it rises in proportion (sizeFrame.ts).
 * On a rope or ladder, or at a ledge, steering swings the body or picks a side, not a pace: it stays whole.
 */
export function repulsorSteering(actor: Player, movement: JumpInput): JumpInput {
  const size = bodySize(actor), holding = !!(actor.climbing || actor.hang || actor.mantle)
  return size === 1 || holding ? movement
    : { ...movement, move: movement.move / size, ...(movement.swimVertical !== undefined ? { swimVertical: movement.swimVertical / size } : {}) }
}

function playerShapeForNavigation(player: Player): Platform {
  const body = playerContactBody(player)
  const shape = { x: body.x - TUNING.width / 2, y: player.inverted ? body.y : body.y - body.height, w: TUNING.width, h: body.height }
  // A moving person is a collision body, never a fixed ledge to latch onto.
  disablePlatformLedges(shape)
  return shape
}
