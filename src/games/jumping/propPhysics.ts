import Matter from 'matter-js'
import { repulsePlayer, REPULSOR_BOT_IMPULSE } from './actorImpulse.ts'
import { wallFrameAngle } from './wallFrame.ts'
import { CollisionQueries } from './collisionQueries.ts'
import { flatBounds, registerRoundBody, registerRoundProbe, roundQuery, roundQueryNear } from './roundCollision.ts'
import { constrainFloatSwitch, floatSwitchConstraint } from './floatSwitchPhysics.ts'
import type { Prop, Run } from './challenge.ts'
import type { Platform } from './model.ts'
import type { PlayerContacts } from './playerContacts.ts'
import { TUNING } from './model.ts'
import { SLICK, slideOn, surfaceFriction } from './friction.ts'
import { bodyPolygon, convexParts, lineBlocked, moveBody, polygonIntersects, platformOutline } from './geometry.ts'
import { BOX_RESTING_ANGLE_TOLERANCE, ballHull, ballShape, boxShape, propShape, propHeight, propWidth, propLoadsPlate } from './propGeometry.ts'
import { pressurePlatePosition } from './pressurePlateMount.ts'
import { playerTurnAngle } from './ropeGravity.ts'
import { ballPushPace, playerContactBody, rotateFeet, translatePlayer } from './playerContacts.ts'
import { advanceWaterBob, waterBobAcceleration } from './waterBob.ts'
import { forceFieldPlatforms } from './forceField.ts'
import type { ForceFieldState } from './forceField.ts'
import { mechanismShape } from './mechanisms.ts'
import { flatBoxSupport } from './boxSupport.ts'
import { moveRobot, robotDrive, robotHulls, robotPlatforms } from './robotPhysics.ts'
import type { Vec } from './geometry.ts'

import { gravityAtPoint, isWeightless, propFloatDrag, propGravity, propSideGravity, propWaterStrength, sideGravityAtPoint } from './gravity.ts'
import { propWeightScale } from './propWeight.ts'
import { swimmingTerrainOutline } from './poses/waterPose.ts'
import { powerOut } from './power.ts'

const { Bodies, Body, Bounds, Collision, Composite, Engine, Events, Query, Sleeping, Vertices } = Matter
/** A weightless contact that began this step: its normal, the contact point, the closing speed across it before the
 * solve (Matter's units) and the share of it to send back. */
interface Impact { a: Matter.Body; b: Matter.Body; nx: number; ny: number; x: number; y: number; closing: number; bounce: number }
/**
 * The hardest contact a prop began in the last physics step, for its sound (audioState.ts): the speed it closed at
 * across the contact before the solve (units/s) and what it struck. Read from the same new contacts that rebound a
 * weightless prop, so a crate meets a floor, a wall, a ceiling or another prop alike, whichever way its weight pulls
 * or with none at all. Presentation only: nothing in the simulation reads it.
 */
export interface PropStrike { speed: number; platform?: Platform; prop?: Prop; machine?: boolean }
interface PropWorld { impacts: Impact[]; strikes: Map<Prop, PropStrike>; engine: Matter.Engine; bodies: Map<Prop, Matter.Body>; terrain: Matter.Body[]; mechanisms: Matter.Body[]; fields: Map<ForceFieldState, Matter.Body>; gravity: Map<Matter.Body, number>; floatDrag: Map<Matter.Body, number>; waterStrength: Map<Matter.Body, number>; floatQuiet: Map<Matter.Body, number>; driven: Set<Matter.Body> }
const worlds = new WeakMap<Run, PropWorld>()
const approach = (from: number, to: number, delta: number) => from + Math.max(-delta, Math.min(delta, to - from))
const material = { friction: .55, frictionStatic: 1.4, frictionAir: 0, restitution: 0, slop: .0001 }
const PLAYER_MASS = 2.5
/** Minimum speed a ball would impart to the hanging body (units/s) to break its grip. */
const HANG_BREAK_SPEED = 30
/** Limit angular speed even when several balls arrive together (radians/s). */
const MAX_HANG_SWING = 4.5
/** Each prop's sideways field pull, kept beside the PropWorld's vertical one; absent means none. */
const sideGravity = new WeakMap<Matter.Body, number>()
/** Terrain bodies with no contact friction, and the props they currently support. */
const slickBodies = new WeakSet<Matter.Body>()
const slickProps = new WeakSet<Prop>()
/** The prop each Matter body stands for. */
const propOf = new WeakMap<Matter.Body, Prop>()
/** The terrain each static Matter body was cut from, and the bodies that are machinery: gates, lifts and field beams. */
const platformOf = new WeakMap<Matter.Body, Platform>()
const machineBodies = new WeakSet<Matter.Body>()
/** Without weight a prop meets a surface or another prop as the player's legs do (docs/jumping-zero-g-objects.md): a
 * hit closing faster than WEIGHTLESS_STICK (px/s) rebounds at this share of its speed, a slower one stays. Under any
 * weight every contact keeps restitution 0, so no gravity puzzle changes. */
const WEIGHTLESS_BOUNCE = { ball: .5, box: .3 } as const, WEIGHTLESS_STICK = 30
/** A drifting weightless prop stays awake until the air has slowed it below this (px/s), so it never stops dead. */
const WEIGHTLESS_REST_SPEED = 1, WEIGHTLESS_REST_SPIN = .02
/** Props wholly inside lasting weightlessness, as of this step (a prop straddling two fields that average out is not). */
const weightlessBodies = new WeakSet<Matter.Body>()
const weightlessProp = (_world: PropWorld, body: Matter.Body) => weightlessBodies.has(body)
/** Whether every part of a prop is weightless and dry: its middle and four points near its edge. */
function whollyWeightless(run: Run, b: Prop, water: number) {
  if (water) return false
  const r = propHeight(b) / 2 * .9, cx = b.x, cy = b.y - propHeight(b) / 2
  return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dy]) => isWeightless(Math.hypot(
    gravityAtPoint(run.gravityField, cx + dx, cy + dy), sideGravityAtPoint(run.gravityField, cx + dx, cy + dy))))
}

function knockFromLedge(p: Run['player'], body: Matter.Body, nx: number, ny: number) {
  const prop = propOf.get(body)
  if (prop?.kind !== 'ball' || prop.floatSwitch) return false
  // Share only the closing speed across the contact. Rolling along the body
  // and the tiny corrections of a resting ball cannot strip the grip.
  const v = Body.getVelocity(body)
  const closing = (v.x * 60 - p.vx) * nx + (v.y * 60 - p.vy) * ny
  const impulse = closing / (1 / PLAYER_MASS + body.inverseMass)
  const speed = impulse / PLAYER_MASS
  if (speed < HANG_BREAK_SPEED) {
    const h = p.hang
    // Ignore the load of a resting ball. The contact normal passes through
    // the ball centre, so its moment about the grip also catches a ball
    // rolling off the lip onto the head, even with a vertical normal.
    const approaching = (prop.vx - p.vx) * nx + (prop.vy - p.vy) * ny
    if (h && approaching > 0 && speed > 5 && p.anim.cadence !== 'off') {
      const arm = ((body.position.y - h.edgeY) * nx - (body.position.x - h.edgeX) * ny) * h.side * (p.inverted ? -1 : 1)
      const kick = MAX_HANG_SWING * speed / HANG_BREAK_SPEED * Math.max(-1, Math.min(1, arm / 32))
      const swing = p.anim.hangSwing ??= { angle: 0, speed: 0, legs: 0 }
      swing.speed = Math.max(-MAX_HANG_SWING, Math.min(MAX_HANG_SWING, swing.speed + kick))
    }
    return false
  }
  const loss = impulse * body.inverseMass / 60
  Body.setVelocity(body, { x: v.x - nx * loss, y: v.y - ny * loss })
  repulsePlayer(p, [nx * speed / REPULSOR_BOT_IMPULSE, ny * speed / REPULSOR_BOT_IMPULSE])
  return true
}

function playerPropHull(p: Run['player']) {
  const contact = playerContactBody(p, true)
  return controlledHull(bodyPolygon(contact.x, contact.y, contact.height, p.inverted ? -1 : 1, playerTurnAngle(p), contact.outline))
}

function controlledHull(points: readonly Vec[]) {
  const vertices = points.map(([x, y]) => ({ x, y }))
  return Body.create({ isStatic: true, vertices, position: Vertices.centre(vertices) })
}

// Every chassis/wheel point is within 64 units of the axle center for all
// headings and windup heights. Delay building the detailed hulls until a prop
// reaches this conservative bound, including props moved by later corrections.
function nearRobot(body: Matter.Body, robot: { x: number; y: number }) {
  const bounds = body.bounds
  return bounds.max.x >= robot.x - 64 && bounds.min.x <= robot.x + 64
    && bounds.max.y >= robot.y - 9 - 64 && bounds.min.y <= robot.y - 9 + 64
}

function lazyRobotHulls(robot: Run['robots'][number]) {
  let hulls: Matter.Body[] | undefined
  return { robot, hulls: () => hulls ??= robotHulls(robot).map(controlledHull) }
}

