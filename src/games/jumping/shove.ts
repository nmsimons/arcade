import type { Prop, RobotState, Run } from './challenge.ts'
import type { JumpInput, Player } from './model.ts'
import { TUNING, wantsCrouch } from './model.ts'
import type { ContactWorld, PlayerCollider } from './playerContacts.ts'
import { playerContactBody } from './playerContacts.ts'
import { lineBlocked, nearestBoundary } from './geometry.ts'
import type { Vec } from './geometry.ts'
import { forceFieldPlatforms } from './forceField.ts'
import { pulseHit } from './gadgets.ts'
import { propHeight, propPushHands } from './propGeometry.ts'
import type { PushPalm } from './propGeometry.ts'
import { repulseProp } from './propPhysics.ts'
import { faceRobotToward, repulseRobot } from './robotPhysics.ts'
import { rightArmSupporting } from './armSupport.ts'
import { repulsePlayer, REPULSOR_BOT_IMPULSE, tripActor } from './actorImpulse.ts'
import { gameplayPose } from './gameplayPose.ts'
import { repulsorBotPoint } from './repulsorBotRig.ts'
import { beginClinch, beginTurn, canClinch, endClinch } from './clinch.ts'

/** How far ahead of the shover's middle the palms land: on a crate or wall's face, or on a body's trunk. */
export const SHOVE_REACH = 38
/** The player's palms reach a body's trunk this far ahead, which is as far as the drawn arms and lean stretch. */
export const SHOVE_BODY_REACH = 33
/** The player's palms stay out this long after the windup: a stroke thrown a stride early lands as the runner arrives. */
export const SHOVE_LIVE = .06
/** A hull face this near the shover's middle is against their own hull. */
const PRESSED_GAP = 14
/** Half the drawn trunk's thickness side on, in the body's own units. */
const TRUNK_HALF = 2.6
export const PLAYER_SHOVE_SPEED = 340
export const BOT_SHOVE_SPEED = 900
export const SHOVE_PROP_STRENGTH = .2
export const SHOVE_RECOVERY = .22
export const PLAYER_SHOVE_WINDUP = .18
export const BOT_SHOVE_WINDUP = PLAYER_SHOVE_WINDUP
/** A stroke gathers for this share of its windup. A control still held there keeps the palms gathered, charging. */
export const SHOVE_GATHER = .5
/** Seconds held at the gather for a full charge, and the longest the gather lasts before the arms let go by themselves. */
export const SHOVE_CHARGE_SECONDS = .45
export const SHOVE_HOLD_SECONDS = 1.2
/** A fully charged shove: past the speed that takes a body off its feet (actorImpulse.ts). */
export const HEAVY_SHOVE_SPEED = 820
/** The share of the shover's own forward speed a shove carries into what it hits, and what the hit takes off that speed. */
export const RUN_SHOVE_CARRY = .6
export const RUN_SHOVE_BRAKE = .5
export const SHOVE_SPEED_LIMIT = BOT_SHOVE_SPEED
/** An upward shove throws along this angle above the floor. */
export const UP_SHOVE_ANGLE = 55 * Math.PI / 180
/** A low shove from a crouch takes the legs: little travel, a long time down. */
export const LOW_SHOVE_SPEED = 220
export const LOW_SHOVE_STAGGER = .9
/** A stroke this fresh, meeting an incoming shove, turns it back: the whole of a tap's windup. */
export const PARRY_WINDOW = PLAYER_SHOVE_WINDUP
export const PARRY_STAGGER = .8
export const PARRY_PUSH_SPEED = 300
/** After a stroke of their own ends, the player stays open to a shove for this long. */
export const OPEN_SECONDS = .25
/** A held gather takes this share of an incoming shove, and loses its charge to it. */
export const BRACE_SHARE = .3
/** The flying kick: the shove control pressed in the air. The leg is out from the end of the windup for this long, and
 * strikes what the foot first meets in that time, this far ahead of the kicker's middle. It drives out at hip height,
 * `KICK_HEIGHT` above the bottom of the kicker's hull, and is aimed at what is there to hit: as low as `KICK_SPAN[0]`
 * above that bottom and as high as `KICK_SPAN[1]`. A jump clean over a body's head kicks nothing. */
