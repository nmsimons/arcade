import type { DriverSeat } from './coachwork.ts'
import type { Visit } from './boarding.ts'
import { traveller, type BoardingPose } from './crew.ts'
import { ease } from './gait.ts'
import type { Mesh } from './geometry.ts'
import type { Flight, Point } from './flight.ts'

type Motion = 'hinge' | 'reverse' | 'slide' | 'lift' | 'drop' | 'shutter'
type Face = 'left' | 'right' | 'rear'
export type Leaf = {
  face: Face
  motion: Motion
  start: number
  end: number
  bottom: number
  top: number
  outside: number
  inside: number
  panel: Mesh
}

export type DoorModel = { body: Mesh; leaves: Leaf[] }
type MeshClass = new () => Mesh
type Kind = 'car' | 'compact' | 'wagon' | 'utility' | 'driver' | 'clinic' | 'bus' | 'rescue' | 'timber' | 'freight'

// Work in the plane of the opening. u runs along the sill, v points out
// of the vehicle. The very same transform takes the panel back to the body.
function frame(face: Face, [u, v, z]: Point): Point {
  switch (face) {
    case 'left':
      return [u, -v, z]
    case 'right':
      return [u, v, z]
    case 'rear':
      return [-v, u, z]
  }
}

function polygon(m: Mesh, points: Point[], color: number) {
  for (let i = 2; i < points.length; i++) {
    m.vertex(points[0], color)
    m.vertex(points[i - 1], color)
    m.vertex(points[i], color)
  }
}

// Clip once when baking. Keep both halves of every cut, including glazing,
// paint bands and fittings, so a closed door exactly reconstructs the skin.
function cut(body: Mesh, leaf: Leaf) {
  const { face, start, end, inside, bottom, top, panel } = leaf
  const planes: [number, number, number][] = [
    [1, inside, 1],
    [0, start, 1],
    [0, end, -1],
    [2, bottom, 1],
    [2, top, -1],
  ]
  const data = body.data
  body.data = []
  const point = (i: number): Point => {
    const x = data[i],
      y = data[i + 1],
      z = data[i + 2]
    return face === 'rear' ? [y, -x, z] : frame(face, [x, y, z])
  }
  body.transform = (p) => frame(face, p)
  for (let i = 0; i < data.length; i += 15) {
    let poly = [point(i), point(i + 5), point(i + 10)]
    const color = data[i + 3]
    body.material = panel.material = data[i + 4]
    if (planes.some(([axis, edge, sign]) => poly.every((p) => (p[axis] - edge) * sign <= 0))) {
      polygon(body, poly, color)
      continue
    }
    for (const [axis, edge, sign] of planes) {
      const keep: Point[] = [],
        off: Point[] = []
      let a = poly[poly.length - 1]
      for (const b of poly) {
        const da = (a[axis] - edge) * sign,
          db = (b[axis] - edge) * sign
        if (da * db < 0) {
          const t = da / (da - db)
          const p: Point = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]
          keep.push(p)
          off.push(p)
        }
        if (db >= 0) keep.push(b)
        if (db <= 0) off.push(b)
        a = b
      }
      polygon(body, off, color)
      poly = keep
      if (!poly.length) break
    }
    polygon(panel, poly, color)
  }
  body.transform = (p) => p
}

// Only actors blend with what is behind them. Keep all the panels before
// the panes, including the ones on the opposite side of an open vehicle.
export function takeGlass(MeshType: MeshClass, mesh: Mesh) {
  const glass = new MeshType(), solid: number[] = []
  const data = mesh.data
  for (let i = 0; i < data.length; i += 5) {
    const out = data[i + 4] === 6 ? glass.data : solid
    out.push(data[i], data[i + 1], data[i + 2], data[i + 3], data[i + 4])
  }
  mesh.data = solid
  return glass
}

export function glassLast(MeshType: MeshClass, mesh: Mesh) {
  mesh.stamp(takeGlass(MeshType, mesh))
}

