import { pursue } from './pursuit.ts'
import type { OneShot } from '../effectsAudio'
import { service, serviceSeconds, type Bay } from './garages.ts'
import { civilianCircleContact, wallBox } from '../civilianVehicles.ts'
import { tankMass, createTraffic, stepTraffic, trafficCover, type Traffic } from './traffic.ts'
import { aimTank, evade, createContact, createTankBrain, flyHelicopter } from '../ai.ts'
import { advanceRound, applyHit, launch, REPEAT_SECONDS, traceShot } from '../combat.ts'
import type { Battlefield } from '../combat'
import { tankTerrainSpeed, vehicleTerrain } from '../terrain.ts'
import { driveJeep, steerJeep } from '../driving.ts'
import { clamp, clear, distance } from '../navigation.ts'
import { createImpactDebris, stepImpactDebris } from '../combatEffects.ts'
import type { CollisionMaterial, Bullet, Debris, Helicopter, Jeep, Tank, Vector2, Wall } from '../types'
import { eastGate, labels, level, point, site, sites } from './region.ts'
import type { Region, Site } from './region'

export const busArmor = 10
export const streakSeconds = 8
export const saveKey = 'urban-fire:crossing:v1'
export type Route = 'central' | 'east'
type Stage = 'brief' | 'cross' | 'depot' | 'port' | 'defend' | 'complete'
type Order = { target: Site; title: string; detail: string }
type Progress = {
  version: number
  stage: Stage
  route: Route | null
  checkpoint: Site
  found: Site[]
  defeated: number[]
  used: number[]
  weapon: number
  serviced: string[]
  armor: number
  elapsed: number
  busHealth: [number, number]
  convoy: number
  points: number
}
type Patrol = Tank & { id: number; group: string; a: Vector2; b: Vector2; reverse: boolean }
export type Controls = { forward: number; reverse: number; turn: number; shoot: boolean; tap: boolean }
type Cue = OneShot | 'bump' | { sound: OneShot; point: Vector2 }
export type Operation = Omit<Battlefield, 'tanks'> & {
  traffic: Traffic
  tanks: Patrol[]
  reserves: Patrol[]
  streak: { count: number; until: number; award: number }
  region: Region
  progress: Progress
  busAlert: [number, number]
  blasts: { pos: Vector2; remaining: number }[]
  bullets: Bullet[]
  debris: Debris[]
  wallCenter: Vector2
  flash: string
  messageTime: number
  serviceTime: number
  garageHints: boolean
  dock?: Bay
  reload: number
  speed: number
  bump: number
  impactMaterial: CollisionMaterial
  impactStrength: number
  sequence: number
  cues: Cue[]
  contact: ReturnType<typeof createContact>
  savePending: boolean
  trail: Vector2[]
}

function initial(): Progress {
  return {
    version: level.version,
    stage: 'brief',
    route: null,
    checkpoint: 'base',
    found: ['base'],
    defeated: [],
    used: [],
    weapon: 0,
    serviced: [],
    armor: 4,
    elapsed: 0,
    busHealth: [busArmor, busArmor],
    convoy: 0,
    points: 0,
  }
}

export function decodeProgress(raw: string | null): Progress | null {
  if (!raw) return null
  try {
    const p = { busHealth: [busArmor, busArmor], weapon: 0, serviced: [], ...JSON.parse(raw) }
    if (
      p.version !== level.version ||
      !Array.isArray(p.busHealth) ||
      p.busHealth.length !== 2 ||
      !p.busHealth.every((hp: number) => Number.isInteger(hp) && hp >= 0 && hp <= busArmor) ||
      !p.busHealth.some(Boolean) ||
      p.checkpoint === 'quay' ||
      !['brief', 'cross', 'depot', 'port', 'defend', 'complete'].includes(p.stage) ||
      !sites.includes(p.checkpoint) ||
      ![0, 1, 2].includes(p.weapon) ||
      !Array.isArray(p.serviced) ||
      p.serviced.length > 4 ||
      new Set(p.serviced).size !== p.serviced.length ||
      !p.serviced.every((k: unknown) => typeof k === 'string' && k.length < 40) ||
      !Number.isInteger(p.armor) ||
      p.armor < 4 ||
      p.armor > 6 ||
      ![null, 'east', 'central'].includes(p.route) ||
      (p.stage === 'brief' || p.stage === 'cross') !== (p.route === null) ||
      ![p.elapsed, p.convoy, p.points].every((n) => Number.isFinite(n) && n >= 0) ||
      !Array.isArray(p.found) ||
      !p.found.includes(p.checkpoint) ||
      !p.found.every((k: Site) => sites.includes(k)) ||
      ![p.defeated, p.used].every((a) => Array.isArray(a) && a.every((i) => Number.isInteger(i) && i >= 0))
    )
      return null
    return p
  } catch {
    return null
  }
}

