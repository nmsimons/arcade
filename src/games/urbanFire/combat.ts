import { strikeCar, traceCover } from './civilianVehicles.ts'
import type { CivilianVehicle } from './civilianVehicles'
import { tankGrounded } from './reinforcements.ts'
import { FIELD, JEEP_TUNING } from './types.ts'
import type { Bullet, Helicopter, Jeep, Tank, Vector2, Wall } from './types'

export type Battlefield = {
  jeep: Jeep
  tanks: Tank[]
  helicopters: Helicopter[]
  civilianVehicles: CivilianVehicle[]
  walls: Wall[]
  bounds?: { width: number; height: number }
}

const muzzleLength = 17
export const REPEAT_SECONDS = .22
export const HIT_FLASH_MS = 300

// First entry into a circular hit zone, including short chords that leave the
// zone before the end of this frame. A round can start inside a moving body.
export function circleEntry(from: Vector2, to: Vector2, center: Vector2, radius: number) {
  const x = from.x - center.x, y = from.y - center.y
  const c = x*x + y*y - radius*radius
  if (c <= 0) return 0
  const dx = to.x - from.x, dy = to.y - from.y
  const b = x*dx + y*dy
  if (b >= 0) return null
  const a = dx*dx + dy*dy, discriminant = b*b - a*c
  if (discriminant < 0) return null
  const t = (-b - Math.sqrt(discriminant)) / a
  return t <= 1 ? t : null
}

type ActorHit = { kind: 'actor'; actor: Tank | Helicopter | Jeep; point: Vector2; t: number }
export type Hit = ActorHit | NonNullable<ReturnType<typeof traceCover>>

/** The sight and live rounds share this read-only query. Cover wins ties.
 * Only the winning hit can impart momentum, score points or consume armor. */
export function traceShot(field: Battlefield, from: Vector2, to: Vector2, enemy: boolean): Hit | null {
  let hit: Hit | null = traceCover(field.civilianVehicles, field.walls, from, to)
  function check(actor: ActorHit['actor'], radius: number) {
    const t = circleEntry(from, to, actor.pos, radius)
    if (t === null || (hit && hit.t <= t)) return
    const point = { x: from.x + (to.x - from.x)*t, y: from.y + (to.y - from.y)*t }
    hit = { kind: 'actor', actor, point, t }
  }
  if (enemy) {
    if (field.jeep.state === 'active') check(field.jeep, JEEP_TUNING.collisionRadius)
  } else {
    for (const tank of field.tanks) if (tankGrounded(tank)) check(tank, 20)
    for (const heli of field.helicopters) if (heli.state === 'active') check(heli, 18)
  }
  return hit
}

function ahead(jeep: Jeep, distance: number) {
  return { x: jeep.pos.x + Math.cos(jeep.angle)*distance, y: jeep.pos.y + Math.sin(jeep.angle)*distance }
}

export function sight(field: Battlefield) {
  const range = muzzleLength + JEEP_TUNING.playerBulletSpeed * JEEP_TUNING.playerBulletLifeMs / 1000
  const hit = traceShot(field, field.jeep.pos, ahead(field.jeep, range), false)
  return { hit, distance: hit ? hit.t * range : range }
}

export function launch(jeep: Jeep): Bullet {
  const speed = JEEP_TUNING.playerBulletSpeed
  return { pos: ahead(jeep, muzzleLength), vel: { x: Math.cos(jeep.angle)*speed, y: Math.sin(jeep.angle)*speed },
    life: JEEP_TUNING.playerBulletLifeMs, isEnemy: false }
}

export function advanceRound(field: Battlefield, bullet: Bullet, dt: number) {
  const from = bullet.pos
  const seconds = Math.min(dt, bullet.life / 1000)
  const to = { x: from.x + bullet.vel.x * seconds, y: from.y + bullet.vel.y * seconds }
  const hit = traceShot(field, from, to, bullet.isEnemy)
  bullet.life = Math.max(0, bullet.life - dt*1000)
  bullet.pos = hit?.point ?? to
  const bounds = field.bounds ?? FIELD
  if (to.x < 0 || to.x > bounds.width || to.y < 0 || to.y > bounds.height) bullet.life = 0
  return hit
}

export function applyHit(hit: Hit, bullet: Bullet) {
  if (hit.kind === 'car') strikeCar(hit.car, hit.point, bullet.vel, bullet.isEnemy)
  if (hit.kind !== 'actor') return 0
  const actor = hit.actor
  if ('hitFlash' in actor) {
    // A volley arriving during the same flash costs a single plate. Spin
    // follows the impact lever arm, so head-on hits do not scramble steering.
    if (actor.hitFlash > 0) return 0
    actor.health--
    actor.hitFlash = HIT_FLASH_MS
    actor.hitBearing = Math.atan2(-bullet.vel.y, -bullet.vel.x)
    const speed = Math.hypot(bullet.vel.x, bullet.vel.y) || 1
    const x = bullet.vel.x / speed, y = bullet.vel.y / speed
    actor.vel.x += x * 120
    actor.vel.y += y * 120
    actor.angle += ((hit.point.x - actor.pos.x)*y - (hit.point.y - actor.pos.y)*x) * .025
    if (actor.health <= 0) { actor.state = 'exploding'; actor.explodeTime = 1500 }
    return 0
  }
  if ('health' in actor && --actor.health > 0) return 100
  actor.state = 'exploding'
  actor.explodeTime = 1000
  return 'health' in actor ? 500 : 1000
}
