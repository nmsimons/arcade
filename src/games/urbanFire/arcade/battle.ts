import { CITY, ROADS } from '../cityPlan.ts'
import { FIELD, JEEP_TUNING } from '../types.ts'
import type { Jeep, Tank, Helicopter, Bullet, Wall, Debris, Vector2 } from '../types'
import { civilianCover, stepCivilianVehicles, type CivilianVehicle } from '../civilianVehicles.ts'
import { advanceRound, applyHit, launch, REPEAT_SECONDS, traceShot, type Hit } from '../combat.ts'
import { driveJeep, steerJeep } from '../driving.ts'
import {
  closingImpactSpeed,
  createCollisionFeedback,
  stepCollisionFeedback,
  type JeepCollisionContact,
} from '../collisionFeedback.ts'
import {
  createHelicopterReinforcements,
  createTankReinforcements,
  stepHelicopterArrival,
  stepTankArrival,
  tankGrounded,
} from '../reinforcements.ts'
import { createMission, stepMission } from '../mission.ts'
import { createImpactDebris, stepImpactDebris } from '../combatEffects.ts'
import { aimTank, createContact, driveTank, evade, flyHelicopter, observe } from '../ai.ts'
import { createVehicleVisuals, stepVehicleVisuals, vehiclePose } from '../appearance.ts'
import { vehicleTerrain } from '../terrain.ts'
import { streakSeconds, type Controls } from '../crossing/operation.ts'
import { service, type Bay } from '../crossing/garages.ts'
import { camera } from '../crossing/camera.ts'
import { tankMass } from '../crossing/traffic.ts'
import { districtTraffic, type District } from './district.ts'
import type { OneShot } from '../effectsAudio'

type Cue = OneShot | { sound: OneShot; point: Vector2 }
export const stepSeconds = 1 / 60
export function startBattle(region: District, viewport: { width: number; height: number }) {
  const traffic = districtTraffic(region)
  const jeep: Jeep = {
    pos: { ...CITY.playerSpawn },
    vel: { x: 0, y: 0 },
    angle: -Math.PI / 2,
    health: 4,
    state: 'active',
    explodeTime: 0,
    wheelAngle: 0,
    hitFlash: 0,
  }
  const progress = { ...createMission(), armor: jeep.health, weapon: 0, serviced: [] as string[], points: 0 }
  const s = {
    region,
    traffic,
    jeep,
    progress,
    viewport,
    walls: region.walls,
    civilianVehicles: traffic.cars,
    contact: createContact(),
    feedback: createCollisionFeedback(),
    visuals: createVehicleVisuals(),
    tanks: [] as Tank[],
    helicopters: [] as Helicopter[],
    bullets: [] as Bullet[],
    debris: [] as Debris[],
    streak: { count: 0, until: 0, award: 0 },
    speed: 0,
    reload: 0,
    sequence: 0,
    cues: [] as Cue[],
    impact: null as ReturnType<typeof stepCollisionFeedback>,
    serviceTime: 0,
    garageHints: true,
    dock: undefined as Bay | undefined,
    flash: '',
    messageTime: 0,
    savePending: false,
  }
  deploy(s)
  return s
}
export type Battle = ReturnType<typeof startBattle>

