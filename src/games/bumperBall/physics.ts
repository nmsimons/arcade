import { ROADSTER } from './cars.ts'
import type { Chassis } from './cars'

export type Vector2 = { x: number; y: number }
export type Vehicle = {
  pos: Vector2
  vel: Vector2
  angle: number
  wheelAngle: number
  handbrake?: number
  chassis?: Chassis
  side: 'left' | 'right'
}

export type Ball = {
  pos: Vector2
  vel: Vector2
  radius: number
}

export type Bumper = {
  pos: Vector2
  radius: number
  hitTimer: number
}

export type Goal = {
  pos: Vector2
  height: number
  depth: number
  postRadius: number
  side: 'left' | 'right'
}

export const FIELD = { left: 0, right: 1600, top: 0, bottom: 1000 } as const
export const CENTER = { x: (FIELD.left + FIELD.right) / 2, y: (FIELD.top + FIELD.bottom) / 2 }
export const BALL_RADIUS = 30
export const VEHICLE_RADIUS = 15
export const BALL_DRAG = 0.995
export const MAX_BALL_SPEED = 600
export const TURN_RATE = 4
export const ACCELERATION = ROADSTER.acceleration

export const segmentDistanceToPoint = (ax: number, ay: number, bx: number, by: number, px: number, py: number) => {
  const abx = bx - ax
  const aby = by - ay
  const apx = px - ax
  const apy = py - ay
  const ab2 = abx * abx + aby * aby
  if (ab2 <= 0.0001) return Math.hypot(apx, apy)
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / ab2))
  const cx = ax + abx * t
  const cy = ay + aby * t
  return Math.hypot(px - cx, py - cy)
}

export function createArena() {
  const field = FIELD

  const fieldWidth = field.right - field.left
  const fieldHeight = field.bottom - field.top
  const centerX = (field.left + field.right) / 2
  const centerY = (field.top + field.bottom) / 2

  // Generate bumpers in a pattern
  const bumpers: Bumper[] = []
  const bumperRadius = 20

  // Center circle bumper (just visual, the center is open)
  // Add bumpers in strategic positions

  // Top row
  bumpers.push({ pos: { x: centerX - fieldWidth * 0.25, y: field.top + fieldHeight * 0.25 }, radius: bumperRadius, hitTimer: 0 })
  bumpers.push({ pos: { x: centerX + fieldWidth * 0.25, y: field.top + fieldHeight * 0.25 }, radius: bumperRadius, hitTimer: 0 })

  // Middle row (flanking center)
  bumpers.push({ pos: { x: centerX - fieldWidth * 0.15, y: centerY }, radius: bumperRadius, hitTimer: 0 })
  bumpers.push({ pos: { x: centerX + fieldWidth * 0.15, y: centerY }, radius: bumperRadius, hitTimer: 0 })

  // Bottom row
  bumpers.push({ pos: { x: centerX - fieldWidth * 0.25, y: field.bottom - fieldHeight * 0.25 }, radius: bumperRadius, hitTimer: 0 })
  bumpers.push({ pos: { x: centerX + fieldWidth * 0.25, y: field.bottom - fieldHeight * 0.25 }, radius: bumperRadius, hitTimer: 0 })

  // Side bumpers near goals
  bumpers.push({ pos: { x: field.left + fieldWidth * 0.15, y: field.top + fieldHeight * 0.35 }, radius: bumperRadius, hitTimer: 0 })
  bumpers.push({ pos: { x: field.left + fieldWidth * 0.15, y: field.bottom - fieldHeight * 0.35 }, radius: bumperRadius, hitTimer: 0 })
  bumpers.push({ pos: { x: field.right - fieldWidth * 0.15, y: field.top + fieldHeight * 0.35 }, radius: bumperRadius, hitTimer: 0 })
  bumpers.push({ pos: { x: field.right - fieldWidth * 0.15, y: field.bottom - fieldHeight * 0.35 }, radius: bumperRadius, hitTimer: 0 })

  const goals: Goal[] = [
    { pos: { x: field.left, y: centerY }, height: 260, depth: 90, postRadius: 7, side: 'left' },
    { pos: { x: field.right, y: centerY }, height: 260, depth: 90, postRadius: 7, side: 'right' },
  ]

  return { field, bumpers, goals }
}