// Version-one saves use the first fourteen slots for the original patrols
// and slot 14 for the gunship. Keep those identities when adding street teams.
const gunshipId = 14
function patrol(index: number): Patrol {
  const id = index < gunshipId ? index : index + 1
  const [name, x, y, u, v] = level.patrols[index]
  const a = { x: +x, y: +y },
    b = { x: +u, y: +v },
    angle = Math.atan2(b.y - a.y, b.x - a.x)
  return {
    id,
    group: String(name),
    a,
    b,
    reverse: false,
    pos: { ...a },
    vel: { x: 0, y: 0 },
    angle,
    turretAngle: angle,
    scout: name === 'raid',
    health: name === 'raid' ? 1 : 2,
    state: 'active',
    explodeTime: 0,
    shootCooldown: 1000,
    trackOffset: 0,
    losTimeMs: 0,
    role: id,
    brain: createTankBrain(),
    recoil: 0,
  }
}

function flight(pos: Vector2): Helicopter {
  return {
    pos,
    vel: { x: 0, y: 0 },
    angle: 0,
    rotorAngle: 0,
    soundTimer: 0,
    orbit: 1,
    recoil: 0,
    shootCooldown: 1700,
    losTimeMs: 0,
    state: 'active',
    explodeTime: 0,
  }
}

function formations(p: Progress) {
  return level.patrols
    .map((_, i) => patrol(i))
    .filter((t) => !p.defeated.includes(t.id) && (t.group !== 'counter' || p.stage === 'defend'))
}

export function startOperation(region: Region, saved?: Progress): Operation {
  const p = saved ? structuredClone(saved) : initial()
  const jeep: Jeep = {
    pos: site(p.checkpoint),
    vel: { x: 0, y: 0 },
    angle: Math.PI / 2,
    health: p.armor,
    state: 'active',
    hitFlash: 0,
    explodeTime: 0,
    wheelAngle: 0,
  }
  const traffic = createTraffic(region, p, busAt)
  const units = formations(p)
  const op: Operation = {
    region,
    jeep,
    streak: { count: 0, until: 0, award: 0 },
    tanks: units.filter((t) => !t.scout),
    reserves: units.filter((t) => t.scout),
    helicopters: [],
    bounds: level,
    wallCenter: { ...jeep.pos },
    walls: region.near(jeep.pos, 960),
    traffic,
    civilianVehicles: traffic.cars,
    progress: p,
    busAlert: [0, 0],
    blasts: [],
    bullets: [],
    debris: [],
    flash: '',
    messageTime: 0,
    serviceTime: 0,
    garageHints: p.serviced.length === 0,
    reload: 0,
    speed: 0,
    bump: 0,
    impactMaterial: 'masonry',
    impactStrength: 0,
    sequence: 0,
    cues: [],
    contact: createContact(),
    savePending: false,
    trail: [],
  }
  if (p.route !== 'east') op.walls.push(eastGate)
  if (p.route && p.stage !== 'complete' && !p.found.includes('relay') && !p.defeated.includes(gunshipId))
    op.helicopters.push(flight({ x: jeep.pos.x + 560, y: jeep.pos.y - 420 }))
  deployScouts(op)
  return op
}

// Distant road teams wait until the jeep or a vulnerable bus approaches.
// Once deployed they stay physical even when the player doubles back.
function deployScouts(s: Operation) {
  for (let i = s.reserves.length - 1; i >= 0; i--) {
    const t = s.reserves[i]
    if (
      distance(s.jeep.pos, t.pos) > 1250 &&
      !s.traffic.buses.some((b) => s.progress.stage !== 'brief' && distance(b.pos, t.pos) < 780)
    )
      continue
    s.tanks.push(t)
    s.reserves.splice(i, 1)
  }
}