function deploy(s: Battle) {
  const { wave } = s.progress
  s.tanks = createTankReinforcements(wave, s.jeep.pos, [...s.walls, ...s.civilianVehicles.map(civilianCover)])
  // Cover both exits of the opening alley. Either choice gives the jeep
  // time to collect a plate or line up a hit before the guns wake up.
  if (wave === 1 && s.tanks.length === 2) {
    const side = s.tanks[0].pos.x < CITY.playerSpawn.x ? -1 : 1
    for (const [i, t] of s.tanks.entries()) {
      const sign = i ? -side : side
      t.pos = { x: CITY.playerSpawn.x + sign * (i ? 340 : 465), y: ROADS.streets[2 - i] }
      t.angle = t.turretAngle = sign > 0 ? Math.PI : 0
    }
  }
  s.contact.pos = { ...s.jeep.pos }
  s.contact.age = 0
  // Keep the opening pair and full heavy crossfire. A light flanker
  // leads the larger formations into range.
  if (s.tanks.length >= 3) {
    s.tanks[0].scout = true
    s.tanks[0].health = 1
  }
  const { width, height } = s.viewport
  const { scale } = camera(s.jeep.pos, width, height)
  s.helicopters = createHelicopterReinforcements(wave, s.jeep.pos, { width, height, scale })
}
function resolveHit(s: Battle, hit: Hit, bullet: Bullet) {
  const health = s.jeep.health
  let points = applyHit(hit, bullet)
  const destroyed = hit.kind === 'actor' && hit.actor.state === 'exploding'
  if (destroyed && points) {
    const count = s.streak.count + 1
    points *= Math.min(4, count)
    s.streak = { count, until: s.progress.elapsed + streakSeconds, award: points }
  } else if (s.jeep.health < health) s.streak.count = 0
  s.progress.points += points
  const location = destroyed ? hit.actor.pos : hit.point
  const particles = createImpactDebris(
    location.x,
    location.y,
    destroyed ? 14 : hit.kind === 'car' ? 3 : 4,
    ++s.sequence,
    hit.kind === 'wall' ? 'masonry' : 'metal',
    destroyed ? undefined : Math.atan2(-bullet.vel.y, -bullet.vel.x),
  )
  s.debris = [...s.debris, ...particles].slice(-320)
  if (destroyed && hit.actor === s.jeep) s.cues.push('death')
  else
    s.cues.push({
      sound: destroyed ? 'explosion' : hit.kind === 'actor' ? 'tankHit' : hit.kind === 'car' ? 'ricochet' : 'debris',
      point: hit.point,
    })
}

export function fire(s: Battle) {
  if (s.jeep.state !== 'active') return
  const bullet = launch(s.jeep)
  if (s.progress.weapon >= 2) {
    bullet.vel.x *= 1.22
    bullet.vel.y *= 1.22
    bullet.life /= 1.22
  }
  const hit = traceShot(s, s.jeep.pos, bullet.pos, false)
  if (hit) resolveHit(s, hit, bullet)
  else s.bullets.push(bullet)
  vehiclePose(s.visuals, s.jeep).recoil = 1
  s.cues.push('shoot')
  s.reload = REPEAT_SECONDS * (s.progress.weapon >= 1 ? 0.7 : 1)
}
const rectCollision = (x: number, y: number, radius: number, rect: Wall): { pushX: number; pushY: number } | null => {
  if (
    x <= rect.x - radius ||
    x >= rect.x + rect.width + radius ||
    y <= rect.y - radius ||
    y >= rect.y + rect.height + radius
  )
    return null
  const closestX = Math.max(rect.x, Math.min(x, rect.x + rect.width))
  const closestY = Math.max(rect.y, Math.min(y, rect.y + rect.height))
  const dx = x - closestX
  const dy = y - closestY
  const dist = Math.hypot(dx, dy)

  if (dist < radius && dist > 0) {
    const overlap = radius - dist
    return {
      pushX: (dx / dist) * overlap,
      pushY: (dy / dist) * overlap,
    }
  }
  if (dist === 0) {
    const exits = [
      { pushX: rect.x - radius - x, pushY: 0 },
      { pushX: rect.x + rect.width + radius - x, pushY: 0 },
      { pushX: 0, pushY: rect.y - radius - y },
      { pushX: 0, pushY: rect.y + rect.height + radius - y },
    ].sort((a, b) => Math.hypot(a.pushX, a.pushY) - Math.hypot(b.pushX, b.pushY))
    return exits[0]
  }
  return null
}