// Each leaf carries its own skin in local coordinates. Cut all apertures
// before adding the jambs, seats and steps, which stay with the vehicle.
export function fitDoors(MeshType: MeshClass, body: Mesh, kind: Kind, length = 0) {
  const leaves: Leaf[] = []
  const add = (
    face: Face,
    start: number,
    end: number,
    bottom: number,
    top: number,
    outside: number,
    inside: number,
    motion: Motion = 'hinge',
  ) => {
    const leaf = { face, start, end, bottom, top, outside, inside, motion, panel: new MeshType() }
    cut(body, leaf)
    leaves.push(leaf)
  }
  const pair = (width: number, bottom: number, top: number, outside: number) => {
    add('rear', -width, 0, bottom, top, outside, outside - 0.18, 'reverse')
    add('rear', 0, width, bottom, top, outside, outside - 0.18)
  }
  const l = length * 0.5
  if (kind === 'bus') {
    add('right', l - 1.064, l - .66, 0.434, 2.78, 1.176, 0.89, 'reverse')
    add('right', l - .66, l - .256, 0.434, 2.78, 1.176, 0.89)
  } else {
    for (const side of ['right', 'left'] as const) {
      switch (kind) {
        case 'driver':
        case 'utility':
        case 'clinic':
          // The chassis extends to 0.639. Keep the floor attached to
          // the frame when cutting the lower edge of the door.
          add(side, -0.393, 0.784, 0.491, 1.718, 0.898, 0.66)
          break
        case 'compact':
          add(side, -1.074, -.337, .692, 1.496, .889, .59)
          add(side, -.317, .803, .497, 1.496, .889, .59)
          break
        case 'car':
        case 'wagon':
          add(side, -1.074, -0.337, 0.692, kind === 'wagon' ? 1.5 : 1.433, 0.889, 0.59)
          add(side, -0.317, 0.803, 0.497, kind === 'wagon' ? 1.5 : 1.433, 0.889, 0.59)
          break
        case 'rescue':
          add(side, l - 2.277, l - 0.901, 0.852, 2.25, 1.004, 0.72)
          break
        case 'freight':
        case 'timber':
          add(side, 1.526, 2.955, 1.015, 2.503, 1.016, 0.756)
      }
    }
    if (kind === 'rescue') {
      pair(0.84, 0.687, 2.278, l)
      // The longer fire appliance carries roll-up equipment lockers.
      if (length > 6)
        for (const side of ['right', 'left'] as const)
          for (const x of [-3.077, -1.743]) add(side, x - .01, x + 1.247, 1.274, 2.186, 1.082, .876, 'shutter')
    }
    if (kind === 'freight') pair(.966, 1.103, 3.049, 3.484)
    if (kind === 'clinic') pair(0.773, 0.689, 1.722, 2.146)
    // Cut between the tray rails so the chrome stays on the truck when the gate drops.
    if (kind === 'utility' || kind === 'driver') add('rear', -0.725, 0.725, 1.069, 1.379, 2.114, 2.032, 'drop')
    if (kind === 'compact') add('rear', -.642, .642, .616, 1.497, 1.106, 1.077, 'lift')
    if (kind === 'wagon') add('rear', -0.654, 0.654, 0.683, 1.496, 1.67, 1.617, 'lift')
  }
  for (const { face, start, end, inside, outside, bottom, top, motion, panel } of leaves) {
    const w = end - start,
      h = top - bottom
    body.transform = (p) => frame(face, p)
    body.material = panel.material = 0
    if (motion === 'shutter' || (face === 'rear' && motion !== 'lift' && motion !== 'drop')) {
      // Recessed lining, lower bench and bright tread at the sill.
      body.box(start, inside - 0.057, bottom, w, 0.055, h, 0x172128)
      body.box(start, inside, bottom, w, (outside - inside) * 0.71, 0.042, 0xb7b098)
      if (h > 0.8) body.box(start + 0.034, inside, bottom + h * 0.138, w - 0.068, 0.087, 0.109, 0x545658)
    }
    if (kind === 'bus') {
      panel.box(start, 1.104, bottom, w, .041, .877, 0x646e6c)
      panel.box(start, 1.052, 1.311, w, .09, .054, 0xbcbca2)
    }
    if (kind === 'freight' && face === 'rear') {
      for (let i = 0; i < 2; i++) {
        body.box(start + .074, inside, bottom + .044 + .439 * i, w - .148, .073, .426, 0xb47c4c)
        body.box(start + w * .45, inside + .07, bottom + .045 + .439 * i, w * .1, .015, .424, 0xe9c181)
      }
    }
    if (kind !== 'driver' && kind !== 'bus' && face !== 'rear' && motion === 'hinge') {
      // Return the door skin at the latch. Through the opening the bench
      // remains in the cab and the armrest follows the moving panel.
      const shoulder = kind === 'utility' || kind === 'clinic' ? .985 :
        kind === 'rescue' ? 1.106 : kind === 'timber' || kind === 'freight' ? 1.56 : .849
      const edge = outside - .061
      panel.material = 27
      panel.box(start, edge, bottom, w, .055, shoulder - bottom, 0x455052)
      panel.box(start + w * .24, edge - .056, shoulder - .115, w * .45, .064, .047, 0x30383a)
      panel.material = 0
    }
    if (kind === 'driver' && motion === 'hinge') {
      // Return the painted shell around the free edge and the window
      // sill, so there is something solid to grip from inside.
      const liner = 0x49504d
      panel.material = 27
      panel.quad(
        [start, 0.835, bottom],
        [end, 0.835, bottom],
        [end, 0.835, 0.985],
        [start, 0.835, 0.985],
        liner,
      )
      panel.quad(
        [start, 0.835, 0.985],
        [end, 0.835, 0.985],
        [end, 0.785, 1.081],
        [start, 0.785, 1.081],
        liner,
      )
      panel.quad(
        [start, 0.785, 1.081],
        [end, 0.785, 1.081],
        [end, 0.815, 1.081],
        [start, 0.815, 1.081],
        liner,
      )
      panel.quad(
        [start, 0.835, bottom],
        [start, 0.897, bottom],
        [start, 0.897, 0.985],
        [start, 0.835, 0.985],
        liner,
      )
      panel.quad(
        [start, 0.835, 0.985],
        [start, 0.897, 0.985],
        [start, 0.815, 1.081],
        [start, 0.785, 1.081],
        liner,
      )
      panel.material = 0
    }
    if (motion === 'shutter') {
      body.box(start + 0.065, inside, bottom + 0.072, w * 0.44, 0.086, 0.18, 0xda542e)
      body.box(start + w * 0.56, inside, bottom + 0.079, w * 0.31, 0.105, 0.264, 0xd8af51)
      continue
    }
  }
  body.transform = (p) => p
  const glazing = {
    body: takeGlass(MeshType, body),
    leaves: leaves.map(leaf => ({ ...leaf, panel: takeGlass(MeshType, leaf.panel) })),
  }
  return { body, leaves, glazing }
}

