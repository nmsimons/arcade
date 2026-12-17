import type { Match } from './match'
import { FIELD } from './physics.ts'
import type { Vehicle } from './physics'

// Keep poses, never video or entire physics/AI worlds. At half speed, the
// 60 Hz samples play at 30 fps. Reuse the same slots once the buffer fills.
const CAPACITY = 121
const PLAYBACK_HZ = 30
const HOLD_MS = 240

function copyCar(car: Vehicle) {
  return { ...car, pos: { ...car.pos }, vel: { ...car.vel } }
}

function newFrame(m: Match) {
  return {
    vehicle1: copyCar(m.vehicle1), vehicle2: copyCar(m.vehicle2),
    ball: { pos: { ...m.ball.pos }, vel: { ...m.ball.vel }, radius: m.ball.radius },
    bumpers: m.bumpers.map(b => ({ ...b })),
    appearance: { left: { ...m.appearance.left }, right: { ...m.appearance.right } },
    axis: { ...m.axis }, spin: 0, tick: 0,
    impact: null as Match['impact'], blueBoost: false, redBoost: false,
  }
}

type Frame = ReturnType<typeof newFrame>

function updateCar(to: Vehicle, from: Vehicle) {
  Object.assign(to.pos, from.pos)
  Object.assign(to.vel, from.vel)
  to.angle = from.angle
  to.wheelAngle = from.wheelAngle
}

export class Highlights {
  private frames: Frame[] = []
  private cursor = 0
  banked = false
  playing = false
  elapsed = 0

  record(m: Match) {
    const f = this.frames[this.cursor] ??= newFrame(m)
    updateCar(f.vehicle1, m.vehicle1)
    updateCar(f.vehicle2, m.vehicle2)
    Object.assign(f.ball.pos, m.ball.pos)
    Object.assign(f.ball.vel, m.ball.vel)
    for (let i = 0; i < f.bumpers.length; i++) f.bumpers[i].hitTimer = m.bumpers[i].hitTimer
    Object.assign(f.appearance.left, m.appearance.left)
    Object.assign(f.appearance.right, m.appearance.right)
    Object.assign(f.axis, m.axis)
    f.tick = m.tick
    f.spin = m.spin
    f.impact = m.impact && { ...m.impact }
    f.blueBoost = m.boost.activeRemaining > 0
    f.redBoost = m.ai.boost.activeRemaining > 0
    this.cursor = (this.cursor + 1) % CAPACITY
  }

  get duration() {
    return (this.frames.length - 1) * 1000 / PLAYBACK_HZ + HOLD_MS
  }

  start(golden: boolean) {
    const last = this.frames.at(this.cursor - 1)
    if (!last || this.frames.length < 30) return false
    this.playing = golden || this.banked || Math.hypot(last.ball.vel.x, last.ball.vel.y) >= 320
    return this.playing
  }

  get frame() {
    if (!this.playing) return null
    const i = Math.min(this.frames.length - 1, Math.floor(this.elapsed * PLAYBACK_HZ / 1000))
    return this.frames[(this.cursor + i) % this.frames.length]
  }

  // A single fixed shot fits the whole ball path and the goal, without
  // whipping the camera back and forth after a bank.
  framing(width: number, height: number, baseZoom: number) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
    for (const { ball: { pos } } of this.frames) {
      left = Math.min(left, pos.x)
      right = Math.max(right, pos.x)
      top = Math.min(top, pos.y)
      bottom = Math.max(bottom, pos.y)
    }
    const usable = Math.max(80, height - 160)
    const zoom = Math.min(baseZoom * .8, width / (right - left + 300), usable / (bottom - top + 300))
    // Place the net near the edge while keeping the full path in shot.
    // Wider screens may already show the entire field.
    const margin = width / (2 * zoom) - 170
    const center = (FIELD.left + FIELD.right) / 2
    const reach = Math.max(0, center - margin)
    const x = Math.max(center - reach, Math.min(center + reach, (left + right) / 2))
    return { x, y: (top + bottom) / 2 - 20 / zoom, zoom }
  }
}