// Both callers consume their hits synchronously. Reuse the probe and its
// vertices, but always recompute them from the current body and padding.
// Entering or leaving water can replace a ball's entire vertex list.
const probes = new WeakMap<Matter.Body, { source: Matter.Vector[]; probe: Matter.Body }>()
function contactProbe(body: Matter.Body, padding = .001): Matter.Body {
  const center = body.position, { min, max } = body.bounds
  const scale = 1 + padding / Math.max(1, Math.min(max.x - min.x, max.y - min.y) / 2)
  let cached = probes.get(body)
  if (!cached || cached.source !== body.vertices) {
    const probe = { ...body, bounds: { min: { ...min }, max: { ...max } }, vertices: body.vertices.map(v => ({ ...v })) }
    registerRoundProbe(body, probe)
    cached = { source: body.vertices, probe }
    probes.set(body, cached)
  }
  const { probe } = cached
  probe.bounds.min.x = min.x - padding; probe.bounds.min.y = min.y - padding
  probe.bounds.max.x = max.x + padding; probe.bounds.max.y = max.y + padding
  probe.angle = body.angle
  for (let i = 0; i < body.vertices.length; i++) {
    const v = body.vertices[i], point = probe.vertices[i]
    point.x = center.x + (v.x - center.x) * scale
    point.y = center.y + (v.y - center.y) * scale
  }
  return probe
}

function terrainBodies(s: Platform, run: Run) {
  const platform = s
  // Bound the room's half-spaces to keep the solver's broad phase well-scaled.
  if (s.w > 1e6 || s.h > 1e6) {
    const x = Math.max(-2048, s.x), y = Math.max(-2048, s.y)
    s = { x, y, w: Math.min(run.level.width + 2048, s.x + s.w) - x, h: Math.min(run.level.floor + 2048, s.y + s.h) - y }
  }
  return convexParts(s).map(piece => {
    const vertices = piece.map(([x, y]) => ({ x, y })), position = Vertices.centre(vertices)
    const body = Body.create({ ...material, isStatic: true, vertices, position })
    // Matter pairs take the lower friction of two bodies, so a slick piece slides anything on it.
    // Making a body static resets its friction to 1, so this is set after creation.
    if (s.frictionless) { body.friction = 0; body.frictionStatic = 0; slickBodies.add(body) }
    platformOf.set(body, platform)
    return body
  })
}

function makeProp(b: Prop) {
  const r = propHeight(b) / 2, options = { ...material, density: (b.kind === 'box' ? .002 : .001) * propWeightScale(b), sleepThreshold: 45 }
  const body = b.kind === 'box' ? Bodies.rectangle(b.x, b.y - r, propWidth(b), propHeight(b), options)
    // Circumscribe the same visible circle as player contacts, within .15 units.
    : Body.create({ ...options, friction: 0, position: { x: b.x, y: b.y - r },
      vertices: ballHull(b.size, (b.waterImmersion ?? 0) > 0).map(([x, y]) => ({ x, y })) })
  Body.setInertia(body, b.kind === 'box' ? body.mass * (propWidth(b) ** 2 + propHeight(b) ** 2) / 12 : Infinity)
  if (b.kind === 'box') Body.setAngle(body, b.angle)
  else registerRoundBody(body)
  return body
}

/** Change static beam bodies only when power changes; retain ordinary sleeping contacts. */
function syncForceFieldBodies(run: Run, world: PropWorld) {
  let changed = false
  for (const field of run.forceFields) {
    if (field.definition.mode !== 'objects') continue
    const body = world.fields.get(field)
    if (field.active && !body) {
      const { x, y, w, h } = field.platform
      const beam = Bodies.rectangle(x + w / 2, y + h / 2, w, h, { ...material, isStatic: true })
      machineBodies.add(beam)
      world.fields.set(field, beam); Composite.add(world.engine.world, beam); changed = true
    } else if (!field.active && body) {
      Composite.remove(world.engine.world, body); world.fields.delete(field); changed = true
    }
  }
  if (changed) for (const body of world.bodies.values()) Sleeping.set(body, false)
}

function worldFor(run: Run) {
  const cached = worlds.get(run)
  if (cached) return cached
  const engine = Engine.create({ enableSleeping: true, positionIterations: 24, velocityIterations: 16 })
  engine.gravity.y = 1; engine.gravity.scale = TUNING.gravity / 1e6
  const terrain = run.terrain.flatMap(s => terrainBodies(s, run))
  const mechanisms = run.mechanisms.map(m => Bodies.rectangle(m.x + m.definition.w / 2, m.y + m.definition.h / 2, m.definition.w, m.definition.h, { ...material, isStatic: true }))
  for (const body of mechanisms) machineBodies.add(body)
  const bodies = new Map(run.props.map(b => { b.waterImmersion = propWaterStrength(run.gravityField, b); const body = makeProp(b); propOf.set(body, b); return [b, body] as const }))
  Composite.add(engine.world, [...terrain, ...mechanisms, ...bodies.values(),
    ...[...bodies].flatMap(([prop, body]) => prop.floatSwitch ? [floatSwitchConstraint(body, prop.floatSwitch)] : [])])
  const world: PropWorld = { impacts: [], strikes: new Map(), engine, terrain, mechanisms, bodies, fields: new Map(), gravity: new Map(), floatDrag: new Map(), waterStrength: new Map(), floatQuiet: new Map(), driven: new Set() }; worlds.set(run, world)
  syncForceFieldBodies(run, world)
  // Every new contact a prop makes is noted for its sound. One between weightless props, or with terrain, also
  // rebounds if it closes fast enough (applied after the solve: Matter's own restitution reaches a box's two-cornered
  // contact only weakly). Every body keeps restitution 0.
  const strike = (body: Matter.Body, other: Matter.Body, speed: number) => {
    const prop = propOf.get(body)
    if (!prop || (world.strikes.get(prop)?.speed ?? 0) >= speed) return
    world.strikes.set(prop, { speed, platform: platformOf.get(other), prop: propOf.get(other), machine: machineBodies.has(other) })
  }
  Events.on(engine, 'collisionStart', ({ pairs }) => {
    for (const pair of pairs) {
      const a = pair.collision.parentA, b = pair.collision.parentB
      const supports = pair.collision.supports.filter(Boolean)
      if (pair.isSensor || !propOf.has(a) && !propOf.has(b) || !supports.length) continue
      const x = supports.reduce((sum, point) => sum + point.x, 0) / supports.length, y = supports.reduce((sum, point) => sum + point.y, 0) / supports.length
      // A contact just begun is closing; turn the normal so that closing counts negative along it.
      const speed = normalSpeed(a, b, pair.collision.normal.x, pair.collision.normal.y, x, y), sign = speed > 0 ? -1 : 1
      const nx = pair.collision.normal.x * sign, ny = pair.collision.normal.y * sign, closing = Math.abs(speed)
      // Two props meeting make one knock, the faster one's, in the other's material.
      if (!propOf.has(a) || !propOf.has(b)) { strike(a, b, closing * 60); strike(b, a, closing * 60) }
      else if (Body.getSpeed(a) >= Body.getSpeed(b)) strike(a, b, closing * 60)
      else strike(b, a, closing * 60)
      if ([a, b].some(body => propOf.has(body) && !weightlessProp(world, body))) continue
      const bounce = Math.max(...[a, b].map(body => propOf.has(body) ? WEIGHTLESS_BOUNCE[propOf.get(body)!.kind === 'ball' ? 'ball' : 'box'] : 0))
      if (bounce && closing * 60 > WEIGHTLESS_STICK) world.impacts.push({ a, b, nx, ny, x, y, closing, bounce })
    }
  })
  // Adjust field gravity and water resistance after Matter's sleeping decision,
  // before collision detection/solving. A persistent applied force would wake
  // every resting field prop forever, even when pinned against a ceiling.
  Events.on(engine, 'beforeSolve', () => {
    if (run.gravityField.strips.length) for (const body of bodies.values()) {
      if (body.isSleeping) continue
      const seconds = engine.timing.lastDelta * body.timeScale / 1000
      const previous = (body as Matter.Body & { positionPrev: Matter.Vector }).positionPrev
      const water = world.waterStrength.get(body) ?? 0
      const dx = (body.position.x - previous.x) * (Math.exp(-TUNING.waterPropDrag * water * seconds) - 1) + (sideGravity.get(body) ?? 0) * seconds ** 2
      let dy = ((world.gravity.get(body) ?? TUNING.gravity) - TUNING.gravity) * seconds ** 2
      dy += (body.position.y + dy - previous.y) * (Math.exp(-Math.max(world.floatDrag.get(body) ?? 0, TUNING.waterPropDrag * water) * seconds) - 1)
      if (water) Body.setAngularVelocity(body, Body.getAngularVelocity(body) * Math.exp(-TUNING.waterSpinDrag * water * seconds))
      if (!dx && !dy) continue
      Body.translate(body, { x: dx, y: dy })
      // Translate the integrated position, preserving its pre-step position.
      previous.x -= dx; previous.y -= dy; body.velocity.x += dx; body.velocity.y += dy
      Bounds.update(body.bounds, body.vertices, body.velocity)
    }
    for (const [prop, body] of bodies) if (prop.floatSwitch) constrainFloatSwitch(body, prop.floatSwitch)
    // Speed-based waking cannot propagate a gentle shove into a sleeping chain:
    // the first body is stopped by its sleeping neighbor before gaining speed.
    // Wake the connected prop contacts after integration and before solving.
    engine.velocityIterations = 16
    if (!world.driven.size) return
    const queue = [...world.driven], reached = new Set(world.driven), props = [...bodies.values()]
    for (let i = 0; i < queue.length; i++) {
      // Integration has already lowered an awake body by this step's gravity
      // while a sleeping neighbor stayed put. Reach across that sag, or a box
      // resting on a pushed box is never found: no contact, no friction, and
      // the support slides out from under it (#106).
      const body = queue[i], seconds = engine.timing.lastDelta * body.timeScale / 1000
      const probe = contactProbe(body, .001 + 2 * Math.abs(world.gravity.get(body) ?? TUNING.gravity) * seconds ** 2)
      for (const hit of roundQuery(probe, props.filter(b => !reached.has(b)))) {
        const other = hit.parentA === body ? hit.parentB : hit.parentA
        reached.add(other); queue.push(other)
        if (other.isSleeping) Sleeping.set(other, false)
      }
    }
    // Woken chains have coupled constraints. Resolve their transmitted load
    // tightly enough that a blocked chain does not retain velocity into a wall.
    if (queue.length > 1) engine.velocityIterations = 32
  })
  return world
}