export const KICK_LIVE = .3
export const KICK_REACH = 34
export const KICK_HEIGHT = 30
export const KICK_SPAN = [6, 44]
/** What a kick sends a body off at from a standing jump; the kicker's own speed adds to it as it does to a shove, so a
 * running jump kick takes a body off its feet (actorImpulse.ts). The lift it gives, and how long it leaves a body
 * unable to act, from the least kick to the greatest. */
export const KICK_SPEED = 540
export const KICK_LIFT = 130
export const KICK_STAGGER = [.4, .9]
/** The kicker comes off what they hit at this speed, back the way they came: no higher than they were. */
export const KICK_RECOIL = 70
/** The foot stays on what it hit for this long, then the leg folds back in over the next: through the knee, not cut. */
export const KICK_HOLD = .05
export const KICK_FOLD = .2
export const KICK_PROP_STRENGTH = .55
const presses = new WeakMap<Run, { player: Player; held: boolean; consumed: boolean }>()
const EMPTY_WORLD: ContactWorld = { platforms: [], colliders: [] }
interface ShoveContact { palms: [PushPalm, PushPalm]; prop?: Prop; robot?: RobotState; player?: Player }

export const canShove = (actor: Player) => !actor.climbing && !actor.hang && !actor.mantle && !actor.releaseTurn
  && !rightArmSupporting({ ...actor, pushing: null, pushRig: null, wallBrace: actor.grounded ? null : actor.wallBrace })
  && !(actor.stagger && actor.stagger > 0)

/** Arm's reach, matching height and a clear physical path; proximity alone cannot hit through cover. */
export function shoveReaches(run: Run, actor: Player, target: Player, direction: number, world: ContactWorld, reach = SHOVE_REACH) {
  const a = playerContactBody(actor), b = playerContactBody(target)
  const ay = a.y - (actor.inverted ? -1 : 1) * a.height * .55
  const by = b.y - (target.inverted ? -1 : 1) * b.height * .55
  const gap = (b.x - a.x) * direction
  if (gap <= 0 || gap > reach || Math.abs(by - ay) > 26) return false
  const solids = [...world.colliders.filter(c => c.id !== 'player' && c.robot?.actor !== actor && c.robot?.actor !== target).map(c => c.platform),
    ...forceFieldPlatforms(run.forceFields, 'objects')]
  return !lineBlocked([a.x, ay], [b.x, by], solids)
}

export type ShoveKind = 'level' | 'up' | 'low' | 'kick'
export function beginShove(actor: Player, windup: number, kind: ShoveKind = 'level') {
  actor.shove = { time: 0, windup, direction: actor.facing, struck: false, age: 0, kind, holding: false, charge: 0, rested: actor.shoveRest ?? 1 }
  actor.anim.dryTurn = null; actor.pushing = null; actor.pushRig = null; actor.ledgeReach = null
}
/** 0 to 1: how much of a full charge the gather has held. */
export const shoveCharge = (shove: NonNullable<Player['shove']>) => Math.min(1, (shove.charge ?? 0) / SHOVE_CHARGE_SECONDS)
/** Holding the palms gathered: braced against a shove from the front. */
export const shoveGathered = (shove: NonNullable<Player['shove']>) =>
  !shove.struck && !!shove.holding && shove.time >= shove.windup * SHOVE_GATHER - 1e-9

/**
 * Where a body's trunk faces a shove from `direction`, at world height `y`: the rig solved from its physics state,
 * so the palms land on the figure itself. Its collision hull is a column wider than the trunk and does not lean
 * with it: palms placed on the hull stopped in the air in front of the body.
 */
function trunkSurface(target: Player, direction: number, y: number) {
  const pose = gameplayPose(target), size = target.size ?? 1
  const spine = [pose.hip, pose.waist, pose.shoulder, pose.head].map(point => repulsorBotPoint(target, point))
  let x = spine[0][0]
  for (let i = 0; i + 1 < spine.length; i++) {
    const [ax, ay] = spine[i], [bx, by] = spine[i + 1]
    if ((y - ay) * (y - by) > 0) { if (Math.abs(y - by) < Math.abs(y - spine[0][1]) && i === spine.length - 2) x = bx; continue }
    x = Math.abs(by - ay) < 1e-6 ? ax : ax + (bx - ax) * (y - ay) / (by - ay)
    break
  }
  return x - direction * TRUNK_HALF * size
}