const alive = (s: Operation, group: string) => s.tanks.filter((t) => t.group === group && t.state === 'active')
export function order(s: Operation): Order {
  const p = s.progress
  switch (p.stage) {
    case 'brief':
      return {
        target: 'hospital',
        title: 'Meet the evacuation buses',
        detail: 'Head south. Fire down Main Street and watch the side roads.',
      }
    case 'cross': {
      if (s.jeep.pos.y > level.river.south && (p.found.includes('west') || s.jeep.pos.x > 5000))
        return {
          target: 'controls',
          title: 'Restore East Bridge',
          detail: 'Follow the south bank east. Drive onto the motor house pad.',
        }
      if (s.jeep.pos.x < 2700 && s.jeep.pos.y <= level.river.south)
        return {
          target: 'west',
          title: 'Cross the narrow lock gates',
          detail: 'Only the jeep fits. Turn east on the south bank for the motor house.',
        }
      return {
        target: 'checkpoint',
        title: 'Open a route across South River',
        detail: 'Clear the marked tanks on both banks or take West Locks.',
      }
    }
    case 'depot':
      return {
        target: 'freight',
        title: 'Clear the freight junction',
        detail: alive(s, 'depot').length
          ? 'Clear the main road and the southern spur.'
          : 'Return to the freight junction to signal the buses.',
      }
    case 'port':
      return {
        target: 'terminal',
        title: 'Secure the ferry landing',
        detail: alive(s, 'port').length
          ? 'Hunt the patrols on Port Road and the west quay.'
          : 'Rally at the ferry ramp.',
      }
    case 'defend':
      return {
        target: 'terminal',
        title: 'Cover the evacuation',
        detail: alive(s, 'counter').length
          ? 'Stop the armor from the north and west.'
          : s.helicopters.some((h) => h.state === 'active')
            ? 'Take down the gunship. One hit will do it.'
            : 'Stay near the ramp until the convoy boards.',
      }
    case 'complete':
      return {
        target: 'terminal',
        title: 'Evacuation complete',
        detail: s.traffic.buses.length === 2 ? 'Both buses are aboard.' : 'One bus made it aboard.',
      }
  }
}

const paths = { central: level.convoy.central.map(point), east: level.convoy.east.map(point) }
export function convoyPath(route: Route) {
  return paths[route]
}
function length(path: Vector2[]) {
  let total = 0
  for (let i = 1; i < path.length; i++) total += distance(path[i - 1], path[i])
  return total
}
// The parked vehicles pull out from the bays before joining the bus route.
// Hold distances in the plan are relative to the hospital intersection.
const hospital = site('hospital')
const departure = [
  { x: hospital.x - 32, y: hospital.y - 105 },
  { x: hospital.x - 32, y: hospital.y - 65 },
]
const approach = length([...departure, hospital])
const lanes = { central: [...departure, ...paths.central], east: [...departure, ...paths.east] }
const limits = { central: length(lanes.central), east: length(lanes.east) }
export function convoyLimit(route: Route) {
  return limits[route]
}
export function holdingAt(p: Progress) {
  if (!p.route) return 0
  switch (p.stage) {
    case 'depot':
      return approach + level.convoy.yardHold
    case 'port':
      return approach + (p.route === 'east' ? level.convoy.eastHold : level.convoy.portHold)
    default:
      return convoyLimit(p.route)
  }
}
function axle(route: Route, travel: number) {
  const path = lanes[route]
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      d = distance(a, b)
    if (!d) continue
    if (travel <= d || i === path.length - 1) {
      const frac = travel / d
      return { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac }
    }
    travel -= d
  }
  throw new Error('Missing convoy route')
}
export function busAt(route: Route, travel: number) {
  // Let the axles straddle a bend instead of snapping to a new heading.
  const front = axle(route, travel + 21),
    rear = axle(route, travel - 21)
  return { x: (front.x + rear.x) / 2, y: (front.y + rear.y) / 2, angle: Math.atan2(front.y - rear.y, front.x - rear.x) }
}
function radio(s: Operation, message: string) {
  s.flash = message
  s.messageTime = 6
}
function checkpoint(s: Operation, key: Site, message: string) {
  const p = s.progress
  if (!p.found.includes(key)) p.found.push(key)
  p.checkpoint = key
  s.savePending = true
  s.cues.push('waveSecured')
  radio(s, message)
}
function dispatch(s: Operation, route: Route) {
  const p = s.progress
  p.route = route
  if (route === 'east') s.walls = s.walls.filter((w) => w !== eastGate)
  p.stage = route === 'east' ? 'port' : 'depot'
  if (!p.found.includes('relay')) s.helicopters.push(flight({ x: s.jeep.pos.x + 510, y: s.jeep.pos.y - 480 }))
  if (route === 'east') checkpoint(s, 'controls', 'East Bridge open. Meet the buses on the north approach.')
  else checkpoint(s, 'checkpoint', 'Central Bridge clear. Escort the buses to the freight yards.')
}