/**
 * A pushed crate travels partly by the push force's own displacement within the
 * step, which Matter's overlap-based friction never passes on. A crate resting
 * on it fell behind about 0.03 units a step and crept off the back into the
 * pusher's head and arms (#106). Carry each crate resting on a pushed prop, or
 * on one being carried, by that prop's actual travel, as static friction would, whenever the slip is
 * within what the crate's weight can hold over the step. A harder shove slides
 * it, still dragged by sliding friction. Piles are carried from the bottom up.
 */
function carryStackedBoxes(world: PropWorld, before: ReadonlyMap<Matter.Body, number>, dt: number) {
  const props = new Map([...world.bodies].map(([prop, body]) => [body, prop] as const))
  const supports = new Map<Matter.Body, Matter.Body[]>()
  for (const pair of world.engine.pairs.list) {
    if (!pair.isActive || pair.isSensor || Math.abs(pair.collision.normal.y) < .7) continue
    const a = pair.collision.parentA, b = pair.collision.parentB
    if (!props.has(a) || !props.has(b)) continue
    const [upper, lower] = a.position.y < b.position.y ? [a, b] : [b, a]
    // A ball on a moving support rolls rather than riding it.
    if (props.get(upper)!.kind === 'box') supports.set(upper, [...supports.get(upper) ?? [], lower])
  }
  const travel = (body: Matter.Body) => body.position.x - (before.get(body) ?? body.position.x)
  // Only crates riding a pushed prop, or riding one that is itself carried; collisions
  // and settling elsewhere keep Matter's own contact response.
  const moving = new Set(world.driven)
  for (const [upper, lowers] of [...supports].sort(([a], [b]) => b.position.y - a.position.y)) {
    if (!lowers.some(lower => moving.has(lower))) continue
    // Only a support that is really travelling (a push moves a crate 0.05 or
    // more a step) carries anything. A rider's load also drives a crate, and
    // its jostle must not nudge a crate someone is hanging from.
    const support = lowers.reduce((sum, lower) => sum + travel(lower), 0) / lowers.length
    if (Math.abs(support) < .01) continue
    const slip = support - travel(upper)
    const weight = Math.max(0, world.gravity.get(upper) ?? TUNING.gravity) * dt * dt
    if (Math.abs(slip) < 1e-9) continue
    // Static friction holds the whole slip; past that, sliding friction still drags.
    const carry = Math.abs(slip) <= material.frictionStatic * weight ? slip : Math.sign(slip) * material.friction * weight
    Body.translate(upper, { x: carry, y: 0 })
    if (upper.isSleeping) Sleeping.set(upper, false)
    moving.add(upper)
  }
}

/** How fast `a` and `b` separate along (nx, ny) at the point (x, y), counting spin (Matter's velocity units). */
function normalSpeed(a: Matter.Body, b: Matter.Body, nx: number, ny: number, x: number, y: number) {
  const point = (body: Matter.Body) => {
    const v = Body.getVelocity(body), w = Body.getAngularVelocity(body)
    return [v.x - (y - body.position.y) * w, v.y + (x - body.position.x) * w]
  }
  const [ax, ay] = point(a), [bx, by] = point(b)
  return (bx - ax) * nx + (by - ay) * ny
}
/** Send each weightless contact begun this step back at its share of the speed it closed at. */
function reboundImpacts(world: PropWorld) {
  for (const { a, b, nx, ny, x, y, closing, bounce } of world.impacts) {
    const wanted = bounce * closing, now = normalSpeed(a, b, nx, ny, x, y)
    if (now >= wanted) continue
    const ra = (x - a.position.x) * ny - (y - a.position.y) * nx, rb = (x - b.position.x) * ny - (y - b.position.y) * nx
    const effective = a.inverseMass + b.inverseMass + ra * ra * a.inverseInertia + rb * rb * b.inverseInertia
    if (!effective) continue
    const impulse = (wanted - now) / effective
    for (const [body, sign, r] of [[a, -1, ra], [b, 1, rb]] as const) {
      if (body.isStatic || !body.inverseMass) continue
      const v = Body.getVelocity(body)
      Sleeping.set(body, false)
      Body.setVelocity(body, { x: v.x + sign * nx * impulse * body.inverseMass, y: v.y + sign * ny * impulse * body.inverseMass })
      Body.setAngularVelocity(body, Body.getAngularVelocity(body) + sign * r * impulse * body.inverseInertia)
    }
  }
  world.impacts.length = 0
}

/** Repair placed/imported overlaps before the first rendered frame, without
 * advancing the clock, moving the player, or letting props fall in the editor. */
export function prepareProps(run: Run) {
  if (!run.props.length) return
  const world = worldFor(run), solids = [...world.terrain, ...world.mechanisms, ...world.fields.values()]
  for (const [prop, body] of world.bodies) {
    if (prop.floatSwitch) continue
    for (let pass = 0; pass < 32; pass++) {
      const hits = Query.collides(body, solids)
      const hit = hits.sort((a, b) => a.depth - b.depth)[0]
      if (!hit || hit.depth < 1e-7) break
      const sign = hit.bodyA === body ? 1 : -1
      let x = hit.normal.x * sign * (hit.depth + .0001), y = hit.normal.y * sign * (hit.depth + .0001)
      // Preserve authored horizontal placement when a corner clips its support.
      if (hit.normal.y * sign < -.2) { y = -(hit.depth + .0001) / Math.abs(hit.normal.y); x = 0 }
      Body.translate(body, { x, y })
    }
    prop.x = body.position.x; prop.y = body.position.y + propHeight(prop) / 2
  }
}

/** Equipment keeps the same physical identity through pickup and drop. */
export function setPropCarried(run: Run, prop: Prop, carried: boolean) {
  const world = worlds.get(run)
  if (carried) {
    const index = run.props.indexOf(prop)
    if (index >= 0) run.props.splice(index, 1)
    const body = world?.bodies.get(prop)
    if (body) { Composite.remove(world!.engine.world, body); world!.bodies.delete(prop) }
  } else {
    if (!run.props.includes(prop)) run.props.push(prop)
    if (world && !world.bodies.has(prop)) {
      const body = makeProp(prop)
      propOf.set(body, prop)
      Body.setVelocity(body, { x: prop.vx / 60, y: prop.vy / 60 })
      Body.setAngularVelocity(body, prop.angularVelocity / 60)
      world.bodies.set(prop, body); Composite.add(world.engine.world, body)
    }
  }
}

/** Weightless push-offs from loose props this tick (Player.contacts `kick`, model.ts pushOff): the player was given the
 * whole change of velocity as if the prop were fixed. Momentum splits it by mass, so the prop goes the other way and a
 * light prop gives the player less. Applied once per tick, before the prop substeps. */
