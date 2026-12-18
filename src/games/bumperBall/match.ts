import { ROADSTER } from './cars.ts'
import { createAiMemory, driveComputer, advanceComputerBoost } from './ai.ts'
import type { Opponent } from './ai'
import { Highlights } from './highlights.ts'
import { createBoost, startBoost, updateBoost } from './boost.ts'
import { createVehicleAppearance, stepVehicleAppearance } from './appearance.ts'
import { TURN_RATE, VEHICLE_RADIUS, BALL_RADIUS, CENTER, createArena, stepPhysics } from './physics.ts'
import type { Ball, Goal, PhysicsSounds, Vehicle } from './physics'

export const MATCH_TIME_MS = 180_000
export const CELEBRATION_MS = 1500

// Rotate the line of scrimmage after goals. Both drivers start 150 units
// out and face the center, with a straight opening on every fresh match.
const OPENINGS = [0, .4, -.6, 0, -.4, .6]

function car(side: Vehicle['side'], opening: number): Vehicle {
  const angle = (side === 'left' ? 0 : Math.PI) + opening
  return {
    side, angle, wheelAngle: 0, vel: { x: 0, y: 0 },
    pos: { x: CENTER.x - 150 * Math.cos(angle), y: CENTER.y - 150 * Math.sin(angle) },
  }
}

type Impact = { x: number; y: number; angle: number; side: Vehicle['side']; strength: number; age: number }

export type Mark = { tick: number; x: number; y: number; angle: number; intensity: number; side: Vehicle['side'] }

export function kickoff(goalsScored = 0, opponent: Opponent = 'Classic', chassis = ROADSTER) {
  const opening = OPENINGS[goalsScored % OPENINGS.length]
  return {
    ...createArena(),
    vehicle1: car('left', opening), vehicle2: { ...car('right', opening), chassis },
    ball: { pos: { ...CENTER }, vel: { x: 0, y: 0 }, radius: BALL_RADIUS },
    ai: createAiMemory(opponent), boost: createBoost(chassis.cooldown),
    tick: 0, zoom: 1, pendingBrake: 0, highlights: new Highlights(),
    nextChance: 0, nextMiss: 0,
    marks: [] as Mark[],
    appearance: { left: createVehicleAppearance(), right: createVehicleAppearance() },
    impact: null as Impact | null,
    spin: 0, axis: { x: 0, y: 1, z: 0 },
    computerDriving: false,
    pendingTime: 0, pendingTurn: 0, pendingDrive: 0, pendingBoost: false,
  }
}

export type Match = ReturnType<typeof kickoff>
type Controls = { turn: number; forward: number; reverse: number; boost: boolean; brake?: boolean }
type MatchSounds = PhysicsSounds & { boost(): void; chance?(): void; nearMiss?(): void }

export function rollBall(match: Match, dt: number) {
  const { vel, radius } = match.ball
  const speed = Math.hypot(vel.x, vel.y)
  if (speed < 0.5) return
  match.axis.x = -vel.y / speed
  match.axis.y = vel.x / speed
  match.spin += speed / radius * dt
}

const TICK = 1 / 60
export const MARK_LIFE = 144

// Drag slows both axes equally, so the projected crossing stays fixed
// until a car, post or wall redirects the shot.
function wideOfGoal(ball: Ball, goal: Goal) {
  const time = (goal.pos.x - ball.pos.x) / ball.vel.x
  return Math.abs(ball.pos.y + ball.vel.y * time - goal.pos.y) - goal.height / 2
}

function approachingGoal({ ball, goals, tick, nextMiss, nextChance }: Match) {
  const speed = Math.abs(ball.vel.x)
  // Follow a shot through normal rolling drag once the crowd has risen.
  if (tick < nextMiss || speed < (tick < nextChance ? 50 : 90)) return
  const goal = goals[ball.vel.x < 0 ? 0 : 1]
  const distance = (goal.pos.x - ball.pos.x) * Math.sign(ball.vel.x)
  if (distance < 0 || distance > 350 || distance > speed * 1.15) return
  if (wideOfGoal(ball, goal) <= 2 * ball.radius) return goal
}

function reactToShot(match: Match, target: Goal, sounds: MatchSounds) {
  const { ball, tick } = match
  const direction = target.side === 'left' ? -1 : 1
  const distance = (target.pos.x - ball.pos.x) * direction
  if (distance < 0) return
  const speed = ball.vel.x * direction
  // A save can turn a shot sideways without reversing it. Resolve the
  // attempt once, even if the rebound immediately hits another post.
  if (speed <= 0 || wideOfGoal(ball, target) > 2 * ball.radius + 1) {
    if (distance < 210) {
      sounds.nearMiss?.()
      match.nextMiss = tick + 3 / TICK
    }
  } else if (tick >= match.nextChance && distance > speed * .22) {
    sounds.chance?.()
    match.nextChance = tick + 3 / TICK
  }
}