function objectives(s: Operation, dt: number) {
  const p = s.progress,
    jeep = s.jeep
  const near = (id: Site, r = 75) => distance(jeep.pos, site(id)) < r
  const found = (id: Site) => p.found.includes(id)
  for (const id of ['garage', 'clinic', 'relay', 'west'] as const) {
    if (found(id) || !near(id)) continue
    if (id === 'garage' && (!s.dock || s.dock.truck !== undefined || s.serviceTime < serviceSeconds)) continue
    if (id === 'relay') {
      s.helicopters = []
      checkpoint(s, id, 'Relay disabled. Enemy air patrols grounded.')
    } else if (id === 'west') {
      checkpoint(s, id, 'Lock keeper’s log recovered. Bridge controls on the far bank.')
    } else {
      checkpoint(s, id, id === 'garage' ? s.flash : labels[id] + ' reached. Checkpoint saved.')
    }
    p.points += 250
  }
  if (p.stage === 'brief' && near('hospital')) {
    p.stage = 'cross'
    checkpoint(s, 'hospital', 'Protect the buses. Clear the scouts before moving on.')
  } else if (p.stage === 'cross') {
    if (near('controls')) dispatch(s, 'east')
    else if (
      !alive(s, 'bridge').length &&
      Math.abs(jeep.pos.x - level.river.central) < 500 &&
      Math.abs(jeep.pos.y - level.river.north) < 940
    )
      dispatch(s, 'central')
  } else if (p.stage === 'depot' && !alive(s, 'depot').length && near('freight', 520)) {
    p.stage = 'port'
    checkpoint(s, 'freight', 'Freight junction secure. Buses cleared for the port.')
  } else if (p.stage === 'port' && !alive(s, 'port').length && near('terminal', 110)) {
    p.stage = 'defend'
    s.tanks.push(...formations(p).filter((t) => t.group === 'counter'))
    checkpoint(s, 'terminal', 'Incoming armor from the north and west. Hold the ferry.')
  }
  if (!p.route) return
  const speed = p.route === 'east' ? level.convoy.bypassSpeed : level.convoy.speed
  const route = p.route
  const onCourse = s.traffic.buses.every((bus) => distance(bus.pos, busAt(route, p.convoy - bus.gap)) < 58)
  if (onCourse) p.convoy = Math.min(holdingAt(p), p.convoy + dt * speed)
  if (
    p.stage === 'defend' &&
    p.convoy >= convoyLimit(p.route) &&
    s.traffic.buses.every((bus) => bus.pos.x > level.width - 480) &&
    near('terminal', 300) &&
    !alive(s, 'counter').length &&
    !s.helicopters.some((h) => h.state === 'active') &&
    !s.bullets.some((b) => b.isEnemy)
  ) {
    p.stage = 'complete'
    s.savePending = true
  }
}