/** Walking into the player, hands out: Rbot's own pushing stance holds it a little outside its measured reach, so a
 * stroke begun there (`shove.pressed`) reaches this far. */
export const PRESSED_REACH = 50
export const pressesOn = (run: Run, actor: Player, target: Player) => target === run.player && actor !== target
  && actor.contacts?.push?.collider.id === 'player' && actor.contacts.push.direction === actor.facing

/** A body within the palms' reach: Rbot keeps its measure between middles (shoveReaches); the player's palms must
 * reach the trunk they land on, since its hull stands well ahead of it. A body whose hull the player is pressed
 * against (`touching`) is always in reach, though its trunk may lie further back: a kneeling Rbot's does. */
function bodyReaches(run: Run, actor: Player, target: Player, direction: number, world: ContactWorld, surface: number, touching: boolean) {
  // A stroke Rbot began pressed up against the player reaches them where its pushing stance held it off.
  if (actor !== run.player) return shoveReaches(run, actor, target, direction, world, actor.shove?.pressed && target === run.player ? PRESSED_REACH : SHOVE_REACH)
  const a = playerContactBody(actor), b = playerContactBody(target)
  const ay = a.y - (actor.inverted ? -1 : 1) * a.height * .55, by = b.y - (target.inverted ? -1 : 1) * b.height * .55
  const gap = (surface - a.x) * direction
  if (gap <= 0 || gap > SHOVE_BODY_REACH && !touching || (b.x - a.x) * direction <= 0 || Math.abs(by - ay) > 26) return false
  const solids = [...world.colliders.filter(c => c.id !== 'player' && c.robot?.actor !== actor && c.robot?.actor !== target).map(c => c.platform),
    ...forceFieldPlatforms(run.forceFields, 'objects')]
  return !lineBlocked([a.x, ay], [b.x, by], solids)
}

function shoveContact(run: Run, actor: Player, targets: readonly Player[], world: ContactWorld): ShoveContact | undefined {
  const body = playerContactBody(actor), direction = actor.shove!.direction, flip = actor.inverted ? -1 : 1
  const handHeight = Math.min(43, body.height * .7), from: Vec = [body.x, body.y - flip * handHeight]
  // Bodies are met on their trunks, below; everything else on the face the palms' line first reaches.
  const others = world.colliders.filter(c => c.id !== 'player' && c.robot?.actor !== actor)
  const colliders: PlayerCollider[] = [...others.filter(c => !c.robot?.actor),
    ...forceFieldPlatforms(run.forceFields, 'objects').map(platform => ({ id: 'red', platform }))]
  const shapes = colliders.map(c => c.platform), candidates: ShoveContact[] = []
  const pair = (x: number, y: number, nx: number, ny = 0): [PushPalm, PushPalm] => [
    { x, y, nx, ny }, { x, y: y - flip * 3, nx, ny },
  ]
  const hit = pulseHit(from, [direction, 0], shapes, SHOVE_REACH)
  if (hit.index >= 0) {
    const collider = colliders[hit.index], edge = nearestBoundary(collider.platform, ...hit.point)
    candidates.push({ palms: pair(...hit.point, edge.nx, edge.ny), prop: 'prop' in collider ? collider.prop : undefined,
      robot: 'robot' in collider ? collider.robot : undefined })
  }
  for (const collider of colliders) {
    if (!('prop' in collider) || !collider.prop) continue
    const prop = collider.prop
    const reflected = actor.inverted ? { ...prop, y: -prop.y + propHeight(prop), angle: -prop.angle } : prop
    const hands = propPushHands(reflected, body.x, body.y * flip, direction, handHeight, SHOVE_REACH)
    if (!hands?.palms) continue
    const palms = hands.palms.map(p => ({ ...p, y: p.y * flip, ny: p.ny * flip })) as [PushPalm, PushPalm]
    if (Math.abs(palms[0].y - from[1]) > 28) continue
    const solids = colliders.filter(c => c !== collider).map(c => c.platform)
    if (!lineBlocked(from, [palms[0].x, palms[0].y], solids)) candidates.push({ palms, prop })
  }
  const robots = new Map<Player, RobotState>()
  for (const collider of others) if (collider.robot?.actor) robots.set(collider.robot.actor, collider.robot)
  for (const target of new Set([...targets, ...robots.keys()])) {
    // One thrown down on the floor is under the stroke: there is nothing of it at the palms' height.
    if (target === actor || target.tossed) continue
    // Chest height; a low shove takes the shins, an upward one gets under the middle.
    const kind = actor.shove!.kind, height = kind === 'low' ? .22 : kind === 'up' ? .45 : .6
    const b = playerContactBody(target), y = b.y - (target.inverted ? -1 : 1) * b.height * height
    const surface = trunkSurface(target, direction, y), robot = robots.get(target)
    // Pressed against it: pushing on its hull, or with that hull's near face against their own.
    const pressed = !!robot && (actor.contacts?.push?.collider.robot === robot || others.some(c => c.robot === robot
      && (direction > 0 ? c.platform.x - body.x : body.x - c.platform.x - c.platform.w) <= PRESSED_GAP))
    if (!bodyReaches(run, actor, target, direction, world, surface, pressed)) continue
    // As near the trunk as the arms stretch.
    const x = actor === run.player ? body.x + direction * Math.min((surface - body.x) * direction, SHOVE_BODY_REACH) : surface
    candidates.push({ palms: pair(x, y, -direction), ...(robot ? { robot } : { player: target }) })
  }
  return candidates.sort((a, b) => (a.palms[0].x - b.palms[0].x) * direction)[0]
}

