import { SIMULATION_STEP } from './simulationClock.ts'
import type { Rock, Ship, V3, Vector2 } from './types'

type Body = { pos: Vector2 }
type Sample = { x: number; y: number; tick: number; rot?: V3 }

/** Display interpolation for refresh rates above the physics clock. Sample
 * the last two *completed* poses so the camera never predicts through a wall.
 * 60 Hz and slower displays keep their existing zero-buffer path. */
export class FlightMotion {
  private samples = new WeakMap<Body, Sample>()
  private tick = 0
  private angle = 0
  private lastFastFrame = -Infinity
  private fraction = 1

  active(timestamp: number, frameSeconds: number, flying: boolean) {
    if (!flying) { this.lastFastFrame = -Infinity; this.tick++; return false }
    if (frameSeconds > 0 && frameSeconds < SIMULATION_STEP * .85) this.lastFastFrame = timestamp
    // Keep the buffer across occasional missed frames on a fast display.
    if (timestamp - this.lastFastFrame < 250) return true
    this.tick++
    return false
  }

  private capture(body: Body) {
    let sample = this.samples.get(body)
    if (!sample) { sample = {x:0,y:0,tick:0}; this.samples.set(body,sample) }
    sample.x = body.pos.x
    sample.y = body.pos.y
    sample.tick = this.tick
    return sample
  }

  beforeStep(ship: Ship, rocks: Rock[], cargo: Record<string, Body>) {
    this.tick++
    this.capture(ship)
    this.angle = ship.angle
    for (const rock of rocks) {
      const sample = this.capture(rock)
      const rot = sample.rot ??= [0,0,0]
      for (let i=0; i<3; i++) rot[i] = rock.rot[i]
    }
    for (const id in cargo) this.capture(cargo[id])
  }

  position(body: Body) {
    const sample = this.samples.get(body)
    if (!sample || sample.tick !== this.tick) return body.pos
    const dx = body.pos.x - sample.x, dy = body.pos.y - sample.y
    // A teleport, rescue or respawn must never sweep across the station.
    if (dx*dx + dy*dy > 32*32) return body.pos
    return { x: sample.x + dx * this.fraction, y: sample.y + dy * this.fraction }
  }

  rotation(rock: Rock): V3 {
    const sample = this.samples.get(rock)
    if (!sample?.rot || sample.tick !== this.tick) return rock.rot
    const from = sample.rot
    const lerp = (i: number) => from[i] + (rock.rot[i] - from[i]) * this.fraction
    return [lerp(0),lerp(1),lerp(2)]
  }

  ship(ship: Ship, seconds: number): Ship {
    this.fraction = seconds / SIMULATION_STEP
    const pos = this.position(ship)
    if (pos === ship.pos) return ship
    const turn = ship.angle - this.angle
    return { ...ship, pos, angle: this.angle + Math.atan2(Math.sin(turn),Math.cos(turn)) * this.fraction }
  }
}