function impact(s: Operation, b: Bullet, hit: NonNullable<ReturnType<typeof traceShot>>) {
  const health = s.jeep.health
  const points = applyHit(hit, b)
  const bus =
    hit.kind === 'car' && b.isEnemy && s.progress.stage !== 'brief'
      ? s.traffic.buses.find((coach) => coach === hit.car)
      : undefined
  if (bus && bus.pos.x < level.width - 480) {
    s.busAlert[bus.index] = 3
    const hp = --s.progress.busHealth[bus.index]
    if (hp === 0) {
      // Keep the convoy slot for checkpoints, but clear physical and
      // projectile cover together so a surviving coach can pass.
      s.traffic.buses.splice(s.traffic.buses.indexOf(bus), 1)
      s.traffic.cars.splice(s.traffic.cars.indexOf(bus), 1)
      s.blasts.push({ pos: { ...bus.pos }, remaining: 1000 })
      radio(s, 'Bus ' + (bus.index + 1) + ' destroyed. Protect the last bus!')
      if (!s.traffic.buses.length) s.savePending = false
    } else radio(s, 'Bus ' + (bus.index + 1) + ' under fire!  ' + hp + '/' + busArmor)
  }
  const busLost = bus && !s.progress.busHealth[bus.index]
  const destroyed = hit.kind === 'actor' && hit.actor.state === 'exploding'
  if (destroyed && points > 0) {
    const count = s.streak.count + 1
    const award = points * Math.min(count, 4)
    s.streak = { count, until: s.progress.elapsed + streakSeconds, award }
    s.progress.points += award
  } else {
    s.progress.points += points
    if (s.jeep.health < health) s.streak.count = 0
  }
  if (destroyed && 'id' in hit.actor && typeof hit.actor.id === 'number') s.progress.defeated.push(hit.actor.id)
  if (destroyed && 'rotorAngle' in hit.actor) s.progress.defeated.push(gunshipId)
  s.debris.push(
    ...createImpactDebris(
      hit.point.x,
      hit.point.y,
      destroyed || busLost ? 15 : 4,
      ++s.sequence,
      hit.kind === 'wall' ? 'masonry' : 'metal',
    ),
  )
  if (s.debris.length > 320) s.debris.splice(0, s.debris.length - 320)
  if (destroyed && hit.kind === 'actor' && hit.actor === s.jeep) s.cues.push('death')
  else
    s.cues.push({
      sound:
        destroyed || busLost
          ? 'explosion'
          : hit.kind === 'actor' || bus
            ? 'tankHit'
            : hit.kind === 'car'
              ? 'ricochet'
              : 'debris',
      point: hit.point,
    })
}

function enemyShot(s: Operation, origin: Vector2, angle: number, actor: Tank | Helicopter) {
  if (s.bullets.filter((b) => b.isEnemy).length >= 6) return
  const scout = 'scout' in actor && actor.scout
  const speed = scout ? 174 : 'health' in actor ? 250 : 220
  s.bullets.push({
    pos: { ...origin },
    vel: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
    life: 2000,
    isEnemy: true,
  })
  actor.shootCooldown = scout ? 2150 : 2850
  actor.recoil = 1
  s.cues.push({ sound: 'tankShoot', point: origin })
}

// A bus can be several districts away. Compute sight lines there using
// its own nearby cover, excluding only the coach being aimed at.
function targets(s: Operation) {
  const jeep = { actor: s.jeep, cover: [...s.walls, ...trafficCover(s)] }
  const convoy =
    s.progress.stage === 'brief'
      ? []
      : s.traffic.buses
          .filter((bus) => bus.pos.x < level.width - 480)
          .map((actor) => {
            let walls: Wall[] | undefined
            return {
              actor,
              get cover() {
                if (!walls) {
                  walls = [...s.region.near(actor.pos, 730), ...trafficCover(s, actor)]
                  if (s.progress.route !== 'east') walls.push(eastGate)
                }
                return walls
              },
            }
          })
  function choose(origin: Vector2, flight = false) {
    const guardDistance = distance(s.jeep.pos, origin)
    let best = Infinity
    let target: typeof jeep | (typeof convoy)[number] = jeep
    for (const coach of convoy) {
      const d = distance(coach.actor.pos, origin)
      if (d >= best) continue
      // Nearby escorts can draw fire. The gunship will break away to
      // intercept an exposed convoy even beyond the jeep's camera.
      if (flight) {
        if (guardDistance < d + 80) continue
      } else if (
        d >= 400 ||
        (guardDistance < d + 70 && clear(origin, s.jeep.pos, jeep.cover)) ||
        !clear(origin, coach.actor.pos, coach.cover)
      )
        continue
      target = coach
      best = d
    }
    return target
  }
  return { choose, cover: [...jeep.cover, ...s.region.banks] }
}