/** What the foot of a flying kick meets: the nearest face or body ahead of it. The leg goes out at hip height where
 * there is something to hit there, and otherwise is aimed down or up at what there is, within its span: a body is met
 * on its trunk anywhere down its length, since a kick comes in from whatever height the jump has. */
function kickContact(run: Run, actor: Player, world: ContactWorld): ShoveContact | undefined {
  const body = playerContactBody(actor), direction = actor.shove!.direction, flip = actor.inverted ? -1 : 1
  const at = (height: number) => body.y - flip * height
  const others = world.colliders.filter(c => c.id !== 'player' && c.robot?.actor !== actor)
  const colliders: PlayerCollider[] = [...others.filter(c => !c.robot?.actor), ...forceFieldPlatforms(run.forceFields, 'objects').map(platform => ({ id: 'red', platform }))]
  const shapes = colliders.map(c => c.platform), candidates: ShoveContact[] = []
  const sole = (x: number, y: number, nx: number, ny = 0): [PushPalm, PushPalm] => [{ x, y, nx, ny }, { x, y, nx, ny }]
  // Hip height first; a crate or ball too low for that is kicked lower down.
  for (const height of [KICK_HEIGHT, KICK_SPAN[0] + 6]) {
    const hit = pulseHit([body.x, at(height)], [direction, 0], shapes, KICK_REACH)
    if (hit.index < 0) continue
    const collider = colliders[hit.index], edge = nearestBoundary(collider.platform, ...hit.point)
    candidates.push({ palms: sole(hit.point[0], hit.point[1], edge.nx, edge.ny), prop: 'prop' in collider ? collider.prop : undefined, robot: 'robot' in collider ? collider.robot : undefined })
    break
  }
  for (const collider of others) {
    const robot = collider.robot, target = robot?.actor
    if (!robot || !target || target.tossed) continue
    const b = playerContactBody(target), up = target.inverted ? -1 : 1
    const top = Math.min(b.y, b.y - up * b.height) + 6, bottom = Math.max(b.y, b.y - up * b.height) - 6
    const low = Math.min(at(KICK_SPAN[0]), at(KICK_SPAN[1])), high = Math.max(at(KICK_SPAN[0]), at(KICK_SPAN[1]))
    if (bottom < low || top > high || (b.x - body.x) * direction <= 0) continue
    const y = Math.max(Math.max(top, low), Math.min(Math.min(bottom, high), at(KICK_HEIGHT)))
    const surface = trunkSurface(target, direction, y), gap = (surface - body.x) * direction
    // A hull the kicker is already against is in reach, though the trunk inside it leans away.
    const near = (direction > 0 ? collider.platform.x - body.x : body.x - collider.platform.x - collider.platform.w) <= PRESSED_GAP
    if (gap > KICK_REACH && !near) continue
    if (lineBlocked([body.x, y], [b.x, y], shapes)) continue
    candidates.push({ palms: sole(body.x + direction * Math.max(6, Math.min(gap, KICK_REACH)), y, -direction), robot })
  }
  return candidates.sort((a, b) => (a.palms[0].x - b.palms[0].x) * direction)[0]
}

