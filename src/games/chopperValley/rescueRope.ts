import type { Flight, Controls } from './flight.ts'
import type { Mesh } from './geometry.ts'
import type { Rescue } from './rescue.ts'
import { drawLifeline, traceLine } from './abseil.ts'
import { outdoorPose } from './traversalPose.ts'
import { lower, traverse, traversal, footing } from './traversal.ts'
import { footwork, stand, stepToMark } from './footwork.ts'
import { summit } from './summit.ts'
import { footbridge } from './footbridge.ts'
import { notify } from './daybook.ts'

type Person = Flight['staff'][number]
const edge = summit.y - 0.32

// Run the ordinary lower, hang and abseil solvers for both climbers.
// Each gets separate hand contacts, rope tension and foot plants. Only
// the pull on the stick is shared. No second actor enters the valley.
const partners = new WeakMap<Person, Flight['pilot']>()
export function partnerPose(m: Mesh, a: Person) {
  const other = partners.get(a)
  if (!other) return
  if (other.travel.lifeline) drawLifeline(m, other.travel.lifeline)
  return outdoorPose(other)
}

export function beginDescent(f: Flight, r: Rescue, a: Person) {
  r.stage = 'rig'
  r.rigging = 0
  r.side = f.pilot.x < a.x ? -1 : 1
  f.day!.until = f.time
}

function belay(world: Flight, climb: number, dt: number) {
  const p = world.pilot,
    t = p.travel
  if (t.mode !== 'ground') {
    // Step over the edge and take up the slack before handing control
    // back. Both people stay clipped in until they have a firm footing.
    const drive = t.descent ? Math.min(climb, Math.max(0, t.descent.travel - 0.26)) : -1
    traverse(world, { x: 0, y: 0, across: 0, climb: drive }, false, dt, 0)
  }
  if (t.descent || t.lifeline) traceLine(p, outdoorPose(p), dt)
}

export function guideDescent(f: Flight, r: Rescue, a: Person, input: Controls, dt: number) {
  const p = f.pilot
  const other = partners.get(a)
  if (!other) {
    const mark = { x: summit.x + 1.81, y: edge, yaw: -Math.PI / 2 }
    const ready = stepToMark(a, mark, dt, (x, y) => footing(f, x, y, a.z, a))
    const pilotReady = stepToMark(p, { ...mark, x: mark.x + 1.25 * r.side! }, dt, (x, y) =>
      footing(f, x, y, p.z),
    )
    r.rigging = (r.rigging ?? 0) + dt
    if (ready && pilotReady) {
      const partner = {
        ...p,
        ...footwork(),
        floor: a.floor,
        x: a.x,
        y: a.y,
        z: a.z,
        yaw: a.yaw,
        travel: traversal(),
      }
      stand(partner)
      const world = { ...f, pilot: partner, staff: f.staff.filter((person) => person !== a) }
      if (lower(world, 0, 1) && lower(f, 0, 1)) {
        partners.set(a, partner)
        r.stage = 'descent'
        r.rigging = 0
        return true
      }
    }
    if (r.rigging > 3.5) {
      r.stage = 'search'
      notify(f.day!, f.time, 'Clear the foot of the wall before lowering')
    }
    return true
  }
  const climb = Math.min(0.68, Math.max(-0.69, input.walk?.climb ?? input.walk?.y ?? 0))
  // Let the climber watch the pilot go over first. Absorb a little less
  // rope on each push so the two descents never look like a mirror.
  r.rigging = (r.rigging ?? 0) + dt
  belay(f, climb, dt)
  if (r.rigging > 0.19) {
    const world = { ...f, pilot: other, staff: f.staff.filter((person) => person !== a) }
    const following =
      p.travel.mode === 'ground'
        ? -0.51
        : Math.min(0.68, Math.max(-0.78, climb * 0.9 + (p.z + 0.49 - other.z) * 0.61))
    belay(world, following, dt)
    Object.assign(a, { x: other.x, y: other.y, z: other.z, yaw: other.yaw })
  }
  if (p.travel.mode === 'ground' && other.travel.mode === 'ground' && !other.travel.lifeline) {
    partners.delete(a)
    stand(a)
    r.stage = 'guide'
    notify(f.day!, f.time, r.id === 'tom' && Math.hypot(f.x - summit.x, f.y - summit.y) < 168 ?
      (f.y > footbridge.y ? 'Tom · Take it slow over the bridge. See the yellow crosses? That board’s split.' :
        'Tom · Glad you squeezed in here. I can make it to the door.') :
      'Both down · Lead ' + a.profile.name.split(' ')[0] + ' to the helicopter')
  }
  return true
}