export const hingeSweep = 1.38
export function hingeGrip(pivot: number, outer: number, u: number, v: number, open: number) {
  const angle = open * hingeSweep,
    c = Math.cos(angle),
    s = Math.sin(angle)
  return [pivot + (u - pivot) * c + (v - outer) * s, outer + (v - outer) * c - (u - pivot) * s]
}

// The panel and both hands use the same track. It comes out of the
// frame before running along the body.
export const slideTravel = (open: number, width = 1.35) => width * Math.max(0, (open - 0.16) / 0.84)
export const slideOffset = (open: number, depth = 0.127) => depth * Math.min(1, open / 0.16)

// A coach entrance or paired rear doors form one aperture. All the
// unrelated leaves, even on the same side, stay latched.
export function drawDoors(m: Mesh, model: DoorModel, open: number | readonly number[], index = 0, other = -1, otherOpen = 0) {
  const place = m.transform
  const pair = model.leaves[index]?.motion === 'reverse'
  for (let i = 0; i < model.leaves.length; i++) {
    const { face, start, end, outside, bottom, top, motion, panel } = model.leaves[i]
    const t = typeof open !== 'number' ? open[i] ?? 0 :
      i === index || (pair && i === index + 1) ? open : i === other ? otherOpen : 0
    const angle = t * (motion === 'lift' ? 1.71 : motion === 'drop' ? Math.PI / 2 : pair ? 1.57 : hingeSweep)
    const c = Math.cos(angle),
      s = Math.sin(angle)
    m.transform = ([u, v, z]) => {
      const d = v - outside
      if (motion === 'shutter') return place(frame(face, [u, v, top + (z - top) * (1 - 0.94 * t)]))
      if (motion === 'slide') {
        const travel = slideTravel(t, end - start)
        return place(frame(face, [u - travel, v + slideOffset(t), z]))
      }
      if (motion === 'lift' || motion === 'drop') {
        const pivot = motion === 'lift' ? top : bottom
        const sign = motion === 'lift' ? -1 : 1
        return place(
          frame(face, [u, outside + d * c + sign * (z - pivot) * s, pivot + (z - pivot) * c - sign * d * s]),
        )
      }
      const pivot = motion === 'reverse' ? start : end
      const sign = motion === 'reverse' ? 1 : -1
      return place(
        frame(face, [pivot + (u - pivot) * c - sign * d * s, outside + d * c + sign * (u - pivot) * s, z]),
      )
    }
    m.stamp(panel)
  }
  m.transform = place
}