/** Score only when the whole ball crosses outward through the open goal mouth. */
export function crossedGoal(goal: Goal, from: Vector2, to: Vector2, radius: number) {
  const sign = goal.side === 'left' ? -1 : 1
  const before = (from.x - goal.pos.x) * sign, after = (to.x - goal.pos.x) * sign
  if (before > radius || after <= radius || after <= before) return false
  const t = (radius - before) / (after - before)
  const y = from.y + (to.y - from.y) * t
  // A ball rolling flush along the inside of the side net is still in play.
  return Math.abs(y - goal.pos.y) <= goal.height / 2 - goal.postRadius - radius
}

/** Shared by the match and AI: end-wall openings, round posts and solid net pockets. */
export function resolveFieldBoundary(body: { pos: Vector2; vel: Vector2 }, radius: number,
  goals: readonly Goal[], restitution = 0.8) {
  const { pos, vel } = body
  // Most shot simulations never reach an end wall. Skip post and pocket
  // work only when the entire body clears even the largest post.
  const margin = radius + Math.max(goals[0]?.postRadius ?? 0, goals[1]?.postRadius ?? 0)
  if (pos.x > FIELD.left + margin && pos.x < FIELD.right - margin
    && pos.y >= FIELD.top + radius && pos.y <= FIELD.bottom - radius) return false
  let hit = false
  const bound = (axis: 'x' | 'y', limit: number, direction: -1 | 1) => {
    if ((pos[axis] - limit) * direction <= 0) return
    pos[axis] = limit
    if (vel[axis] * direction > 0) { vel[axis] *= -restitution; hit = true }
  }
  for (const side of ['left', 'right'] as const) {
    const sign = side === 'left' ? -1 : 1
    const edge = FIELD[side]
    const goal = goals.find(g => g.side === side)
    const inMouth = goal && Math.abs(pos.y - goal.pos.y) < goal.height / 2
    bound('x', edge + (inMouth ? sign * (goal.depth - radius) : -sign * radius), sign)
    if (!goal) continue
    // Once behind the goal line, the side net contains cars as well as the ball.
    if ((pos.x - edge) * sign > 0) {
      const clearance = goal.height / 2 - goal.postRadius - radius
      bound('y', goal.pos.y - clearance, -1)
      bound('y', goal.pos.y + clearance, 1)
    }
    for (const end of [-1, 1]) {
      const dx = pos.x - edge, dy = pos.y - (goal.pos.y + end * goal.height / 2)
      const distance = Math.hypot(dx, dy), clearance = radius + goal.postRadius
      if (distance >= clearance) continue
      const nx = distance > 0 ? dx / distance : -sign
      const ny = distance > 0 ? dy / distance : 0
      pos.x += nx * (clearance - distance); pos.y += ny * (clearance - distance)
      const intoPost = vel.x * nx + vel.y * ny
      if (intoPost < 0) {
        vel.x -= (1 + restitution) * intoPost * nx
        vel.y -= (1 + restitution) * intoPost * ny
        hit = true
      }
    }
  }
  bound('y', FIELD.top + radius, -1)
  bound('y', FIELD.bottom - radius, 1)
  return hit
}

/** Resolve the same pinball rebound in the live arena and both AI forecasts.
 * The caller owns lights and sounds, so forecasts can share the real fixtures. */
export function reboundBall(pos: Vector2, vel: Vector2, radius: number, bumper: Bumper) {
  const dx = pos.x - bumper.pos.x, dy = pos.y - bumper.pos.y
  const clearance = radius + bumper.radius
  if (dx * dx + dy * dy >= clearance * clearance) return false
  const distance = Math.hypot(dx, dy)
  if (!distance) return false
  const nx = dx / distance, ny = dy / distance
  pos.x += nx * (clearance - distance)
  pos.y += ny * (clearance - distance)
  const dot = vel.x * nx + vel.y * ny
  vel.x -= 2.5 * dot * nx
  vel.y -= 2.5 * dot * ny
  vel.x += nx * 150
  vel.y += ny * 150
  return true
}