export function reactToPushOffs(run: Run) {
  const contacts = run.player.contacts?.body
  if (!contacts?.some(c => c.kick)) return
  const world = worldFor(run)
  for (const contact of contacts) {
    const b = contact.collider.prop, body = b && world.bodies.get(b), kick = contact.kick
    if (!kick) continue
    delete contact.kick
    if (!b || !body) continue
    const share = PLAYER_MASS / (PLAYER_MASS + body.mass)
    if (contact.riding) {
      // A landing: the player stopped against the prop and now rides it, so the pair moves on at the speed momentum
      // gives them. The prop takes the player's share of how fast the body was closing on it (`kick` is the absolute
      // speed the landing stopped, along the contact's normal); a prop already drifting away takes less.
      const [nx, ny] = contact.normal, closing = Math.max(0, kick[0] * nx + kick[1] * ny + b.vx * nx + b.vy * ny)
      b.vx -= nx * closing * share; b.vy -= ny * closing * share
    } else {
      // A push-off: the player was given the whole change as if the prop were fixed. The prop takes the player's share
      // of it the other way, and the player gives that share back.
      b.vx -= kick[0] * share; b.vy -= kick[1] * share
      run.player.vx -= kick[0] * share; run.player.vy -= kick[1] * share
    }
  }
}

/** A finite impulse at the center of mass; the normal solver owns the result. */
export function repulseProp(run: Run, prop: Prop, direction: Vec) {
  const body = worldFor(run).bodies.get(prop)
  if (!body) return
  Sleeping.set(body, false)
  const delta = Math.min(1000, 3600 / body.mass)
  prop.vx = Math.max(-1000, Math.min(1000, prop.vx + direction[0] * delta))
  prop.vy = Math.max(-1000, Math.min(1000, prop.vy + direction[1] * delta))
  Body.setVelocity(body, { x: prop.vx / 60, y: prop.vy / 60 })
}

/** Index of the first box in solidColliders: terrain, mechanisms and a parked
 * bus come first. A grip names its support by this index, so a held box found
 * at the wrong offset loses its exclusion from the pull-up's own separation. */
export function firstPropCollider(run: Pick<Run, 'terrain' | 'mechanisms' | 'level'>) {
  return run.terrain.length + run.mechanisms.length + (run.level.goal?.kind === 'bus' ? 1 : 0)
}

/** Rigid corners, angular momentum and Coulomb contact friction are resolved
 * together for terrain, moving platforms, balls and boxes. */
/** The contacts each prop began over the last run step's substeps (PropStrike); none before the first. */
export const propStrikes = (run: Run): ReadonlyMap<Prop, PropStrike> | undefined => worlds.get(run)?.strikes
/** Forget the last run step's strikes before its substeps begin (challenge.ts). */
export const clearPropStrikes = (run: Run) => worlds.get(run)?.strikes.clear()