/** Only the player answers a shove with their own stroke so far; Rbot takes what lands. */
const defends = (run: Run, target: Player) => target === run.player

/**
 * What a shove meets in a body that is itself mid-stroke toward it. A stroke begun from rest after the incoming one
 * was under way parries it; palms held gathered since before brace against it. A stroke thrown straight out of the
 * last one's recovery does neither, so mashing the control is no defence: the attack that began during that recovery
 * lands. Backing out of reach still dodges, since reach is rechecked at the strike.
 */
function defence(run: Run, actor: Player, target: Player): 'parry' | 'brace' | null {
  const answer = target.shove, incoming = actor.shove!
  if (!defends(run, target) || !answer || answer.struck || answer.direction !== -incoming.direction || !canShove(target)) return null
  const age = answer.age ?? 0
  if (age <= PARRY_WINDOW + 1e-9) return age + (answer.rested ?? 1) >= (incoming.age ?? incoming.windup) - 1e-9 ? 'parry' : null
  return shoveGathered(answer) ? 'brace' : null
}

/** The throw a strike gives, in units/s, with how long it leaves a body unable to act. */
function strike(run: Run, actor: Player, target: Player) {
  const shove = actor.shove!, bot = actor !== run.player, up = -(target.inverted ? -1 : 1), d = shove.direction
  if (bot) return { velocity: [d * BOT_SHOVE_SPEED, up * 150] as Vec, stagger: .35 }
  const power = shove.power ?? 0, carry = RUN_SHOVE_CARRY * Math.max(0, actor.vx * d)
  const speed = Math.min(SHOVE_SPEED_LIMIT, PLAYER_SHOVE_SPEED + (HEAVY_SHOVE_SPEED - PLAYER_SHOVE_SPEED) * power + carry)
  if (shove.kind === 'kick') {
    // The speed the kicker came in at: their hull may meet the body's a step before the foot does, and stop.
    const kick = Math.min(SHOVE_SPEED_LIMIT, KICK_SPEED + RUN_SHOVE_CARRY * Math.max(0, shove.pace ?? 0)), hard = Math.min(1, (kick - KICK_SPEED) / (RUN_SHOVE_CARRY * TUNING.runSpeed))
    return { velocity: [d * kick, up * KICK_LIFT] as Vec, stagger: KICK_STAGGER[0] + (KICK_STAGGER[1] - KICK_STAGGER[0]) * hard }
  }
  if (shove.kind === 'low') return { velocity: [d * Math.min(speed, LOW_SHOVE_SPEED), 0] as Vec, stagger: LOW_SHOVE_STAGGER + .4 * power, trip: true }
  if (shove.kind === 'up') return { velocity: [d * speed * Math.cos(UP_SHOVE_ANGLE), up * speed * Math.sin(UP_SHOVE_ANGLE)] as Vec, stagger: .08 + .42 * power }
  return { velocity: [d * speed, 0] as Vec, stagger: .08 + .42 * power }
}

