import type { Player, Platform } from './model.ts'
import type { ContactWorld, PlayerContacts } from './playerContacts.ts'
import type { Footwork } from './footwork.ts'
import type { Climbing, Ladder, Rope, RopeState } from './climbables.ts'
import type { PushHands } from './propGeometry.ts'
import { polygonPoints } from './geometry.ts'
import { disablePlatformLedges, platformLedgesDisabled } from './terrainLedges.ts'

const platforms = new WeakMap<Platform, Platform>()
const outlines = new WeakMap<object, Platform['polygon']>()
/** Reflection is a coordinate frame for the existing controller, not a second
 * set of movement rules. Static shapes and translated local outlines are cached. */
export function mirrorPlatform(b: Platform): Platform {
  const cached = platforms.get(b)
  if (cached) { if (platformLedgesDisabled(b)) disablePlatformLedges(cached); return cached }
  let polygon: Platform['polygon']
  if (b.polygon || b.profile) {
    const source = (b.polygon ?? b.profile)!
    polygon = b.bezier ? b.polygon!.map(([x, y]) => [x, b.h - y] as const) : outlines.get(source)
    if (!polygon) {
      polygon = polygonPoints({ ...b, x: 0, y: 0 }).map(([x, y]) => [x, b.h - y] as const).reverse()
      outlines.set(source, polygon)
    }
  }
  const reflected: Platform = { ...b, y: -b.y - b.h, ...(polygon ? { polygon } : {}) }
  if (b.bezier) reflected.bezier = b.bezier.map(handle => handle && ({ ...handle,
    ...(handle.in ? { in: [handle.in[0], -handle.in[1]] as const } : {}),
    ...(handle.out ? { out: [handle.out[0], -handle.out[1]] as const } : {}) }))
  delete reflected.profile
  if (platformLedgesDisabled(b)) disablePlatformLedges(reflected)
  platforms.set(b, reflected); platforms.set(reflected, b)
  return reflected
}
export const mirrorPlatforms = (shapes: readonly Platform[]) => shapes.map(mirrorPlatform)
const ladders = new WeakMap<Ladder, Ladder>()
export function mirrorLadder(ladder: Ladder): Ladder {
  const cached = ladders.get(ladder)
  if (cached) return cached
  const reflected = { ...ladder, top: -ladder.bottom, bottom: -ladder.top }
  ladders.set(ladder, reflected); ladders.set(reflected, ladder)
  return reflected
}
const ropeDefinitions = new WeakMap<Rope, Rope>()
function mirrorRope(rope: RopeState) {
  let definition = ropeDefinitions.get(rope.definition)
  if (!definition) {
    definition = { ...rope.definition, y: -rope.definition.y, ...(rope.definition.end ? { end: { ...rope.definition.end, y: -rope.definition.end.y } } : {}) }
    // Live nodes carry the path; the authored rest layout is never mutated.
    delete definition.rest
    ropeDefinitions.set(rope.definition, definition); ropeDefinitions.set(definition, rope.definition)
  }
  rope.definition = definition
  for (const n of rope.nodes) { n.y = -n.y; n.oldY = -n.oldY }
  for (const bend of rope.bends) if (bend) bend[1] = -bend[1]
}
export function mirrorContactWorld(world: ContactWorld): ContactWorld {
  const colliders = world.colliders.map(c => ({ ...c, platform: mirrorPlatform(c.platform),
    ...(c.prop ? { prop: { ...c.prop, y: c.prop.size - c.prop.y, vy: -c.prop.vy, angle: -c.prop.angle, angularVelocity: -c.prop.angularVelocity } } : {}),
    ...(c.robot ? { robot: { ...c.robot, y: -c.robot.y, angle: -c.robot.angle } } : {}) }))
  return { platforms: colliders.map(c => c.platform), colliders, ...(world.ropePlatforms ? { ropePlatforms: mirrorPlatforms(world.ropePlatforms) } : {}) }
}
export function mirrorContacts(contacts: PlayerContacts, world: ContactWorld): PlayerContacts {
  const collider = (id: string) => world.colliders.find(c => c.id === id)!
  const hands = (value: PushHands | null): PushHands | null => value && ({ ...value, slope: -value.slope,
    ...(value.palms ? { palms: value.palms.map(p => ({ ...p, y: -p.y, ny: -p.ny })) as NonNullable<PushHands['palms']> } : {}) })
  const support = contacts.support && collider(contacts.support.collider.id)
  return {
    support: contacts.support && support ? { ...contacts.support, y: -contacts.support.y, angle: -contacts.support.angle, platform: support.platform, collider: support } : null,
    push: contacts.push ? { ...contacts.push, collider: collider(contacts.push.collider.id), hands: hands(contacts.push.hands) } : null,
    body: contacts.body.map(c => ({ ...c, collider: collider(c.collider.id), normal: [c.normal[0], -c.normal[1]], point: [c.point[0], -c.point[1]],
      ...(c.kick ? { kick: [c.kick[0], -c.kick[1]] as [number, number] } : {}) })),
    motion: { ...contacts.motion, y: -contacts.motion.y },
  }
}