export function stepPropPhysics(run: Run, playerContact: PlayerContacts, dt: number, powered = !powerOut(run)) {
  const world = worldFor(run), push = playerContact.push
  syncForceFieldBodies(run, world)
  const surface = run.waterSurface?.enabled === false ? undefined : run.waterSurface
  const barriers = [...run.terrain, ...run.mechanisms.map(mechanismShape)]
  const objectFields = forceFieldPlatforms(run.forceFields, 'objects')
  const driven = world.driven
  driven.clear()
  const robots = run.robots.map(lazyRobotHulls)
  const robotProbes = run.robots.filter(robot => powered && !run.gadgets.disabled.has(robot) && robotDrive(robot)).map(robot => ({ robot,
    probe: lazyRobotHulls({ ...robot, x: robot.x + robot.facing * 3 }) }))
  run.mechanisms.forEach((m, i) => {
    if (Math.hypot(world.mechanisms[i].position.x - m.x - m.definition.w / 2, world.mechanisms[i].position.y - m.y - m.definition.h / 2) > 1e-7) {
      // Moving a static support must also wake its sleeping passengers.
      for (const body of world.bodies.values()) Sleeping.set(body, false)
      Body.setPosition(world.mechanisms[i], { x: m.x + m.definition.w / 2, y: m.y + m.definition.h / 2 })
    }
  })
  for (const [b, body] of world.bodies) {
    const velocity = Body.getVelocity(body), angle = b.kind === 'box' ? b.angle : 0
    const moved = Math.hypot(body.position.x - b.x, body.position.y - b.y + propHeight(b) / 2) > 1e-7 || Math.abs(body.angle - angle) > 1e-7
    const accelerated = Math.abs(velocity.x * 60 - b.vx) + Math.abs(velocity.y * 60 - b.vy) > 1e-5
    if (moved) { Body.setPosition(body, { x: b.x, y: b.y - propHeight(b) / 2 }); Body.setAngle(body, angle) }
    if (moved || accelerated) Sleeping.set(body, false)
    const gravity = propGravity(run.gravityField, b), side = propSideGravity(run.gravityField, b)
    if (Math.abs(gravity - (world.gravity.get(body) ?? TUNING.gravity)) > 1e-7 || Math.abs(side - (sideGravity.get(body) ?? 0)) > 1e-7) Sleeping.set(body, false)
    world.gravity.set(body, gravity)
    if (side) sideGravity.set(body, side); else sideGravity.delete(body)
    b.gravity = gravity
    world.floatDrag.set(body, propFloatDrag(run.gravityField, b))
    world.waterStrength.set(body, propWaterStrength(run.gravityField, b))
    b.waterImmersion = world.waterStrength.get(body)
    if (whollyWeightless(run, b, b.waterImmersion ?? 0)) weightlessBodies.add(body); else weightlessBodies.delete(body)
    if (weightlessProp(world, body)) {
      // Without weight a prop feels the same air as the player (TUNING.zeroGravityDrag and zeroGravityAirDrag): a struck
      // prop slows over a few seconds instead of sailing on forever. With no pull at all a slow drift settles as the
      // player's does (zeroGravityRestDrag below zeroGravityRestSpeed), so it comes to rest rather than creeping on for half
      // a minute; a faint pull still draws it on.
      const drift = Math.hypot(b.vx, b.vy), pulled = Math.hypot(gravity, side) > 1e-6
      const settle = pulled ? 0 : TUNING.zeroGravityRestDrag * Math.max(0, 1 - drift / TUNING.zeroGravityRestSpeed)
      const keep = Math.exp(-(TUNING.zeroGravityDrag + TUNING.zeroGravityAirDrag * drift + settle) * dt)
      b.vx *= keep; b.vy *= keep; b.angularVelocity *= keep
    }
    const sides = b.kind === 'ball' && b.size <= 60 && b.waterImmersion! > 0 ? 32 : 64
    if (b.kind === 'ball' && body.vertices.length !== sides) {
      const mass = body.mass
      Body.setVertices(body, ballHull(b.size, b.waterImmersion! > 0).map(([x, y]) => ({ x: body.position.x + x, y: body.position.y + y })))
      Body.setMass(body, mass); Body.setInertia(body, Infinity)
    }
    // Motors push only at an actual forward contact, using the same bounded
    // forces as the player. A charge has a faster target, never a velocity reset.
    for (const { robot, probe } of robotProbes) {
      if (!nearRobot(body, probe.robot)) continue
      const touching = probe.hulls().some(hull => {
        if (!Bounds.overlaps(body.bounds, hull.bounds)) return false
        const hit = Collision.collides(body, hull)
        const point = hit?.supports[0]
        return hit && point && hit.normal.x * (hit.bodyA === body ? 1 : -1) * robot.facing > .2
          && !lineBlocked([robot.x, robot.y - 23], [point.x, point.y], barriers)
      })
      if (!touching) continue
      driven.add(body); Sleeping.set(body, false)
      const target = robot.facing * (robot.phase === 'charge' ? (b.kind === 'ball' ? 500 : 280) : 90)
      const maximum = b.kind === 'ball' ? 3800 : 1900, response = b.kind === 'ball' ? 70 : 35
      const acceleration = Math.max(-maximum, Math.min(maximum, (target - b.vx) * response))
      Body.applyForce(body, body.position, { x: body.mass * acceleration / propWeightScale(b) / 1e6, y: 0 })
    }
    const contact = playerContact.body.find(c => c.collider.prop === b)
    const braced = push && playerContact.support?.collider.prop === b && push.collider.prop !== b
    if (push?.collider.prop === b && !push.passive || braced || contact) {
      driven.add(body)
      Sleeping.set(body, false)
    }
    if (contact?.impactSpeed) {
      // A free-flight bump exchanges normal momentum; an off-center box hit
      // also receives angular momentum. The controlled player supplies recoil.
      const [nx, ny] = contact.normal, [x, y] = contact.point
      const rx = x - body.position.x, ry = y - body.position.y
      const lever = rx * ny - ry * nx
      // Contacts are shared by solver substeps. Recompute the remaining closing
      // speed so a resolved impact cannot add the original impulse again.
      const closing = Math.max(0, -(nx * (run.player.vx - b.vx + b.angularVelocity * ry)
        + ny * (run.player.vy - b.vy - b.angularVelocity * rx)))
      const impulse = closing / (1 / PLAYER_MASS + body.inverseMass + lever * lever * body.inverseInertia)
      b.vx -= nx * impulse * body.inverseMass; b.vy -= ny * impulse * body.inverseMass
      b.angularVelocity -= lever * impulse * body.inverseInertia
      run.player.vx += nx * impulse / PLAYER_MASS; run.player.vy += ny * impulse / PLAYER_MASS
    }
    const lowSwimPush = push?.lowSwimming
    if (push?.collider.prop === b && (!push.swimming || lowSwimPush) && !push.passive) {
      // Small floor props retain a useful hand push through the stand/swim
      // transition. Water lowers the pace; weight still limits acceleration.
      // A crate dragging on ordinary ground takes a walking shove. One sliding on ice offers almost nothing to push
      // against, so it goes at the pace the pusher asks for, gathering speed only as fast as the pusher's legs can
      // speed up a body that heavy: the pusher's own acceleration on its footing (a run's on grippy ground, the ice's
      // friction on ice) shared between pusher and crate by mass. Off grippy footing that is a brisk run-up; on ice
      // the pair gathers speed slowly, as a curler and stone do.
      const sliding = b.kind === 'box' && slickProps.has(b) && !lowSwimPush
      const footing = playerContact.support?.platform
      const legs = footing?.frictionless ? surfaceFriction(footing).sliding * TUNING.gravity : TUNING.acceleration
      const pace = lowSwimPush ? 54 : b.kind === 'ball' ? ballPushPace(run.player) : sliding ? TUNING.runSpeed : 90
      const target = push.direction * push.effort * pace
      const maximum = Math.min(b.kind === 'ball' ? 3800 : 1900,
        sliding ? legs * PLAYER_MASS / (PLAYER_MASS + body.mass / propWeightScale(b)) : Infinity)
      // Keep a ball's push force when a load resists it, despite its lower
      // walking-speed target. A loaded chain must not stall below that target.
      const response = b.kind === 'ball' ? 70 : 35
      // Palms can shove but cannot pull a faster prop back. In particular,
      // gravity must be free to roll a ball ahead of its downhill pusher.
      const acceleration = b.kind === 'ball' || lowSwimPush
        ? push.direction * Math.max(0, Math.min(maximum, (target - b.vx) * push.direction * response))
        : Math.max(-maximum, Math.min(maximum, (target - b.vx) * response))
      const point = lowSwimPush && b.kind === 'ball' && contact ? { x: contact.point[0], y: contact.point[1] } : body.position
      const reach = lowSwimPush ? (push.reach ?? 1) * Math.min(1, (run.player.pushRig?.amount ?? 0) + dt / .14) : 1
      Body.applyForce(body, point, { x: body.mass * acceleration * reach / propWeightScale(b) / 1e6, y: 0 })
      // A crouched pusher's ball can still be rolling at the standing pace. It carries no load from the hands
      // then, so it settles as an unloaded ball does: dropping into a crouch keeps the palms on the ball
      // while it slows to the crouch pace, rather than watching it coast out of reach. The standing pace is
      // left alone: a ball rolling past it is passive and already settles (playerContacts.ts).
      if (b.kind === 'ball' && pace < 90 && !lowSwimPush && gravity !== 0 && b.grounded && (b.vx - target) * push.direction > 0)
        b.vx = approach(b.vx, target, 65 * dt)
    } else if (b.kind === 'ball' && gravity !== 0 && b.grounded && !slickProps.has(b) && !driven.has(body)) {
      // Settling drag is for an unloaded ball. Applying it during a body load
      // or braced shove cancels the player's force on large balls every step,
      // pinning the player beside walls (especially over a pressure plate).
      const onPlate = run.level.triggers.some(t => {
        if (t.mode === 'coins' || t.facing) return false
        const position = pressurePlatePosition(t, run.mechanisms)
        return propLoadsPlate(b, position.x, position.y, t.w, t.ceiling)
      })
      b.vx = approach(b.vx, 0, (onPlate ? 350 : 65) * dt)
    }
    if (braced) {
      // A shove needs footing. When that footing is loose, the opposite force
      // goes into it rather than treating the player's feet as a fixed anchor.
      // Bound a crate's reaction by the player's mass. Scaling its torque up
      // with a large support can jack a tightly packed stack upward. Balls
      // retain their existing rolling response and have no angular motor.
      const target = -push.direction * push.effort * 90
      const acceleration = Math.max(-900, Math.min(900, (target - b.vx) * 20))
      const supportMass = body.mass / propWeightScale(b)
      const mass = b.kind === 'box' ? Math.min(PLAYER_MASS, supportMass) : supportMass
      Body.applyForce(body, { x: run.player.x, y: run.player.y }, { x: mass * acceleration / 1e6, y: 0 })
    }
    if (contact && (push?.collider.prop !== b || push.swimming && !lowSwimPush)) {
      // The player is a controlled body, but its normal load still belongs in
      // the prop solver. Otherwise an airborne body wedged beside a ball can
      // never separate it from a wall and keeps falling against a fixed sphere.
      const force = PLAYER_MASS * contact.load / 1e6
      // A support carries the rider during every solver substep. Its load must
      // follow that live position; reusing the frame-start point invents torque
      // as a centered rider drifts with a floating box.
      const point = playerContact.support?.collider.prop === b ? run.player : { x: contact.point[0], y: contact.point[1] }
      Body.applyForce(body, point, { x: -contact.normal[0] * force, y: -contact.normal[1] * force })
    }
    const water = world.waterStrength.get(body) ?? 0, floatDrag = world.floatDrag.get(body) ?? 0
    const rider = playerContact.support?.collider.prop === b
    const interacting = !!push && (push.collider.prop === b || braced)
      || !!contact && (!rider || (contact.impactSpeed ?? 0) > 2)
      || driven.has(body) && !rider && !contact
    const resting = !b.grounded && water > .1 && water < .9 && floatDrag > 0
      && Math.hypot(b.vx, b.vy) < 12 && Math.abs(b.angularVelocity) < .03 && !interacting
    b.waterBob = advanceWaterBob(b.waterBob, dt, resting, b.x)
    const bob = water ? waterBobAcceleration(b.waterBob, floatDrag) : 0
    const waveIndex = surface?.propIndex.get(b)
    const floating = !b.grounded && water > .1 && water < .9 && floatDrag > 0
    const stiffness = Math.min(100, floatDrag ** 2 / 4)
    const wave = floating && waveIndex !== undefined ? Math.max(-100, Math.min(100, surface!.propHeight[waveIndex] * stiffness * 1.35)) : 0
    if (bob || wave) {
      // Use real integration and contact transport, including a planted rider.
      // The blend changes force only; incoming impacts and motion remain intact.
      world.gravity.set(body, gravity + bob + wave); b.gravity = gravity + bob + wave
      Sleeping.set(body, false)
    }
    if (b.kind === 'box' && waveIndex !== undefined && surface!.propRock[waveIndex]) {
      // Opposing forces rock the real hull without adding net lift or solver
      // iterations. A restoring force returns it to its pre-ripple attitude;
      // existing spin resistance supplies damping, without an angle reset.
      const tilt = b.angle - surface!.propRestAngle[waveIndex], slope = surface!.propSlope[waveIndex]
      if (!floating || !slope && Math.abs(tilt) < .0003 && Math.abs(b.angularVelocity) < .001) surface!.propRock[waveIndex] = 0
      else {
        const acceleration = Math.max(-27, Math.min(27, (slope - tilt * 1.4) * b.size * stiffness * .16))
        const force = body.mass * acceleration / 1e6, lever = b.size * .3
        Body.applyForce(body, { x: body.position.x - lever, y: body.position.y }, { x: 0, y: -force })
        Body.applyForce(body, { x: body.position.x + lever, y: body.position.y }, { x: 0, y: force })
        Sleeping.set(body, false)
      }
    }
    Body.setVelocity(body, { x: b.vx / 60, y: Math.max(-1000, Math.min(1000, b.vy)) / 60 })
    if (b.kind === 'box' && Math.abs(Body.getAngularVelocity(body) * 60 - b.angularVelocity) > 1e-5) Body.setAngularVelocity(body, b.angularVelocity / 60)
  }
  const before = new Map([...world.bodies.values()].map(body => [body, body.position.x] as const))
  Engine.update(world.engine, dt * 1000)
  reboundImpacts(world)
  carryStackedBoxes(world, before, dt)
  // The synchronous correction stage owns all hull edits from here through
  // the final contact query. Track each write instead of rescanning vertices.
  const solids = [...world.terrain, ...world.mechanisms, ...world.fields.values(), ...world.bodies.values()]
  const queries = new CollisionQueries(true, solids)
  const p = run.player, height = p.crouching ? TUNING.crouchHeight : TUNING.height
  const boxes = run.props.filter(b => b.kind === 'box' && !b.gadget)
  const heldBy = (actor: Run['player']) => {
    const grip = actor.hang ?? (actor.mantle?.step ? null : actor.mantle)
    return grip ? boxes[grip.platform! - firstPropCollider(run)] : undefined
  }
  let heldBox = heldBy(p)
  const robotGrips = new Map(robots.map(({ robot }) => [robot, robot.actor && heldBy(robot.actor)]))
  const shapeCache = new Map<Matter.Body, { x: number; y: number; angle: number; shape: Platform }>()
  const shapeFor = (prop: Prop, body: Matter.Body) => {
    const cached = shapeCache.get(body)
    if (cached && Object.is(cached.x, body.position.x) && Object.is(cached.y, body.position.y) && Object.is(cached.angle, body.angle)) return cached.shape
    const moved = { ...prop, x: body.position.x, y: body.position.y + propHeight(prop) / 2, angle: body.angle }
    const shape = prop.kind === 'box' ? boxShape(moved) : ballShape(moved)
    shapeCache.set(body, { x: body.position.x, y: body.position.y, angle: body.angle, shape })
    return shape
  }
  const propShapes = (except: Matter.Body, forPlayer = false) => {
    const shapes: Platform[] = []
    for (const [prop, body] of world.bodies) if (body !== except && (!forPlayer || !prop.gadget)) shapes.push(shapeFor(prop, body))
    return shapes
  }
  const transport = (x: number, y: number, source: Matter.Body) => {
    // Contact corrections change props during this solve. Sweep against their
    // current hulls, so separating one contact cannot bury the player in the
    // next prop or bot. The source receives any blocked travel below.
    const contactBody = playerContactBody(p, true)
    const props = propShapes(source, true)
    const terrainOutline = contactBody.outline && p.waterMotion?.underwater
      ? swimmingTerrainOutline(contactBody.outline, p.waterMotion.ceiling) : undefined
    const safe = moveBody([p.x, p.y], [x, y], [...barriers, ...forceFieldPlatforms(run.forceFields), ...props, ...run.robots.flatMap(robotPlatforms)], height, p.inverted ? -1 : 1, playerTurnAngle(p),
      contactBody.outline ? solid => props.includes(solid) ? contactBody.outline : terrainOutline : undefined)
    translatePlayer(p, safe.x - p.x, safe.y - p.y)
  }
  for (const [b, body] of world.bodies) {
    const riding = playerContact.support?.collider.prop === b
    const holding = b === heldBox
    if (!riding && !holding) continue
    const angle = b.kind === 'box' ? body.angle - b.angle : 0, x = p.x - b.x, y = p.y - b.y + propHeight(b) / 2
    transport(body.position.x + x * Math.cos(angle) - y * Math.sin(angle), body.position.y + x * Math.sin(angle) + y * Math.cos(angle), body)
    if (riding && angle) rotateFeet(p, angle)
  }
  // An Rbot standing on a prop rides it, as the player does: without this the crate was pushed out from under its
  // feet and it slid off the back. Its own controller holds a grip it has on one (followPropGrip, repulsorBot.ts).
  for (const { robot } of robots) {
    const actor = robot.actor, b = actor?.contacts?.support?.collider.prop, body = b && world.bodies.get(b)
    if (!actor || !b || !body || !actor.grounded || actor.hang || actor.mantle || actor.climbing) continue
    const angle = b.kind === 'box' ? body.angle - b.angle : 0, x = actor.x - b.x, y = actor.y - b.y + propHeight(b) / 2
    const to: [number, number] = [body.position.x + x * Math.cos(angle) - y * Math.sin(angle), body.position.y + x * Math.sin(angle) + y * Math.cos(angle)]
    if (Math.hypot(to[0] - actor.x, to[1] - actor.y) < 1e-9) continue
    const hull = playerContactBody(actor, true)
    const safe = moveBody([actor.x, actor.y], to, [...barriers, ...objectFields, ...propShapes(body)], hull.height, actor.inverted ? -1 : 1, playerTurnAngle(actor), hull.outline)
    translatePlayer(actor, safe.x - actor.x, safe.y - actor.y)
    if (angle) rotateFeet(actor, angle)
    robot.x = actor.x; robot.y = actor.y
  }
  let playerHull = playerPropHull(p)
  // Props may displace the controlled player only along a clear sweep. Any
  // blocked part of that displacement is resolved back into the prop, in the
  // same iterations as prop/terrain and prop/prop contacts.
  const resolveActor = (body: Matter.Body, hull: Matter.Body, actor: { x: number; y: number }, transportActor: (x: number, y: number) => void) => {
    // Collision.collides performs SAT directly; unlike Query.collides it has no
    // broad phase. Distant 64-sided balls must not enter every correction pass.
    if (!Bounds.overlaps(body.bounds, hull.bounds)) return false
    const hit = Collision.collides(body, hull)
    if (!hit || hit.depth < 1e-7) return false
    const sign = hit.bodyA === hull ? 1 : -1
    const nx = hit.normal.x * sign, ny = hit.normal.y * sign, depth = hit.depth + .00001
    if (actor === p && p.hang && knockFromLedge(p, body, nx, ny)) {
      // The free body has a different outline and root. Recheck contacts on
      // the next solver pass instead of pushing against the old hanging pose.
      heldBox = undefined
      playerHull = playerPropHull(p)
      return true
    }
    const startX = actor.x, startY = actor.y
    let blocked = depth, dx = nx * depth, dy = ny * depth
    for (let pass = 0; pass < 8; pass++) {
      const x = actor.x, y = actor.y
      transportActor(x + dx, y + dy)
      const movedX = actor.x - x, movedY = actor.y - y, separated = movedX * nx + movedY * ny
      blocked -= separated
      if (blocked <= 1e-7 || separated <= 1e-7) break
      // A floor may remove the downward component of a tilted face's push.
      // Finish separating along the available surface before treating the
      // player as pinned and transferring an impulse back to the prop.
      dx = movedX * blocked / separated; dy = movedY * blocked / separated
    }
    Body.translate(hull, { x: actor.x - startX, y: actor.y - startY })
    if (blocked > 1e-7) {
      Sleeping.set(body, false)
      Body.translate(body, { x: -nx * blocked, y: -ny * blocked })
      queries.invalidate(body)
      const point = hit.supports[0]!
      const lever = (point.x - body.position.x) * ny - (point.y - body.position.y) * nx
      const velocity = Body.getVelocity(body), angular = Body.getAngularVelocity(body)
      const into = velocity.x * nx + velocity.y * ny + angular * lever
      if (into > 0) {
        const impulse = into / (body.inverseMass + lever * lever * body.inverseInertia)
        Body.setVelocity(body, { x: velocity.x - nx * impulse * body.inverseMass, y: velocity.y - ny * impulse * body.inverseMass })
        Body.setAngularVelocity(body, angular - lever * impulse * body.inverseInertia)
      }
    }
    return true
  }
  // Recompute normals at joins after the solver's position iterations. A ball
  // reaching the flat floor can have a new contact that the old ramp normal
  // alone cannot separate, even with more iterations of that old contact.
  for (let pass = 0; pass < 32; pass++) {
    let corrected = false
    for (const body of world.bodies.values()) for (const hit of queries.penetrationsNearby(body)) {
      if (hit.depth < .001) continue
      const a = hit.bodyA, b = hit.bodyB, wa = a.isStatic || a.isSleeping ? 0 : a.inverseMass, wb = b.isStatic || b.isSleeping ? 0 : b.inverseMass
      if (!wa && !wb) continue
      const distance = (hit.depth - .0001) / (wa + wb)
      if (wa) { Body.translate(a, { x: hit.normal.x * distance * wa, y: hit.normal.y * distance * wa }); queries.invalidate(a) }
      if (wb) { Body.translate(b, { x: -hit.normal.x * distance * wb, y: -hit.normal.y * distance * wb }); queries.invalidate(b) }
      corrected = true
    }
    for (const [prop, body] of world.bodies) {
      // The authored climb clears its supporting top, just as ledgeObstacles
      // does for terrain. It cannot exert a separating force on its own support.
      if (prop !== heldBox && !prop.gadget) corrected = resolveActor(body, playerHull, p, (x, y) => {
        // Only the held support can carry a grip (above). Other bodies resolve
        // against it, just as a bot does, rather than relocating the anchor.
        if (!p.hang && (!p.mantle || p.mantle.step) && !p.climbing) transport(x, y, body)
      }) || corrected
      for (const entry of robots) {
        const { robot } = entry
        if (prop === robotGrips.get(robot)) continue
        if (!nearRobot(body, robot)) continue
        const hulls = entry.hulls()
        for (const hull of hulls) {
          const moved = resolveActor(body, hull, robot, x => {
            if (!powered || run.gadgets.disabled.has(robot) || robot.deactivated || robot.actor) return // Humanoids use the player controller; the wheeled yielding motor cannot reposition them.
            const props = propShapes(body)
            const oldX = p.x, oldY = p.y
            // The contacted prop can also be under a wheel. Keep it in the
            // support query so yielding does not drive the bot down through it.
            const prop = [...world.bodies].find(([, candidate]) => candidate === body)![0]
            const footing = shapeFor(prop, body)
            moveRobot([...barriers, ...props], robot, x, props, p, footing, forceFieldPlatforms(run.forceFields), objectFields)
            Body.translate(playerHull, { x: p.x - oldX, y: p.y - oldY })
          })
          if (moved) {
            // Contact can change wheel height and tilt as well as position.
            robotHulls(robot).forEach((points, i) => {
              const vertices = points.map(([x, y]) => ({ x, y }))
              Body.setPosition(hulls[i], Vertices.centre(vertices)); Body.setVertices(hulls[i], vertices)
            })
            corrected = true
          }
        }
      }
    }
    for (const [prop, body] of world.bodies) if (prop.floatSwitch) {
      corrected = constrainFloatSwitch(body, prop.floatSwitch) || corrected
      // Even a correction below the arm's convergence tolerance edits its hull.
      queries.invalidate(body)
    }
    if (!corrected) break
  }
  const byBody = new Map([...world.bodies].map(([prop, body]) => [body, prop]))
  const supports = new Map<Matter.Body, Matter.Vector>()
  const contacts: Matter.Collision[] = world.engine.pairs.list.filter((pair: Matter.Pair) => pair.isActive).map((pair: Matter.Pair) => pair.collision)
  for (const body of world.bodies.values()) contacts.push(...queries.collidesNearby(body))
  // Validate sleeping support separately, keeping the solver's original
  // contact ordering and friction normals for awake objects. Sleep can leave
  // inactive cached pairs, so check the current hulls with a small tolerance.
  const liveContacts = contacts.filter(c => !c.bodyA.isSleeping && !c.bodyB.isSleeping)
  // Each sleeping body is checked against every solid, hundreds of terrain pieces among them; nothing moves
  // meanwhile, so their bounds are read once.
  let bounds: Float64Array | undefined
  for (const body of world.bodies.values()) if (body.isSleeping) {
    bounds ??= flatBounds(solids)
    liveContacts.push(...roundQueryNear(contactProbe(body, .01), solids, bounds, body).map(hit => ({ ...hit, bodyA: hit.parentA, bodyB: hit.parentB })))
  }
  const supported = new Set<Matter.Body>()
  for (let pass = 0; pass <= run.props.length; pass++) {
    const count = supported.size
    for (const c of liveContacts) {
      const a = c.bodyA, b = c.bodyB
      const directionA = (world.gravity.get(a) ?? TUNING.gravity) < 0 ? -1 : 1
      const directionB = (world.gravity.get(b) ?? TUNING.gravity) < 0 ? -1 : 1
      if (byBody.has(a) && c.normal.y * directionA < -.3 && (b.isStatic || supported.has(b))) supported.add(a)
      if (byBody.has(b) && c.normal.y * directionB > .3 && (a.isStatic || supported.has(a))) supported.add(b)
    }
    if (supported.size === count) break
  }
  for (const [b, body] of world.bodies) if (!body.isSleeping || !supported.has(body)) { b.grounded = false; slickProps.delete(b) }
  for (let pass = 0; pass <= run.props.length; pass++) {
    let changed = false
    for (const contact of contacts) {
      const a = byBody.get(contact.bodyA), b = byBody.get(contact.bodyB), ny = contact.normal.y
      const directionA = (world.gravity.get(contact.bodyA) ?? TUNING.gravity) < 0 ? -1 : 1
      const directionB = (world.gravity.get(contact.bodyB) ?? TUNING.gravity) < 0 ? -1 : 1
      if (a && ny * directionA < -.3 && (contact.bodyB.isStatic || b?.grounded) && !a.grounded) {
        a.grounded = true; changed = true; supports.set(contact.bodyA, contact.normal)
        if (slickBodies.has(contact.bodyB)) slickProps.add(a); else slickProps.delete(a)
      }
      if (b && ny * directionB > .3 && (contact.bodyA.isStatic || a?.grounded) && !b.grounded) {
        b.grounded = true; changed = true; supports.set(contact.bodyB, { x: -contact.normal.x, y: -ny })
        if (slickBodies.has(contact.bodyA)) slickProps.add(b); else slickProps.delete(b)
      }
    }
    if (!changed) break
  }
  // A prop resting partly on ice and partly on grippy ground is not sliding on ice: the grippy part still drags it.
  for (const contact of contacts) {
    const a = byBody.get(contact.bodyA), b = byBody.get(contact.bodyB), ny = contact.normal.y
    const directionA = (world.gravity.get(contact.bodyA) ?? TUNING.gravity) < 0 ? -1 : 1
    const directionB = (world.gravity.get(contact.bodyB) ?? TUNING.gravity) < 0 ? -1 : 1
    if (a && ny * directionA < -.3 && contact.bodyB.isStatic && !slickBodies.has(contact.bodyB)) slickProps.delete(a)
    if (b && ny * directionB > .3 && contact.bodyA.isStatic && !slickBodies.has(contact.bodyA)) slickProps.delete(b)
  }
  for (const [b, body] of world.bodies) {
    // Low acceleration can look stationary to Matter's speed-only sleep test.
    // A body under gravity may sleep only while a real support carries it.
    const gravity = Math.hypot(world.gravity.get(body) ?? TUNING.gravity, sideGravity.get(body) ?? 0)
    const floating = !b.grounded && (world.floatDrag.get(body) ?? 0) > 0 && gravity < .5 && !driven.has(body)
    const falling = !b.grounded && gravity > 1e-7 && !floating
    // Without weight, sleeping would stop a slow drift dead in mid-air: the air brings it to rest first.
    const drifting = weightlessProp(world, body) && (Body.getSpeed(body) * 60 > WEIGHTLESS_REST_SPEED || Math.abs(Body.getAngularVelocity(body)) * 60 > WEIGHTLESS_REST_SPIN)
    body.sleepThreshold = b.floatSwitch || b.waterBob || drifting ? 0 : falling && gravity < TUNING.gravity * .05 ? 0 : 45
    if (falling && body.isSleeping) Sleeping.set(body, false)
    // A force-balanced float is support without a solid contact. Require quiet
    // motion before sleeping; field changes, impacts and player loads still wake it.
    const quiet = floating && Body.getSpeed(body) * 60 < .05 && Math.abs(Body.getAngularVelocity(body)) * 60 < .001
      ? (world.floatQuiet.get(body) ?? 0) + dt : 0
    world.floatQuiet.set(body, quiet)
    if (quiet >= .5 && !b.waterBob) Sleeping.set(body, true)
    const normal = supports.get(body)
    // On ice, the slick surface's own sliding friction (friction.ts SLICK, as under feet). Matter's contact friction
    // stops a sliding box within a stride at any setting that low, so slick terrain bodies keep none and it is applied
    // here: the speed along the surface loses the coefficient times the load each step, so gravity down a slope
    // gentler than the friction angle never outlasts it, and the prop holds.
    if (normal && slickProps.has(b) && !driven.has(body)) {
      const v = Body.getVelocity(body), tx = -normal.y, ty = normal.x, along = (v.x * tx + v.y * ty) * 60
      const kept = slideOn(along, gravity * Math.abs(normal.y), dt, SLICK)
      if (kept !== along) Body.setVelocity(body, { x: v.x + tx * (kept - along) / 60, y: v.y + ty * (kept - along) / 60 })
    }
    // Static friction holds a settled face on a moderate slope. Checking face
    // alignment keeps corners free to tip; steep slopes keep their momentum.
    if (b.kind === 'box' && normal && !slickProps.has(b) && !driven.has(body) && Math.abs(normal.x) > .02 && Math.abs(normal.x) < .65 * Math.abs(normal.y)
      && Math.abs(Math.sin(2 * (body.angle - Math.atan2(normal.x, -normal.y)))) < .02
      && Body.getSpeed(body) * 60 < 25 && Math.abs(Body.getAngularVelocity(body)) * 60 < .08) Sleeping.set(body, true)
    const oldX = b.x, velocity = Body.getVelocity(body)
    b.x = body.position.x; b.y = body.position.y + propHeight(b) / 2
    b.vx = velocity.x * 60; b.vy = velocity.y * 60
    if (b.kind === 'box') { b.angle = body.angle; b.angularVelocity = Body.getAngularVelocity(body) * 60 }
    else b.angle += (b.x - oldX) / (propHeight(b) / 2)
  }
  // A solver's sub-pixel resting tilt must not turn a flat box top into a slope.
  // Square only settled faces with two flat supports, without disturbing tilted
  // boxes, motion, or neighboring bodies. Keep Matter and player geometry equal.
  let resting: Platform[] | undefined
  const firstProp = barriers.length + objectFields.length
  for (const [b, body] of world.bodies) {
    if (b.kind !== 'box' || b.gadget || !b.grounded || Math.hypot(b.vx, b.vy) > .5 || Math.abs(b.angularVelocity) > .005) continue
    const angle = Math.round(b.angle / (Math.PI / 2)) * (Math.PI / 2)
    if (Math.abs(b.angle - angle) > BOX_RESTING_ANGLE_TOLERANCE) continue
    resting ??= [...barriers, ...objectFields, ...run.props.map(propShape)]
    const index = firstProp + run.props.indexOf(b), own = resting[index]
    const y = flatBoxSupport(b, resting, false, own)
    if (y === null || (body.isSleeping && angle === b.angle && y === b.y && y - propHeight(b) / 2 === body.position.y)) continue
    const shape = boxShape({ ...b, angle, y })
    const outline = platformOutline(shape)
    if (resting.some(s => s !== own && shape.x + shape.w > s.x && shape.x < s.x + s.w
      && shape.y + shape.h > s.y && shape.y < s.y + s.h && polygonIntersects(outline, s, .0001))) continue
    b.angle = angle; b.y = y
    Body.setAngle(body, angle); Body.setPosition(body, { x: b.x, y: y - propHeight(b) / 2 })
    // Later crates must see this newly squared support, never its old hull.
    resting[index] = propShape(b)
  }
}