/** Recheck reach at the strike, so backing away during the windup dodges it. */
export function advanceShove(run: Run, actor: Player, targets: readonly Player[], dt: number, world: ContactWorld) {
  actor.stagger = Math.max(0, (actor.stagger ?? 0) - dt)
  const shove = actor.shove
  if (!shove) { actor.shoveRest = (actor.shoveRest ?? 1) + dt; return }
  actor.shoveRest = 0
  if (!canShove(actor) || actor.facing !== shove.direction) { actor.shove = undefined; return }
  shove.age = (shove.age ?? 0) + dt
  // A held control keeps the palms gathered, charging, until it is released or the arms let go.
  const gather = shove.windup * SHOVE_GATHER
  if (!shove.struck && shove.holding && shove.time + dt > gather - 1e-9) {
    shove.time = gather; shove.charge = (shove.charge ?? 0) + dt
    if (shove.charge >= SHOVE_HOLD_SECONDS) shove.holding = false
  } else shove.time += dt
  const kick = shove.kind === 'kick'
  if (kick && !shove.struck) shove.pace = Math.max(shove.pace ?? 0, actor.vx * shove.direction)
  // A kick that has landed keeps the place it landed: the kicker comes away from it.
  const contact = kick ? shove.struck ? undefined : kickContact(run, actor, world) : shoveContact(run, actor, targets, world)
  if (!kick || !shove.struck) { shove.contact = contact?.palms; shove.onBody = !!(contact?.player ?? contact?.robot?.actor) }
  // The player's palms stay out a moment for something to arrive on, and a kicking leg for most of a jump; then the
  // stroke is spent.
  const reaching = !contact && actor === run.player && shove.time < shove.windup + (kick ? KICK_LIVE : SHOVE_LIVE)
  if (!shove.struck && shove.time + 1e-9 >= shove.windup && !reaching) {
    shove.struck = true; shove.power = shoveCharge(shove)
    if (contact) shove.landed = shove.time
    if (kick) shove.over = shove.time + (contact ? KICK_HOLD : 0)
    const target = contact?.robot?.actor ?? contact?.player
    const met = target ? defence(run, actor, target) : null
    // A stroke between two bodies locked together is the throw that ends the hold.
    const holding = !!target && !!run.clinch && [actor, target].includes(run.player) && [actor, target].includes(run.clinch.robot.actor!)
    if (target && met === 'parry') {
      // Palms meet palms: the late stroke lands as its strike, and the first is thrown back off balance.
      const answer = target.shove!
      answer.struck = true; answer.parried = true; answer.time = answer.windup; answer.holding = false; answer.power = 0
      target.parries = (target.parries ?? 0) + 1
      repulsePlayer(actor, [-shove.direction * PARRY_PUSH_SPEED / REPULSOR_BOT_IMPULSE, 0])
      actor.stagger = PARRY_STAGGER; actor.shoveDrift = true
      if (holding) endClinch(run)
      return
    }
    // Level hands landing on a standing body take hold of it rather than knock it away (clinch.ts). Palms held
    // gathered meet the hold braced, and keep their charge for the throw. A player caught in a stroke of their own,
    // or just out of one, is open: Rbot's hands land as the shove they are, so a throw has to be got away from.
    const open = target === run.player && met !== 'brace' && (!!target.shove || (target.shoveRest ?? 1) < OPEN_SECONDS)
    const lock = target && shove.kind === 'level' && !open ? canClinch(run, actor, target) : null
    if (target && lock) {
      if (met === 'brace') target.braces = (target.braces ?? 0) + 1; else target.shove = undefined
      beginClinch(run, lock, actor, shove.power, met === 'brace')
      actor.shove = undefined
      return
    }
    if (target) {
      const hit = strike(run, actor, target), share = met === 'brace' ? BRACE_SHARE : 1
      if (met === 'brace') target.braces = (target.braces ?? 0) + 1
      repulsePlayer(target, [hit.velocity[0] * share / REPULSOR_BOT_IMPULSE, met === 'brace' ? 0 : hit.velocity[1] / REPULSOR_BOT_IMPULSE])
      // Swept off its legs, a body goes down where it stood rather than flying.
      if (hit.trip && met !== 'brace') tripActor(target, shove.direction)
      target.stagger = met === 'brace' ? .05 : hit.stagger; target.shoveDrift = true
      if (contact?.robot) faceRobotToward(contact.robot, actor.x)
      // What a running shove gives the body it hits comes off the runner.
      if (actor === run.player && actor.vx * shove.direction > 0 && !kick) actor.vx *= 1 - RUN_SHOVE_BRAKE
      if (holding) endClinch(run)
    }
    const least = kick ? KICK_PROP_STRENGTH : SHOVE_PROP_STRENGTH
    const strength = actor === run.player ? Math.min(1, least + (1 - least) * (shove.power ?? 0)) : 1
    const lift = shove.kind === 'up' && actor === run.player
    const aim: Vec = lift ? [shove.direction * Math.cos(UP_SHOVE_ANGLE), -(actor.inverted ? -1 : 1) * Math.sin(UP_SHOVE_ANGLE)] : [shove.direction, 0]
    if (contact?.prop) repulseProp(run, contact.prop, [aim[0] * strength, aim[1] * strength])
    if (contact?.robot && !contact.robot.actor) repulseRobot(contact.robot, shove.direction * strength, actor.x)
    if (contact) actor.shoves = (actor.shoves ?? 0) + 1
    // The kicker comes back off a body or a crate they have kicked: a wall gives them nothing to use.
    if (kick && contact && (target || contact.prop || contact.robot)) { actor.vx = -shove.direction * KICK_RECOIL; actor.kicks = (actor.kicks ?? 0) + 1 }
  }
  // A kick is over once the leg has folded back in: after it lands, or has been out its time, or the jump ends.
  const spent = kick ? (shove.over ?? Infinity) + KICK_FOLD : shove.windup + SHOVE_RECOVERY
  if (shove.time >= spent) actor.shove = undefined
}