export interface PhysicsWorld {
  field: typeof FIELD
  vehicle1: Vehicle
  vehicle2: Vehicle
  ball: Ball
  bumpers: Bumper[]
  goals: Goal[]
}
export interface PhysicsSounds {
  bump(): void
  kick(vehicle: Vehicle, closingSpeed: number): void
  wallBounce(): void
  collision?(vehicle: Vehicle, nx: number, ny: number, speed: number): void
  bank?(): void
}
const SILENT: PhysicsSounds = { bump() {}, kick() {}, wallBounce() {} }
/** Shared by the live match and deterministic opponent trials. Mutates bodies in place. */
export function stepPhysics(world: PhysicsWorld, dt: number, sounds: PhysicsSounds = SILENT): Goal | undefined {
  // A burst and an oncoming ball can cross between frames. Keep their relative
  // travel below a collision radius. Apply one tick of drag and grip
  // across all collision substeps. The match runs at 60 ticks per second.
  const carSpeed = Math.max(Math.hypot(world.vehicle1.vel.x, world.vehicle1.vel.y), Math.hypot(world.vehicle2.vel.x, world.vehicle2.vel.y))
  const ballSpeed = Math.hypot(world.ball.vel.x, world.ball.vel.y)
  const steps = Math.max(1, Math.ceil(Math.max(carSpeed * 2, carSpeed + ballSpeed) * dt / 20))
  for (let i = 0; i < steps; i++) {
    const goal = advancePhysics(world, dt / steps, sounds, 1 / steps)
    if (goal) return goal
  }
}