/** A mechanism can slide along a touching prop. Only increasing penetration
 * blocks it, so rounded contacts do not act like the ball's bounding square. */
export function propBlocksMechanism(prop: Prop, before: Platform, after: Platform) {
  // Only increasing penetration at the destination can block the move.
  // A full side length around the center covers even a rotated crate's
  // corners and a ball's circumscribed hull. Keep polygon tests unchanged.
  if (!before.polygon && !before.profile) {
    const y = prop.y - propHeight(prop) / 2
    if (prop.x + prop.size < after.x || prop.x - prop.size > after.x + before.w
      || y + prop.size < after.y || y - prop.size > after.y + before.h) return false
  }
  const body = makeProp(prop)
  const obstacles = before.profile || before.polygon ? convexParts(before).map(piece => {
    const vertices = piece.map(([x, y]) => ({ x, y }))
    return Body.create({ vertices, position: Vertices.centre(vertices) })
  }) : [Bodies.rectangle(before.x + before.w / 2, before.y + before.h / 2, before.w, before.h)]
  return obstacles.some(obstacle => {
    const previous = Collision.collides(body, obstacle)?.depth ?? 0
    Body.translate(obstacle, { x: after.x - before.x, y: after.y - before.y })
    const next = Collision.collides(body, obstacle)?.depth ?? 0
    return next > Math.max(.01, previous + .002)
  })
}