function movePatrol(s: Operation, t: Patrol, dt: number, { choose, cover }: ReturnType<typeof targets>) {
  t.recoil = Math.max(0, t.recoil - 5 * dt)
  if (t.scout) {
    if (!pursue(s, t, dt)) {
      if (choose(t.pos).actor === s.jeep) {
        t.losTimeMs = 0
        return
      }
    }
  } else {
    const nearby = distance(t.pos, s.jeep.pos) < 520 || t.brain.evasion
    if (!nearby || !evade(t, s.tanks, s.jeep, s.bullets, cover, dt, s.region.sample, level)) moveLane(s, t, dt)
  }
  constrainTank(s, t)
  const target = choose(t.pos)
  if (distance(t.pos, target.actor.pos) > 440) {
    t.losTimeMs = 0
    return
  }
  const muzzle = aimTank(t, target.actor, s.tanks, target.cover, dt)
  if (muzzle) enemyShot(s, muzzle, t.turretAngle, t)
}

function moveLane(s: Operation, t: Patrol, dt: number) {
  const target = t.reverse ? t.a : t.b
  const range = distance(t.pos, target)
  // Keep a clean shot on a stopped jeep instead of blindly driving past
  // the intersection. Counterattack units still press on toward the ramp.
  if (
    t.group !== 'counter' &&
    t.losTimeMs > 500 &&
    t.shootCooldown < 850 &&
    Math.hypot(s.jeep.vel.x, s.jeep.vel.y) < 35 &&
    distance(t.pos, s.jeep.pos) < 400 &&
    clear(t.pos, s.jeep.pos, s.walls)
  ) {
    t.vel = { x: 0, y: 0 }
    return
  }
  if (range < 1) {
    if (t.group !== 'counter') t.reverse = !t.reverse
    else if (t.b.x === site('quay').x) t.b = { x: site('terminal').x - 155, y: site('terminal').y }
    t.vel = { x: 0, y: 0 }
  } else {
    // Patrols reverse down their lane. Only the assault column turns onto the quay.
    if (t.group === 'counter') t.angle = Math.atan2(target.y - t.pos.y, target.x - t.pos.x)
    const grip = tankTerrainSpeed(vehicleTerrain(t.pos, t.angle, 'tank', s.region.sample).roughness)
    const speed = (t.group === 'counter' ? 72 : 32) * grip
    t.vel = { x: ((target.x - t.pos.x) * speed) / range, y: ((target.y - t.pos.y) * speed) / range }
    const next = { x: t.pos.x + t.vel.x * dt, y: t.pos.y + t.vel.y * dt }
    if (distance(next, s.jeep.pos) < 42) t.vel = { x: 0, y: 0 }
    else t.pos = next
  }
}

// A traffic impact can knock a tank off its authored, clear patrol line.
function constrainTank(s: Operation, t: Patrol) {
  const obstacles = [...s.region.near(t.pos, 24), ...s.region.banks]
  if (s.progress.route !== 'east') obstacles.push(eastGate)
  for (const wall of obstacles) {
    const hit = civilianCircleContact(wallBox(wall), { pos: t.pos, radius: 23 })
    if (hit) {
      t.pos.x += hit.normal.x * hit.depth
      t.pos.y += hit.normal.y * hit.depth
    }
  }
}

function drive(s: Operation, input: Controls, dt: number) {
  const j = s.jeep,
    from = { ...j.pos },
    angle = j.angle
  s.speed = driveJeep(
    j,
    input,
    dt,
    vehicleTerrain(j.pos, j.angle, 'jeep', s.region.sample, s.region.jeepScale).roughness,
  )
  s.bump -= dt
  function push(x: number, y: number, depth: number, tank?: Patrol, material: CollisionMaterial = 'masonry') {
    const share = tank ? 1 / (1 + tankMass) : 0
    j.pos.x += x * depth * (1 - share)
    j.pos.y += y * depth * (1 - share)
    const closing = (j.vel.x - (tank?.vel.x ?? 0)) * x + (j.vel.y - (tank?.vel.y ?? 0)) * y
    if (tank) {
      // Armor yields less than a parked car. Transfer some momentum before
      // the tracks bite again and the driver returns to the patrol line.
      const shift = share * (depth - Math.min(0, closing) * 0.1)
      tank.pos.x -= x * shift
      tank.pos.y -= y * shift
    }
    if (closing < 0) {
      if (closing < -55 && s.bump <= 0) {
        s.impactStrength = clamp(-closing / 125, 0.22, 1)
        s.impactMaterial = tank ? 'armor' : material
        s.cues.push('bump')
        s.bump = 0.34
      }
      j.vel.x -= x * closing * (1 - share)
      j.vel.y -= y * closing * (1 - share)
    }
  }
  const cover = [...s.region.near(j.pos, 24), ...s.region.banks]
  if (s.progress.route !== 'east') cover.push(eastGate)
  stepTraffic(s, dt, busAt)
  for (let pass = 0; pass < 2; pass++) {
    for (const t of s.tanks)
      if (t.state === 'active') {
        const dx = j.pos.x - t.pos.x,
          dy = j.pos.y - t.pos.y,
          d = Math.hypot(dx, dy)
        if (d < 40 && d > 0) push(dx / d, dy / d, 40 - d, t)
      }
    for (const w of cover) {
      const contact = civilianCircleContact(wallBox(w), { pos: j.pos, radius: 12 })
      if (contact) push(contact.normal.x, contact.normal.y, contact.depth, undefined, w.impactMaterial)
    }
    j.pos.x = clamp(j.pos.x, 12, level.width - 12)
    j.pos.y = clamp(j.pos.y, 12, level.height - 12)
  }
  steerJeep(j, input.turn, dt, from, angle)
}

