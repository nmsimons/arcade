import type { Journey } from './errands.ts'
import type { Flight } from './flight.ts'
import { stand } from './footwork.ts'
import { pilot } from './pilot.ts'
import { highFace, traverse } from './traversal.ts'
import { outdoorPose } from './traversalPose.ts'

// Only the current pitch has a rig. Its inputs are deterministic, so on
// reload we can recover the exact grip, foot plants and mantle from a
// few seconds of stick input instead of serializing the graph of holds.
type Rig = { world: Flight; frame: number; jump: boolean }
const active = new WeakMap<Journey, Rig>()
const lean = { x: 0, y: -1, climb: 0.8, across: 0 }
const step = 1 / 60

function mount(f: Flight, j: Journey) {
  const { x, y, z } = j.path[j.next - 1]
  const climber = Object.assign(pilot(), { x, y, z, yaw: -Math.PI / 2, mode: 'walking' as const })
  stand(climber)
  // The pilot's interior, carried patient and equipment have no bearing
  // on the route up the crag. Leave the actual pilot completely alone.
  const world = { ...f, pilot: climber, rooms: undefined, carry: null, staff: [] }
  const rig = { world, frame: 0, jump: !highFace(world, 0, -1, lean) }
  active.set(j, rig)
  return rig
}

export function climbRock(f: Flight, a: Flight['staff'][number], j: Journey, dt: number) {
  const rig = active.get(j) ?? mount(f, j)
  const p = rig.world.pilot
  j.climbing! += dt
  const target = Math.round(j.climbing! / step)
  while (rig.frame < target) {
    traverse(rig.world, rig.jump && rig.frame < 36 ? { ...lean, jump: true } : lean, false, step, 8)
    rig.frame++
    if (p.travel.mode === 'ground') break
  }
  Object.assign(a, { x: p.x, y: p.y, z: p.z, yaw: p.yaw })
  if (p.travel.mode !== 'ground' || !rig.frame) return false
  active.delete(j)
  return true
}

export function rockPose(j: Journey) {
  const rig = active.get(j)
  if (rig) return outdoorPose(rig.world.pilot)
}