/** Smallest translation satisfying the current fixed contact normals. Solving
 * them together lets a ball roll along its floor instead of oscillating between
 * a floor correction and a nearly vertical platform correction. */
function contactTranslation(body: Matter.Body, hits: Matter.Collision[]) {
  const constraints = hits.map(hit => {
    const sign = hit.bodyA === body ? 1 : -1
    return { x: hit.normal.x * sign, y: hit.normal.y * sign, depth: Math.max(0, hit.depth + .0001) }
  })
  let best: Matter.Vector | null = null, distance = Infinity
  const consider = (x: number, y: number) => {
    const length = x * x + y * y
    if (length < distance && constraints.every(c => x * c.x + y * c.y >= c.depth - 1e-7)) {
      best = { x, y }; distance = length
    }
  }
  for (const [i, a] of constraints.entries()) {
    consider(a.x * a.depth, a.y * a.depth)
    for (const b of constraints.slice(i + 1)) {
      const determinant = a.x * b.y - a.y * b.x
      if (Math.abs(determinant) > 1e-7) consider((a.depth * b.y - a.y * b.depth) / determinant, (a.x * b.depth - a.depth * b.x) / determinant)
    }
  }
  return best
}

/** Try a mechanism step against the same hulls used by prop physics.
 * Nothing is committed until the entire contact chain has room to separate. */