// Fixed steps keep contacts and release timing consistent across refresh rates.
export function stepOperation(s: Operation, input: Controls, dt: number) {
  const p = s.progress,
    j = s.jeep
  if (p.stage === 'complete' || dt <= 0 || !s.traffic.buses.length) return
  s.blasts = s.blasts.filter((blast) => (blast.remaining -= dt * 1000) > 0)
  for (const i of [0, 1]) s.busAlert[i] = Math.max(0, s.busAlert[i] - dt)
  s.messageTime -= dt
  s.debris = stepImpactDebris(s.debris, dt)
  if (j.state !== 'active') {
    j.explodeTime -= dt * 1000
    if (j.explodeTime <= 0) j.state = 'dead'
    return
  }
  p.elapsed += dt
  if (p.elapsed >= s.streak.until) s.streak.count = 0
  j.hitFlash = Math.max(0, j.hitFlash - dt * 1000)
  drive(s, input, dt)
  if (!s.trail.length || distance(s.trail[s.trail.length - 1], j.pos) > 45) {
    s.trail.push({ ...j.pos })
    if (s.trail.length > 600) s.trail.shift()
  }
  // Keep the entire player firing lane inside the local cover window.
  // Enemy rounds outside it query the scenery at the shell instead.
  if (distance(j.pos, s.wallCenter) > 100) {
    deployScouts(s)
    s.wallCenter = { ...j.pos }
    s.walls = s.region.near(j.pos, 960)
    if (p.route !== 'east') s.walls.push(eastGate)
  }
  s.reload -= dt
  if (input.tap || (input.shoot && s.reload <= 0)) {
    const b = launch(j),
      hit = traceShot(s, j.pos, b.pos, false)
    if (p.weapon >= 2) {
      b.vel.x *= 1.22
      b.vel.y *= 1.22
      b.life /= 1.22
    }
    if (hit) impact(s, b, hit)
    else s.bullets.push(b)
    s.cues.push('shoot')
    s.reload = REPEAT_SECONDS * (p.weapon >= 1 ? 0.7 : 1)
  }
  if (p.route && s.reserves.length) deployScouts(s)
  const contacts = targets(s)
  s.tanks = s.tanks.filter((t) => {
    if (t.state === 'exploding') return (t.explodeTime -= dt * 1000) > 0
    movePatrol(s, t, dt, contacts)
    return true
  })
  s.helicopters = s.helicopters.filter((h) => {
    if (h.state === 'exploding') return (h.explodeTime -= dt * 1000) > 0
    const target = contacts.choose(h.pos, true)
    s.contact.pos = { ...target.actor.pos }
    if (flyHelicopter(h, target.actor, s.contact, target.cover, dt, level)) enemyShot(s, h.pos, h.angle, h)
    return true
  })
  s.bullets = s.bullets.filter((b) => {
    const remote = b.isEnemy && distance(b.pos, s.wallCenter) > 850
    const walls = remote ? s.region.near(b.pos, 50) : s.walls
    if (remote && p.route !== 'east') walls.push(eastGate)
    const hit = advanceRound(remote ? { ...s, walls } : s, b, dt)
    if (hit) {
      impact(s, b, hit)
      return false
    }
    return b.life > 0
  })
  if (s.traffic.buses.length && j.state === 'active') {
    service(s, dt)
    objectives(s, dt)
  }
}