function combat(s: Battle, input: Controls, dt: number) {
  const { turn, forward, reverse } = input
  const { jeep, walls, region, progress } = s
  s.messageTime = Math.max(0, s.messageTime - dt)
  if (progress.elapsed >= s.streak.until) s.streak.count = 0
  s.impact = null
  s.debris = stepImpactDebris(s.debris, dt)
  if (jeep.state === 'exploding') {
    jeep.explodeTime -= dt * 1000
    if (jeep.explodeTime <= 0) jeep.state = 'dead'
    return
  }
  jeep.hitFlash = Math.max(0, jeep.hitFlash - dt * 1000)
  // Preserve the fractional part of a held reload across 60 Hz ticks.
  const remaining = s.reload - dt
  s.reload = Math.max(0, remaining)
  if (input.tap) fire(s)
  else if (input.shoot && !s.reload) {
    fire(s)
    s.reload += remaining
  }
  const { width, height } = FIELD
  const route = region.route
  const maxEnemyBullets = 6
  let enemyBullets = 0
  for (const b of s.bullets) if (b.isEnemy) enemyBullets++
  const previousPosition = { ...jeep.pos },
    previousAngle = jeep.angle
  const collisionContacts: JeepCollisionContact[] = []
  vehiclePose(s.visuals, jeep).steeringInput = turn
  s.speed = driveJeep(
    jeep,
    { turn, forward, reverse },
    dt,
    vehicleTerrain(jeep.pos, jeep.angle, 'jeep', region.sample, region.jeepScale).roughness,
  )

  // Wall collision for jeep
  for (const wall of walls) {
    const hit = rectCollision(jeep.pos.x, jeep.pos.y, JEEP_TUNING.collisionRadius, wall)
    if (hit) {
      const { pushX, pushY } = hit
      collisionContacts.push({
        body: wall,
        material: wall.impactMaterial ?? 'masonry',
        speed: closingImpactSpeed(jeep.vel, { x: pushX, y: pushY }),
      })
      jeep.pos.x += pushX
      jeep.pos.y += pushY
      jeep.vel.x *= JEEP_TUNING.collisionVelocityDamping
      jeep.vel.y *= JEEP_TUNING.collisionVelocityDamping
    }
  }

  // Battlefield bounds
  jeep.pos.x = Math.max(JEEP_TUNING.screenMargin, Math.min(width - JEEP_TUNING.screenMargin, jeep.pos.x))
  jeep.pos.y = Math.max(JEEP_TUNING.screenMargin, Math.min(height - JEEP_TUNING.screenMargin, jeep.pos.y))

  const cover = [...walls, ...s.civilianVehicles.map(civilianCover)]
  observe(s.contact, jeep, [...s.tanks, ...s.helicopters], cover, dt)
  // A new radio fix keeps the squad hunting after the jeep cuts through
  // a narrow alley. Gunners still need unobstructed sight and reaction time.
  if (s.contact.age > 4) {
    s.contact.pos = { ...jeep.pos }
    s.contact.age = 0
  }
  s.tanks = s.tanks.filter((tank) => {
    if (tank.state === 'exploding') {
      tank.explodeTime -= dt * 1000
      return tank.explodeTime > 0
    }
    if (tank.state === 'incoming') {
      const traffic = [
        { pos: jeep.pos, radius: JEEP_TUNING.collisionRadius },
        ...s.tanks
          .filter((other) => other !== tank && other.state !== 'exploding')
          .map((other) => ({ pos: other.pos, radius: 28 })),
        ...s.civilianVehicles.map((car) => ({ pos: car.pos, radius: Math.hypot(car.length, car.width) / 2 })),
      ]
      if (stepTankArrival(tank, dt, walls, traffic)) s.cues.push({ sound: 'tankLanding', point: tank.pos })
      if (!tankGrounded(tank)) return true
    }
    const tankPreviousPosition = { ...tank.pos }
    if (tank.state === 'active') {
      if (evade(tank, s.tanks, jeep, s.bullets, cover, dt, region.sample))
        tank.recoil = Math.max(0, tank.recoil - dt * 5)
      else driveTank(tank, s.tanks, s.contact, walls, route, dt, region.sample)
    }
    // Physical contacts still constrain the tactical planner.
    for (const wall of walls) {
      const hit = rectCollision(tank.pos.x, tank.pos.y, 28, wall)
      if (!hit) continue
      tank.pos.x += hit.pushX
      tank.pos.y += hit.pushY
    }
    const dx = jeep.pos.x - tank.pos.x,
      dy = jeep.pos.y - tank.pos.y,
      dist = Math.hypot(dx, dy)
    if (dist > 0 && dist < 40) {
      const tankMotion =
        dt > 0
          ? { x: (tank.pos.x - tankPreviousPosition.x) / dt, y: (tank.pos.y - tankPreviousPosition.y) / dt }
          : { x: 0, y: 0 }
      collisionContacts.push({
        body: tank,
        material: 'armor',
        speed: closingImpactSpeed(jeep.vel, { x: dx, y: dy }, tankMotion),
      })
      jeep.pos.x += (dx / dist) * (40 - dist)
      jeep.pos.y += (dy / dist) * (40 - dist)
    }
    const muzzle = tank.state === 'active' ? aimTank(tank, jeep, s.tanks, cover, dt) : null
    if (muzzle && enemyBullets < maxEnemyBullets) {
      const speed = tank.scout ? 174 : 250
      s.bullets.push({
        pos: muzzle,
        vel: { x: Math.cos(tank.turretAngle) * speed, y: Math.sin(tank.turretAngle) * speed },
        life: 2000,
        isEnemy: true,
      })
      tank.shootCooldown = 2200 + Math.random() * 1700
      tank.recoil = 1
      s.cues.push({ sound: 'tankShoot', point: muzzle })
      enemyBullets++
    }
    return true
  })
  s.helicopters = s.helicopters.filter((heli) => {
    if (heli.state === 'exploding') {
      heli.explodeTime -= dt * 1000
      return heli.explodeTime > 0
    }
    if (heli.state === 'incoming') {
      stepHelicopterArrival(heli, dt)
      return true
    }
    if (flyHelicopter(heli, jeep, s.contact, cover, dt) && enemyBullets < maxEnemyBullets) {
      s.bullets.push({
        pos: { ...heli.pos },
        vel: { x: Math.cos(heli.angle) * 220, y: Math.sin(heli.angle) * 220 },
        life: 2000,
        isEnemy: true,
      })
      heli.shootCooldown = 2400 + Math.random() * 1400
      heli.recoil = 1
      s.cues.push({ sound: 'tankShoot', point: heli.pos })
      enemyBullets++
    }
    return true
  })

  // Unpowered civilian cars remain solid, but trade momentum with the jeep
  // and tanks. Routing uses permanent structures; tanks can shove cars aside.
  const groundActors = [
    {
      pos: jeep.pos,
      vel: jeep.vel,
      radius: JEEP_TUNING.collisionRadius,
      mass: 1,
      onContact: (car: CivilianVehicle, speed: number) =>
        collisionContacts.push({ body: car, material: 'metal', speed }),
    },
    ...s.tanks.filter(tankGrounded).map((t) => ({ pos: t.pos, vel: t.vel, radius: 28, mass: tankMass })),
  ]
  stepCivilianVehicles(s.civilianVehicles, region.world, dt, groundActors)
  for (const actor of groundActors)
    for (const wall of walls) {
      const hit = rectCollision(actor.pos.x, actor.pos.y, actor.radius, wall)
      if (!hit) continue
      if (actor === groundActors[0])
        collisionContacts.push({
          body: wall,
          material: wall.impactMaterial ?? 'masonry',
          speed: closingImpactSpeed(actor.vel, { x: hit.pushX, y: hit.pushY }),
        })
      actor.pos.x += hit.pushX
      actor.pos.y += hit.pushY
    }
  const impact = stepCollisionFeedback(s.feedback, collisionContacts, dt)
  s.impact = impact
  steerJeep(jeep, turn, dt, previousPosition, previousAngle)
  // Resolve in launch order. Each round sees the current state, including
  // actors destroyed by earlier shots during this same frame.
  let liveShells = 0
  s.bullets = s.bullets.filter((bullet) => {
    const hit = advanceRound(s, bullet, dt)
    if (hit) {
      resolveHit(s, hit, bullet)
      return false
    }
    if (bullet.life <= 0) return false
    if (bullet.isEnemy) liveShells++
    return true
  })

  const event = stepMission(progress, jeep, s.tanks, s.helicopters, liveShells, dt)

  if (jeep.state === 'active') service(s, dt)
  if (event === 'secured') s.cues.push('waveSecured')
  else if (event === 'deploy') deploy(s)
}
export function stepBattle(s: Battle, input: Controls) {
  if (s.jeep.state === 'dead' || s.progress.phase === 'victory') return
  combat(s, input, stepSeconds)
  stepVehicleVisuals(
    s.visuals,
    [
      [s.jeep, 'jeep'],
      ...s.tanks.map((t) => [t, 'tank'] as const),
      ...s.helicopters.map((h) => [h, 'helicopter'] as const),
    ],
    stepSeconds,
    s.region,
  )
}