function recordMotion(match: Match) {
  const { vehicle1, vehicle2, tick, marks } = match
  const speed = Math.hypot(vehicle2.vel.x, vehicle2.vel.y)
  const target = 1 - .17 * Math.max(0, Math.min(1, (speed - 205) / 125))
  match.zoom += (target - match.zoom) * (target < match.zoom ? .105 : .048)
  if (1 - match.zoom < .0001) match.zoom = 1
  if (tick % 2) return
  while (marks.length && tick - marks[0].tick >= MARK_LIFE) marks.shift()
  for (const car of [vehicle1, vehicle2]) {
    const { angle, vel, pos, side } = car
    const sideways = Math.abs(vel.x * Math.sin(angle) - vel.y * Math.cos(angle))
    const slip = Math.max(sideways - 54, (car.handbrake ?? 0) * (Math.hypot(vel.x, vel.y) - 30))
    if (slip > 0) marks.push({ tick, x: pos.x, y: pos.y, angle, side, intensity: Math.min(1, slip / 90) })
  }
}

/** Use the opponent trials' fixed tick for both drivers. Accumulate analog
 * input across partial frames and preview pendingTurn on the blue car so
 * steering stays responsive even between ticks on high-refresh displays. */
export function driveMatch(match: Match, input: Controls, seconds: number, sounds: MatchSounds) {
  const { vehicle1: cpu, vehicle2: player, boost, ai, appearance, ball } = match
  const dt = TICK
  if (input.boost && !boost.activeRemaining && !boost.cooldownRemaining) match.pendingBoost = true
  const contacts: PhysicsSounds = {
    bump: () => sounds.bump(),
    bank() { match.highlights.banked = true },
    wallBounce() {
      match.highlights.banked = true
      sounds.wallBounce()
    },
    collision(vehicle, nx, ny, speed) {
      if (speed < 55) return
      match.impact = {
        x: vehicle.pos.x + nx * VEHICLE_RADIUS, y: vehicle.pos.y + ny * VEHICLE_RADIUS,
        side: vehicle.side, strength: Math.min(1, speed / 300), angle: Math.atan2(ny, nx), age: 0,
      }
    },
    kick(vehicle, closingSpeed) {
      // Compressing a ball against the rail can produce a stream of tiny
      // corrections. Only a distinct strike should sound or light up.
      if (closingSpeed < 12) return
      match.highlights.banked = false
      const angle = Math.atan2(ball.pos.y - vehicle.pos.y, ball.pos.x - vehicle.pos.x)
      match.impact = {
        x: vehicle.pos.x + Math.cos(angle) * VEHICLE_RADIUS,
        y: vehicle.pos.y + Math.sin(angle) * VEHICLE_RADIUS,
        side: vehicle.side, strength: Math.min(1, closingSpeed / 300), angle, age: 0,
      }
      sounds.kick(vehicle, closingSpeed)
    },
  }
  while (seconds > 0) {
    const slice = Math.min(dt - match.pendingTime, seconds)
    const speed = input.brake ? Math.hypot(player.vel.x, player.vel.y) : 0
    const slide = Math.min(1, speed / 120)
    match.pendingTurn += input.turn * (TURN_RATE + 2.6 * slide) * slice
    if (input.brake) match.pendingBrake += slice
    match.pendingDrive += (input.forward - input.reverse * .5) * player.chassis.acceleration * slice
    match.pendingTime += slice
    seconds -= slice
    if (match.pendingTime < dt - 1e-10) break
    match.pendingTime = 0
    match.tick++
    player.handbrake = Math.min(1, match.pendingBrake / dt)
    match.pendingBrake = 0
    if (match.impact) {
      match.impact.age += dt
      if (match.impact.age > .24) match.impact = null
    }
    const previousCpu = { angle: cpu.angle, vel: { ...cpu.vel } }
    const previousPlayer = { angle: player.angle, vel: { ...player.vel } }
    match.computerDriving = driveComputer(match, ai, dt)
    if (advanceComputerBoost(match, ai, dt)) sounds.boost()
    player.angle += match.pendingTurn
    const drive = match.pendingDrive
    match.pendingTurn = 0
    match.pendingDrive = 0
    player.vel.x += Math.cos(player.angle) * drive
    player.vel.y += Math.sin(player.angle) * drive
    if (match.pendingBoost && startBoost(boost, player)) sounds.boost()
    match.pendingBoost = false
    updateBoost(boost, player, dt)

    const target = approachingGoal(match)
    const goal = stepPhysics(match, dt, contacts)
    if (target && !goal) reactToShot(match, target, sounds)
    stepVehicleAppearance(appearance.left, cpu, previousCpu, dt)
    stepVehicleAppearance(appearance.right, player, previousPlayer, dt)
    rollBall(match, dt)
    recordMotion(match)
    match.highlights.record(match)
    if (goal) return goal
  }
}