// Retain the original uncut mesh for moving vehicles. Cruise spends no
// time stamping hidden interiors or the extra triangles at the cut lines.
export function mobileDoors(MeshType: MeshClass, body: Mesh, kind: Kind, length = 0) {
  const closed = new MeshType()
  closed.data = body.data
  const fitted = fitDoors(MeshType, body, kind, length)
  glassLast(MeshType, closed)
  return { ...fitted, closed }
}

const cabView = { x: 0, y: 0, z: 0, time: 0, crash: null, pilot: { x: 0, y: 0, z: 0, focus: 0 } }

function seated(seat: DriverSeat): BoardingPose {
  return {
    hips: seat.hips, duck: -.045, reach: 0, look: 0, elbowDown: 1,
    hand(side) {
      const [x, y, z] = seat.wheel(side > 0 ? .48 : Math.PI - .48)
      return [x - seat.x, y - seat.y, z]
    },
    foot(side) {
      return { x: .489, y: .134 * side, yaw: side * .068, pitch: .144, clearance: seat.floor }
    },
  }
}

// Use the same rig, clothing and helmet inside and outside. Only the
// short transfer to the sill needs a new solve once the cab is built.
export function seatedDriver(MeshType: MeshClass, seat: DriverSeat, id: number, resident?: Flight['staff'][number]) {
  const actor = new MeshType()
  traveller(actor, cabView, [seat.x, seat.y, 0], 0, id, seated(seat), resident)
  return actor
}

// The outward normal and the sill are measured on the model itself. Reuse
// the vehicle transform for the person so a rotated cab, deck or roof works
// exactly like the world-aligned models.
function atDoor(
  m: Mesh,
  f: Flight,
  id: number,
  face: Face,
  u: number,
  v: number,
  z: number,
  inward: boolean,
  pose: BoardingPose,
  resident?: Flight['staff'][number],
) {
  const point = m.transform(frame(face, [u, v, z]))
  const ahead = m.transform(frame(face, [u, v + (inward ? -1 : 1), z]))
  traveller(m, f, point, Math.atan2(ahead[1] - point[1], ahead[0] - point[0]), id, pose, resident)
}