/** Involution: reflect before a controller/pose query and restore in finally.
 * World positions remain world positions for props, mechanisms and rendering. */
export function mirrorPlayerState(p: Player, allRopes = false) {
  const seen = new Set<object>()
  const rope = (value: RopeState) => { if (!seen.has(value)) { seen.add(value); mirrorRope(value) } }
  const hands = (value: PushHands | Player['pushing']) => {
    if (!value || seen.has(value)) return
    seen.add(value)
    if (value.slope !== undefined) value.slope = -value.slope
    // The presented push and the push rig can share palms from the same contact.
    for (const palm of value.palms ?? []) if (!seen.has(palm)) { seen.add(palm); palm.y = -palm.y; palm.ny = -palm.ny }
    // The drawn palms' offset still coming across (playerContacts.ts drawnPalmShift).
    if ('shift' in value && value.shift) value.shift = value.shift.map(([x, y]) => [x, -y])
  }
  const footwork = (value: Footwork | null) => {
    if (!value || seen.has(value)) return
    seen.add(value); value.terrain = mirrorPlatforms(value.terrain)
    for (const foot of value.feet) {
      foot.y = -foot.y; foot.anchorY = -foot.anchorY; foot.groundY = -foot.groundY
      foot.groundAngle = -foot.groundAngle; foot.angle = -foot.angle
      for (const state of [foot.release, foot.settle]) if (state) { state.y = -state.y; state.angle = -state.angle }
    }
  }
  const caught = (value: { y: number; vy: number; anim?: { footwork?: Footwork | null }; pushing?: Player['pushing']; pushRig?: Player['pushing']; ledgeReach?: Player['ledgeReach']; climbing?: Climbing | null; waterMotion?: Player['waterMotion']; releaseTurn?: Player['releaseTurn'] }) => {
    if (seen.has(value)) return
    seen.add(value); value.y = -value.y; value.vy = -value.vy
    if (value.releaseTurn && !seen.has(value.releaseTurn)) {
      seen.add(value.releaseTurn); value.releaseTurn.angle = -value.releaseTurn.angle; value.releaseTurn.target = -value.releaseTurn.target
    }
    if (value.waterMotion && !seen.has(value.waterMotion)) {
      seen.add(value.waterMotion); value.waterMotion.dive = -value.waterMotion.dive
      if (value.waterMotion.bend !== undefined) value.waterMotion.bend = -value.waterMotion.bend
      if (value.waterMotion.floor) { value.waterMotion.floor.y = -value.waterMotion.floor.y; value.waterMotion.floor.angle = -value.waterMotion.floor.angle }
      if (value.waterMotion.landing) {
        value.waterMotion.landing.y = -value.waterMotion.landing.y
        value.waterMotion.landing.hand.y = -value.waterMotion.landing.hand.y
        value.waterMotion.landing.hand.angle = -value.waterMotion.landing.hand.angle
      }
      if (value.waterMotion.ceiling) {
        value.waterMotion.ceiling.ny *= -1
        for (const hand of value.waterMotion.ceiling.hands) { hand.y *= -1; hand.ny *= -1 }
      }
    }
    if (value.anim?.footwork) footwork(value.anim.footwork)
    if (value.pushing) hands(value.pushing)
    if (value.pushRig) hands(value.pushRig)
    if (value.ledgeReach && !seen.has(value.ledgeReach)) { seen.add(value.ledgeReach); value.ledgeReach.y = -value.ledgeReach.y }
    if (value.climbing) climb(value.climbing)
  }
  const hang = (value: Player['hang']) => {
    if (!value || seen.has(value)) return
    seen.add(value); value.edgeY = -value.edgeY
    if (value.slope !== undefined) value.slope = -value.slope
    caught(value.caught)
  }
  const climb = (value: Climbing) => {
    if (seen.has(value)) return
    seen.add(value); caught(value.caught); hang(value.caught.hang ?? null)
    if (value.ladder) value.ladder = mirrorLadder(value.ladder)
    if (value.rope) rope(value.rope)
    if (value.screenAxis) value.screenAxis = -value.screenAxis
    if (value.rappelStepHeight !== undefined) value.rappelStepHeight = -value.rappelStepHeight
    if (value.turn) { value.turn.angle = -value.turn.angle; value.turn.target = -value.turn.target }
    if (value.bodyMotion && !seen.has(value.bodyMotion)) {
      seen.add(value.bodyMotion); value.bodyMotion.gripVy = -value.bodyMotion.gripVy
    }
    if (value.sway && !seen.has(value.sway)) { seen.add(value.sway); value.sway.y = -value.sway.y; value.sway.vy = -value.sway.vy }
    if (value.swingAngle && !seen.has(value.swingAngle)) {
      seen.add(value.swingAngle); value.swingAngle.dip = -(value.swingAngle.dip ?? 0); value.swingAngle.dipVelocity = -(value.swingAngle.dipVelocity ?? 0)
    }
  }
  p.y = -p.y; p.vy = -p.vy; p.spawnY = -p.spawnY; p.jumpStart = -p.jumpStart; p.groundAngle = -p.groundAngle
  if (p.gravity !== undefined) p.gravity = -p.gravity
  if (p.waterMotion) {
    p.waterMotion.dive = -p.waterMotion.dive
    if (p.waterMotion.bend !== undefined) p.waterMotion.bend = -p.waterMotion.bend
    if (p.waterMotion.floor) { p.waterMotion.floor.y = -p.waterMotion.floor.y; p.waterMotion.floor.angle = -p.waterMotion.floor.angle }
    if (p.waterMotion.landing) {
      p.waterMotion.landing.y = -p.waterMotion.landing.y
      p.waterMotion.landing.hand.y = -p.waterMotion.landing.hand.y
      p.waterMotion.landing.hand.angle = -p.waterMotion.landing.hand.angle
    }
    if (p.waterMotion.ceiling) {
      p.waterMotion.ceiling.ny *= -1
      for (const hand of p.waterMotion.ceiling.hands) { hand.y *= -1; hand.ny *= -1 }
    }
  }
  if (p.waterCamera) p.waterCamera.y = -p.waterCamera.y
  if (p.swimAcceleration !== undefined) p.swimAcceleration = -p.swimAcceleration
  if (p.terrain) p.terrain = mirrorPlatforms(p.terrain)
  if (p.wallBrace?.normal) {
    p.wallBrace.normal[1] = -p.wallBrace.normal[1]
    p.wallBrace.wallY = -p.wallBrace.wallY!
  }
  footwork(p.anim.footwork); hands(p.pushing); hands(p.pushRig ?? null); hang(p.hang)
  if (p.climbing) climb(p.climbing)
  if (allRopes) for (const value of p.ropes ?? []) rope(value)
  if (p.releaseTurn) { p.releaseTurn.angle = -p.releaseTurn.angle; p.releaseTurn.target = -p.releaseTurn.target }
  if (p.mantle) {
    const m = p.mantle
    m.edgeY = -m.edgeY; m.toY = -m.toY
    if (m.slope !== undefined) m.slope = -m.slope
    if (m.ladder) { m.ladder.y = -m.ladder.y; climb(m.ladder.climb) }
    if (m.step) {
      if (m.step.returnPreparation) hands(m.step.returnPreparation.hands)
      caught(m.step.caught)
      if (m.step.landingAngle !== undefined) m.step.landingAngle = -m.step.landingAngle
    }
    if (m.descending) { caught(m.descending.caught); if (m.descending.climbable) climb(m.descending.climbable) }
  }
  if (p.ledgeReach && !seen.has(p.ledgeReach)) { seen.add(p.ledgeReach); p.ledgeReach.y = -p.ledgeReach.y }
  if (p.stepIntent) { p.stepIntent.edgeY = -p.stepIntent.edgeY; if (p.stepIntent.slope !== undefined) p.stepIntent.slope = -p.stepIntent.slope }
  if (p.sliding) { p.sliding.y = -p.sliding.y; p.sliding.angle = -p.sliding.angle; if (p.sliding.poseAngle !== undefined) p.sliding.poseAngle = -p.sliding.poseAngle }
}