function advancePhysics(world: PhysicsWorld, dt: number, sounds: PhysicsSounds, ticks: number): Goal | undefined {
  const { vehicle1, vehicle2, ball, bumpers, goals } = world
  const vRadius = VEHICLE_RADIUS
  const updateVehiclePhysics = (vehicle: Vehicle) => {
    // Drift physics
    const speed = Math.hypot(vehicle.vel.x, vehicle.vel.y)
    const brake = vehicle.handbrake ?? 0
    const frameGrip = Math.max(0.02, 0.08 - speed * 0.0003) * (1 - .92 * brake)
    const gripFactor = ticks === 1 ? frameGrip : 1 - Math.pow(1 - frameGrip, ticks)
    const facingX = Math.cos(vehicle.angle)
    const facingY = Math.sin(vehicle.angle)
    const dot = vehicle.vel.x * facingX + vehicle.vel.y * facingY
    vehicle.vel.x += (facingX * dot - vehicle.vel.x) * gripFactor
    vehicle.vel.y += (facingY * dot - vehicle.vel.y) * gripFactor

    // Lock the rear wheels: stronger braking along the car's axis, while
    // sideways momentum carries it through the slide.
    if (brake) {
      const drag = dot * (1 - Math.pow(1 - .052 * brake, ticks))
      vehicle.vel.x -= facingX * drag
      vehicle.vel.y -= facingY * drag
    }
    const friction = Math.pow(vehicle.chassis?.drag ?? ROADSTER.drag, ticks)
    vehicle.vel.x *= friction
    vehicle.vel.y *= friction

    // Animate wheels
    vehicle.wheelAngle += speed * dt * 0.3

    // Move vehicle
    vehicle.pos.x += vehicle.vel.x * dt
    vehicle.pos.y += vehicle.vel.y * dt

    const vx = vehicle.vel.x, vy = vehicle.vel.y
    if (resolveFieldBoundary(vehicle, vRadius, goals, 0.5)) {
      const dx = vx - vehicle.vel.x, dy = vy - vehicle.vel.y
      const impulse = Math.hypot(dx, dy)
      if (impulse > 1) sounds.collision?.(vehicle, dx / impulse, dy / impulse, impulse / 1.5)
    }

    // Bumper collision
    for (const bumper of bumpers) {
      const dx = vehicle.pos.x - bumper.pos.x
      const dy = vehicle.pos.y - bumper.pos.y
      const dist = Math.hypot(dx, dy)
      const minDist = vRadius + bumper.radius
      if (dist < minDist && dist > 0) {
        const nx = dx / dist
        const ny = dy / dist
        const push = minDist - dist
        vehicle.pos.x += nx * push
        vehicle.pos.y += ny * push
        const dotV = vehicle.vel.x * nx + vehicle.vel.y * ny
        vehicle.vel.x -= 2.2 * dotV * nx
        vehicle.vel.y -= 2.2 * dotV * ny
        const boostSpeed = 120
        vehicle.vel.x += nx * boostSpeed
        vehicle.vel.y += ny * boostSpeed
        bumper.hitTimer = 200
        sounds.collision?.(vehicle, -nx, -ny, -dotV)
        sounds.bump()
      }
    }
  }

  // Update both vehicles
  updateVehiclePhysics(vehicle1)
  updateVehiclePhysics(vehicle2)

  // Vehicle-Vehicle collision
  const v1v2Dx = vehicle2.pos.x - vehicle1.pos.x
  const v1v2Dy = vehicle2.pos.y - vehicle1.pos.y
  const v1v2Dist = Math.hypot(v1v2Dx, v1v2Dy)
  const v1v2MinDist = vRadius * 2
  if (v1v2Dist < v1v2MinDist && v1v2Dist > 0) {
    const nx = v1v2Dx / v1v2Dist
    const ny = v1v2Dy / v1v2Dist
    // Split overlap and velocity change by inverse mass. Equal cars
    // keep the original half-separation and 0.8 impulse per side.
    const m1 = vehicle1.chassis?.weight ?? 1, m2 = vehicle2.chassis?.weight ?? 1
    const share1 = m2 / (m1 + m2), share2 = m1 / (m1 + m2)
    const push = v1v2MinDist - v1v2Dist
    vehicle1.pos.x -= nx * push * share1
    vehicle1.pos.y -= ny * push * share1
    vehicle2.pos.x += nx * push * share2
    vehicle2.pos.y += ny * push * share2

    // Exchange momentum
    const relVelX = vehicle1.vel.x - vehicle2.vel.x
    const relVelY = vehicle1.vel.y - vehicle2.vel.y
    const relVelDot = relVelX * nx + relVelY * ny
    if (relVelDot > 0) {
      vehicle1.vel.x -= relVelDot * nx * (1.6 * share1)
      vehicle1.vel.y -= relVelDot * ny * (1.6 * share1)
      vehicle2.vel.x += relVelDot * nx * (1.6 * share2)
      vehicle2.vel.y += relVelDot * ny * (1.6 * share2)
      sounds.collision?.(vehicle2, -nx, -ny, relVelDot)
      sounds.bump()
    }
  }

  // Ball physics
  const prevBallPos = { x: ball.pos.x, y: ball.pos.y }
  const ballFriction = Math.pow(BALL_DRAG, ticks) // Very low friction on ball
  ball.vel.x *= ballFriction
  ball.vel.y *= ballFriction
  ball.pos.x += ball.vel.x * dt
  ball.pos.y += ball.vel.y * dt

  if (resolveFieldBoundary(ball, ball.radius, goals)) sounds.wallBounce()

  // Ball collision with bumpers
  for (const bumper of bumpers) {
    bumper.hitTimer = Math.max(0, bumper.hitTimer - dt * 1000)
    if (reboundBall(ball.pos, ball.vel, ball.radius, bumper)) {
      bumper.hitTimer = 200
      sounds.bank?.()
      sounds.bump()
    }
  }

  // Vehicle-Ball collision helper (vRadius defined above)
  const handleVehicleBallCollision = (vehicle: Vehicle) => {
    const bvDx = ball.pos.x - vehicle.pos.x
    const bvDy = ball.pos.y - vehicle.pos.y
    const bvDist = Math.hypot(bvDx, bvDy)
    const bvMinDist = ball.radius + vRadius
    if (bvDist < bvMinDist && bvDist > 0) {
      const nx = bvDx / bvDist
      const ny = bvDy / bvDist
      const push = bvMinDist - bvDist
      ball.pos.x += nx * push
      ball.pos.y += ny * push

      const relVelX = vehicle.vel.x - ball.vel.x
      const relVelY = vehicle.vel.y - ball.vel.y
      const relVelDot = relVelX * nx + relVelY * ny

      if (relVelDot > 0) {
        // The stock car weighs six balls. Preserve the arcade spring's
        // relative rebound (1.8 + .3) while redistributing recoil.
        const mass = (vehicle.chassis?.weight ?? 1) * 6
        const recoil = 2.1 / (mass + 1)
        const kickPower = 2.1 - recoil
        ball.vel.x += relVelDot * nx * kickPower
        ball.vel.y += relVelDot * ny * kickPower
        vehicle.vel.x -= relVelDot * nx * recoil
        vehicle.vel.y -= relVelDot * ny * recoil
        sounds.kick(vehicle, relVelDot)
      }
    }
  }

  handleVehicleBallCollision(vehicle1)
  handleVehicleBallCollision(vehicle2)

  // A final contact can push the ball across the line in this same substep.
  if (resolveFieldBoundary(ball, ball.radius, goals)) sounds.wallBounce()
  for (const goal of goals) if (crossedGoal(goal, prevBallPos, ball.pos, ball.radius)) return goal

  // Limit ball speed
  const ballSpeed = Math.hypot(ball.vel.x, ball.vel.y)
  const maxBallSpeed = MAX_BALL_SPEED
  if (ballSpeed > maxBallSpeed) {
    ball.vel.x = (ball.vel.x / ballSpeed) * maxBallSpeed
    ball.vel.y = (ball.vel.y / ballSpeed) * maxBallSpeed
  }
}