export function drawVisit(
  m: Mesh,
  f: Flight,
  model: DoorModel,
  index: number,
  person: Visit,
  id: number,
  floor = 0,
  seat?: DriverSeat,
  resident?: Flight['staff'][number],
) {
  const { face, motion, start, end, bottom, top, inside, outside } = model.leaves[index]
  const { progress, entering, gait, distance, open } = person
  // The seated mesh stays in place while the driver opens the door.
  if (progress === 0) return
  const pair = motion === 'reverse'
  const centre = (start + (pair ? model.leaves[index + 1].end : end)) / 2
  // Stand just behind the sweep of a hinged door. Step diagonally into
  // the opening once it clears. Paired doors need clearance on both sides.
  const offset = motion === 'hinge' ? (end - start) * 0.5 + 0.28 : 0
  const wait = pair ? end - start + 0.31 : 0.53
  const inset = outside - inside + 0.38
  const rise = bottom - floor + 0.043
  const headroom = top - bottom
  const crouch = Math.min(1, Math.max(0, (1.94 - headroom) / 0.88))
  const inward = entering && !gait
  const pose: BoardingPose = { gait, duck: 0, reach: 0 }
  let u = centre - offset,
    v = outside + wait + distance
  if (!gait) {
    const out = progress
    const across = ease((out - 0.42) / 0.58)
    u = centre - offset * across
    v = outside - inset + (inset + wait) * out
    const tuck = 1 - ease((out - 0.6) / 0.4)
    pose.duck = crouch * tuck
    pose.hips = 0.979 + rise * (1 - out) - crouch * tuck * (0.72 - 0.28 * ease(out / 0.64))
    pose.reach = Math.min(1, open * 1.6) * (inward ? 0.9 : 0.4 * tuck)
    // Reach down with the leading boot first. Leave the trailing boot
    // planted on the tread until weight has transferred to the ground.
    pose.foot = (side) => {
      const lead = inward ? side < 0 : side > 0
      const travel = ease((progress - (lead ? 0.18 : 0.49)) / 0.36)
      const direction = inward ? -1 : 1
      const acrossFoot = offset * (across - travel)
      const forward = (wait + inset * 0.46) * (travel - out)
      const lateralSign = face === 'right' || face === 'rear' ? -1 : 1
      return {
        x: direction * Math.max(-0.45, Math.min(0.45, forward)),
        y: 0.132 * side + direction * lateralSign * Math.max(-0.24, Math.min(0.24, acrossFoot)),
        yaw: 0.085 * side,
        pitch: 0,
        clearance: rise * (1 - travel) + 0.11 * Math.sin(Math.PI * travel),
      }
    }
  }
  if (seat && !gait && progress < .62) {
    // Turn on the cushion first, then slide forward to the step. Keep the
    // trailing foot inside the cab until the leading boot has swung clear.
    const riding = seated(seat)
    const turn = ease(progress / .48), shift = ease(progress / .62)
    const x = seat.x + (u - seat.x) * shift
    const y = seat.y + (-v - seat.y) * shift
    const yaw = (inward ? 1 : -1) * Math.PI * .5 * turn
    const step = pose.foot!
    pose.foot = side => {
      const start = riding.foot!(side), end = step(side)
      const move = ease((progress - ((side > 0) === inward ? .12 : 0)) / .45)
      return {
        x: start.x + (end.x - start.x) * move,
        y: start.y + (end.y - start.y) * move,
        clearance: start.clearance + (end.clearance - start.clearance) * move,
        yaw: start.yaw + (end.yaw - start.yaw) * move,
        pitch: start.pitch * (1 - move),
      }
    }
    pose.hand = riding.hand
    pose.gripWeight = () => 1 - ease(progress / .226)
    pose.hips = seat.hips + (pose.hips! - seat.hips) * shift
    pose.duck = riding.duck + (pose.duck - riding.duck) * turn
    pose.look = 0
    pose.elbowDown = 1 - turn
    traveller(m, cabView, [x, y, floor], yaw, id, pose, resident, m.transform)
    return
  }
  atDoor(m, f, id, face, u, v, floor, inward, pose, resident)
}

// Walk past the hinge in cab space before rounding the rear corner.
export function drawEquipmentUser(
  m: Mesh,
  f: Flight,
  model: DoorModel,
  entrance: number,
  locker: number,
  person: Visit,
  id: number,
  open: number,
) {
  if (!person.gait) return drawVisit(m, f, model, entrance, person, id)
  const door = model.leaves[entrance]
  const box = model.leaves[locker]
  const side = door.face === 'left' ? -1 : 1
  const rear = box.face === 'rear'
  const t = person.distance / 2.48
  const start = door.start - 0.28
  const end = rear ? -box.outside - (box.motion === 'lift' ? 1.03 : 0.65) : (box.start + box.end) / 2
  const x = start + (end - start) * t
  const y = side * (door.outside + 0.53 - (rear ? 1.07 * ease((t - 0.69) / 0.31) : 0))
  const gait = person.gait

  const heading =
    side *
    (Math.PI / 2 + (Math.PI / 2) * ease(t / 0.2) + (rear ? Math.PI : Math.PI / 2) * ease((t - 0.63) / 0.37))
  const yaw = person.entering
    ? side * (Math.PI * 1.5 * (1 - ease(t / 0.35)) - (rear ? 0 : Math.PI / 2) * ease((t - 0.66) / 0.34))
    : heading
  const at = m.transform([x, y, 0])
  const forward = m.transform([x + 1, y, 0])
  traveller(m, f, at, yaw + Math.atan2(forward[1] - at[1], forward[0] - at[0]), id, {
    gait: t < 1 ? { ...gait, facing: 0 } : undefined,
    duck: rear ? open * 0.28 : 0,
    reach: open * (rear ? 1 : 1.32),
  })
}