export function planMechanismMotion(run: Run, index: number, next: Platform, passengers: readonly Prop[], riding: boolean, support: Prop | undefined, dt: number, boarding = false) {
  const m = run.mechanisms[index], dx = next.x - m.x, dy = next.y - m.y
  const shapes = run.mechanisms.map((other, i) => i === index ? next : mechanismShape(other))
  const world = worldFor(run)
  syncForceFieldBodies(run, world)
  const playerFixed = [...world.terrain, ...shapes.flatMap(s => terrainBodies(s, run))]
  const fixed = [...playerFixed, ...world.fields.values()]
  const bodies = new Map(run.props.map(prop => {
    const body = makeProp(prop)
    if (passengers.includes(prop)) Body.translate(body, { x: dx, y: dy })
    // Carried objects can be stripped off by an obstacle. Uncarried boxes
    // remain obstructions; balls retain their existing rolling response.
    if (prop.kind !== 'ball' && !passengers.includes(prop)) Body.setStatic(body, true)
    return [prop, body] as const
  }))
  const movable = [...bodies].filter(([, body]) => !body.isStatic)
  const p = run.player, height = p.crouching ? TUNING.crouchHeight : TUNING.height
  const propShapes = () => run.props.filter(prop => prop !== support && !prop.gadget).map(prop => {
    const body = bodies.get(prop)!, moved = { ...prop, x: body.position.x, y: body.position.y + propHeight(prop) / 2 }
    return prop.kind === 'ball' ? ballShape(moved) : boxShape(moved)
  })
  const playerPosition = () => {
    let position = { x: p.x + (riding ? dx : 0), y: boarding ? Math.min(p.y, next.y) : p.y + (riding ? dy : 0) }
    if (support) {
      const body = bodies.get(support)!
      position = { x: p.x + body.position.x - support.x, y: p.y + body.position.y - support.y + propHeight(support) / 2 }
    }
    if (!riding && !boarding && !support) return position
    // Carry is a requested motion, not a rigid attachment. Clip it against
    // obstacles, then check the actual mechanism contact below. A wall can
    // leave the rider behind; a ceiling/platform squeeze must still reject.
    return moveBody([p.x, p.y], [position.x, position.y],
      [...run.terrain, ...shapes.filter((_, i) => i !== index), ...forceFieldPlatforms(run.forceFields), ...propShapes()], height, p.inverted ? -1 : 1, playerTurnAngle(p))
  }
  const vertices = bodyPolygon(p.x, p.y, height, p.inverted ? -1 : 1, playerTurnAngle(p)).map(([x, y]) => ({ x, y }))
  const playerHull = Body.create({ isStatic: true, vertices, position: Vertices.centre(vertices) })
  const playerCenter = { ...playerHull.position }
  const updatePlayer = () => {
    const position = playerPosition()
    Body.setPosition(playerHull, { x: playerCenter.x + position.x - p.x, y: playerCenter.y + position.y - p.y })
  }
  const candidates = new Map(movable.map(([prop, body]) => [body,
    [...fixed, ...[...bodies.values()].filter(other => other !== body), ...(prop === support || prop.gadget ? [] : [playerHull])]]))
  // Limit the ball's contact-driven speed. The lift can shorten its stroke
  // instead of launching a ball when it meets a nearly horizontal tangent.
  const limit = 260 * dt
  for (let pass = 0; pass < 96; pass++) {
    let corrected = false
    updatePlayer()
    for (const [prop, body] of movable) {
      const hits = Query.collides(body, candidates.get(body)!)
      const fixedHits = hits.filter(hit => hit.bodyA.isStatic || hit.bodyB.isStatic)
      if (fixedHits.some(hit => hit.depth > .001)) {
        const shift = contactTranslation(body, fixedHits)
        if (!shift) return null
        Body.translate(body, shift); corrected = true
      }
      for (const hit of Query.collides(body, [...bodies.values()].filter(other => other !== body && !other.isStatic))) {
        if (hit.depth <= .001) continue
        const a = hit.bodyA, b = hit.bodyB, wa = a.isStatic ? 0 : a.inverseMass, wb = b.isStatic ? 0 : b.inverseMass
        const distance = (hit.depth + .0001) / (wa + wb)
        if (wa) Body.translate(a, { x: hit.normal.x * distance * wa, y: hit.normal.y * distance * wa })
        if (wb) Body.translate(b, { x: -hit.normal.x * distance * wb, y: -hit.normal.y * distance * wb })
        corrected = true
      }
      if (Math.hypot(body.position.x - prop.x, body.position.y - prop.y + propHeight(prop) / 2) > limit) return null
    }
    if (!corrected) break
  }
  updatePlayer()
  // Every final hull must fit, including the rider against its own support.
  // An impossible squeeze rejects the trial instead of leaking through a wall.
  for (const [prop, body] of bodies) {
    const obstacles = candidates.get(body) ?? [...fixed, ...[...bodies.values()].filter(other => other !== body), ...(prop === support || prop.gadget ? [] : [playerHull])]
    if (Query.collides(body, obstacles).some(hit => hit.depth > .002)) return null
  }
  if (Query.collides(playerHull, [...playerFixed, ...[...bodies].filter(([prop]) => !prop.gadget).map(([, body]) => body)]).some(hit => hit.depth > .002)) return null
  const position = playerPosition(), barriers = [...run.terrain, ...shapes, ...forceFieldPlatforms(run.forceFields), ...propShapes()]
  const safe = moveBody([p.x, p.y], [position.x, position.y], barriers, height, p.inverted ? -1 : 1, wallFrameAngle(p.wall))
  if (Math.hypot(safe.x - position.x, safe.y - position.y) > .01) return null
  return { player: position, props: movable.map(([prop, body]) => ({ prop, x: body.position.x, y: body.position.y + propHeight(prop) / 2 })) }
}