/** Up shoves upward (where there is something to lift: see the press), read once at the press; otherwise a crouch
 * shoves low and anything else straight ahead, by the stance the body is in until the stroke lands. */
function shoveKind(actor: Player, input: JumpInput): ShoveKind {
  const flip = actor.inverted ? -1 : 1
  const vertical = (input.aimY ?? (Number(!!input.descend) - Number(input.climb))) * flip
  return kicks(actor) ? 'kick' : vertical < -.5 ? 'up' : stanceKind(actor, input)
}
/** In the air under its own weight, a body's stroke is a kick: not in water, on a wall or rope, or floating. */
const kicks = (actor: Player) => !actor.grounded && !actor.waterMotion && !actor.wall && !actor.wallBrace?.active && !actor.sliding?.active
  && Math.abs(actor.gravity ?? TUNING.gravity) > TUNING.gravity * .5
/** Low from a crouch, level otherwise. */
const stanceKind = (actor: Player, input: JumpInput): ShoveKind =>
  actor.grounded && (actor.crouching || wantsCrouch(input, !!actor.inverted)) ? 'low' : 'level'

/** The shove control alone throws a stroke, with or without a target and with or without a tool on the arm: firing a
 * tool is `use`, which waits while the arms are at this.
 * Each released press starts one stroke; holding it on keeps that stroke gathered, charging, until release. */
export function preparePlayerShove(run: Run, input: JumpInput, dt: number, makeWorld: () => ContactWorld) {
  const actor = run.player
  let press = presses.get(run)
  if (!press || press.player !== actor) { press = { player: actor, held: false, consumed: false }; presses.set(run, press) }
  if (actor.shove && !input.shove) actor.shove.holding = false
  // Until it lands, a stroke is thrown from the stance the body is in now: one begun standing and then crouched
  // under goes for the legs, rather than reaching up for the chest from the floor.
  if (actor.shove && !actor.shove.struck && actor.shove.kind !== 'up' && actor.shove.kind !== 'kick') actor.shove.kind = stanceKind(actor, input)
  // A kick is thrown in the air and ends with the jump: landing, it strikes nothing more and the leg folds down to
  // land on.
  if (actor.shove?.kind === 'kick' && actor.grounded) { actor.shove.struck = true; actor.shove.over = Math.min(actor.shove.over ?? Infinity, actor.shove.time) }
  advanceShove(run, actor, [], dt, actor.shove ? makeWorld() : EMPTY_WORLD)
  const pressed = !!input.shove && !press.held
  press.held = !!input.shove
  if (!input.shove) press.consumed = false
  // In the hold, a press with the stick pulled away turns the pair; presses during the turn go nowhere.
  if (pressed && run.clinch && (run.clinch.turn || beginTurn(run, input))) press.consumed = true
  else if (pressed && !input.interact && !actor.shove && canShove(actor)) {
    beginShove(actor, PLAYER_SHOVE_WINDUP, shoveKind(actor, input)); actor.shove!.holding = true; press.consumed = true
    // An upward stroke is a lift, and needs something to lift: the Rbot the player is locked up with, or a crate or
    // ball their palms reach at the press. At a wall, a standing Rbot or nothing, Up changes nothing.
    if (actor.shove!.kind === 'up' && !run.clinch && !shoveContact(run, actor, [], makeWorld())?.prop) actor.shove!.kind = stanceKind(actor, input)
  }
  return press.consumed || !!actor.shove
}
