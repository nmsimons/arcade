import type { Flight } from './flight.ts'
import type { LiveMesh, OverhangGroup } from './geometry.ts'
import type { View } from './view.ts'
import type { Tile, Tree } from './region.ts'
import { doorOpeningRate } from './buildings/inventory.ts'
import { ease } from './gait.ts'
import { tunnel } from './blackwood.ts'
import { crossingDuration, flightNear, inverseFocal, visibleRay } from './visibility.ts'

// Vertex indices, like drawArrays. A model can have parts in different
// buffers (for example, a parked body and its animated doors).
export type Part = {
  key: object; first: number; end: number; facade?: object
  vehicle?: { x: number; y: number; z: number; length: number }
}

// A door opening or shutting swaps the whole mesh. Keep a stable fade
// for each awning and post across both meshes and streamed tiles.
const covers = new WeakMap<object, Partial<Record<OverhangGroup, object>>>()
export function overhangPart(facade: object, group: OverhangGroup, from: number, to: number): Part {
  let keys = covers.get(facade)
  if (!keys) {
    keys = {}
    covers.set(facade, keys)
  }
  const key = keys[group] ??= {}
  return { key, facade, first: from / 5, end: to / 5 }
}

type Ray = { x: number; y: number; z: number; dx: number; dy: number; dz: number; limit: number }

// Reject whole batches before testing the triangles. Stop at the actual
// eye, including the offset of the chase camera from the optical axis.
function crosses(r: Ray, x: number, y: number, z: number, radius: number) {
  const a = x - r.x, b = y - r.y, c = z - r.z
  const t = Math.min(r.limit, Math.max(0, a * r.dx + b * r.dy + c * r.dz))
  return (a - t * r.dx) ** 2 + (b - t * r.dy) ** 2 + (c - t * r.dz) ** 2 <= radius ** 2
}

// Two-sided ray/triangle intersection. A ray passing through the empty
// space below a veranda or beside a tail boom must leave the model solid.
function hit(r: Ray, data: Float32Array | number[], stride: number, first: number, end: number) {
  for (let i = first * stride; i < end * stride; i += 3 * stride) {
    const j = i + stride, k = j + stride
    const ax = data[j] - data[i], ay = data[j + 1] - data[i + 1], az = data[j + 2] - data[i + 2]
    const bx = data[k] - data[i], by = data[k + 1] - data[i + 1], bz = data[k + 2] - data[i + 2]
    const px = r.dy * bz - r.dz * by, py = r.dz * bx - r.dx * bz, pz = r.dx * by - r.dy * bx
    const det = ax * px + ay * py + az * pz
    if (Math.abs(det) < 1e-8) continue
    const x = r.x - data[i], y = r.y - data[i + 1], z = r.z - data[i + 2]
    const u = (x * px + y * py + z * pz) / det
    if (u < 0 || u > 1) continue
    const qx = y * az - z * ay, qy = z * ax - x * az, qz = x * ay - y * ax
    const v = (r.dx * qx + r.dy * qy + r.dz * qz) / det
    if (v < 0 || u + v > 1) continue
    const t = (bx * qx + by * qy + bz * qz) / det
    if (t > 0.04 && t < r.limit) return t
  }
  return 0
}

// Keep positions only for the authored objects, never a copy of the
// terrain or an entire streamed tile. A facade owns all its submeshes.
export function staticParts({ data, parts = [], facades, overhangs }: Tile, offset = 0) {
  const sorted: Part[] = []
  facades?.forEach(([first, end], key) => {
    for (const { from, to, group } of overhangs ?? []) {
      if (from < first * 5 || to > end * 5) continue
      if (first < from / 5) sorted.push({ first, end: from / 5, key })
      sorted.push(overhangPart(key, group, from, to))
      first = to / 5
    }
    if (first < end) sorted.push({ first, end, key })
  })
  sorted.push(...parts)
  sorted.sort((a, b) => a.first - b.first || b.end - a.end)
  const result = []
  let last = 0
  for (const { first, end, key, facade } of sorted) {
    if (first < last || end <= first || end * 5 > data.length) continue
    last = end
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity
    const xyz = new Float32Array(3 * (end - first))
    for (let i = first * 5, j = 0; i < end * 5; i += 5) {
      const x = xyz[j++] = data[i], y = xyz[j++] = data[i + 1], z = xyz[j++] = data[i + 2]
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
      z0 = Math.min(z0, z)
      z1 = Math.max(z1, z)
    }
    result.push({
      first: first + offset, end: end + offset, key, facade, xyz,
      cliff: data[first * 5 + 4] === 14,
      x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2,
      radius: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2,
    })
  }
  return result
}

export type StaticPart = ReturnType<typeof staticParts>[number]

// The pilot is a single subject across walking, lining up at the door
// and climbing the step. Once inside, follow the vehicle through the
// rest of the handoff so its shell does not fade over its own driver.
export function subject(f: Flight) {
  const p = f.pilot
  if (p.mode === 'seated' || ((p.mode === 'entering' || p.mode === 'exiting') && p.focus < 0.4)) return 'seated'
  // The passenger view swings around the bonnet as soon as the pilot
  // steps up. From there the windscreen belongs in the shot.
  const stepping = p.mode === 'mounting' || p.mode === 'dismounting'
  if (p.mode === 'driving' || (stepping && f.truck.blend > (f.truck.shotgun ? 0.12 : 0.6))) return 'driving'
  return 'walking'
}

export function foreground() {
  const covered = new Set<object>()
  const near = new Map<object, number>()
  const samples = new Map<object, number>()
  const rays: Ray[] = []
  const forecast: Ray[] = []
  const frame: Ray[] = []
  const crossings = new Set<object>()
  const passing = new Map<object, number>()
  let lead = 0, sweepDistance = 0, partSweep = 0
  let lowest = Infinity
  let previous: Flight | undefined, time = 0, speed = 0, hidden = false, tracked = ''
  let cutaway: object | undefined, returning: object | undefined
  function begin(f: Flight, v: View, stream: LiveMesh, mode: string, obscured: boolean, source = f) {
    const last = previous === source && mode === tracked ? rays[0] : undefined
    const lastHead = last && rays[1]
    const dt = f.time - time
    const driving = mode === 'driving', walking = mode === 'walking'
    const canopy = walking && f.rooms?.canopy
    const opening = canopy ? near.get(canopy.part.key) ?? 0 : 0
    const lot = f.rooms?.showing?.lot
    returning = previous === source && lot === cutaway && f.rooms?.interior !== 1 ? lot : undefined

    cutaway = f.rooms?.interior === 1 ? lot : undefined
    previous = source
    tracked = mode
    time = f.time
    speed = 0
    hidden = obscured
    frame.length = 0
    rays.length = 0
    forecast.length = 0
    sweepDistance = partSweep = 0
    crossings.clear()
    if (!last || dt < 0) passing.clear()
    else for (const [t, until] of passing) if (until < time) passing.delete(t)
    covered.clear()
    near.clear()
    samples.clear()
    if (!mode) return
    const lens = inverseFocal(v)
    // The close lens can sit inside a tall building and see the pilot
    // through its open door. Keep the facade and its awning together
    // until the eye leaves the building, even if that ray is clear.
    const entrance = walking && f.rooms?.cut
    if (entrance && lens) {
      const roof = f.rooms?.openings.get(entrance.lot)?.entrance.mesh
      const eye = {
        x: v.centerX + v.s * v.cos / lens, y: v.centerY + v.c * v.cos / lens, z: v.centerZ + v.sin / lens,
        dx: 0, dy: 0, dz: 1, limit: Infinity,
      }
      if (roof && hit(eye, roof.data, 5, 0, roof.data.length / 5)) covered.add(entrance.lot)
    }
    function sightline(x: number, y: number, z: number) {
      const dx = v.s * v.cos + lens * (v.centerX - x)
      const dy = v.c * v.cos + lens * (v.centerY - y)
      const dz = v.sin + lens * (v.centerZ - z)
      const norm = Math.hypot(dx, dy, dz)
      const w = (dx * v.s + dy * v.c) * v.cos + dz * v.sin
      const near = f.pilot.mode === 'walking' || f.pilot.mode === 'driving' ? Math.min(flightNear, lens * .35) : flightNear
      return { x, y, z, dx: dx / norm, dy: dy / norm, dz: dz / norm, limit: visibleRay(w, near) * norm / lens }
    }
    const aim = (x: number, y: number, z: number) => rays.push(sightline(x, y, z))
    // A roof or crown can fill one side without touching the pilot.
    // Sample the central field from just in front of the focus plane
    // toward the eye. Exclude scenery beyond the pilot and room cutaways.
    if (walking && !entrance && !f.mine.inside && lens && f.pilot.focus === 1) {
      for (const t of [.25, 0, -.25]) for (const u of [-.33, -.11, .11, .33]) {
        const x = u * v.w / v.zoom, y = t * v.h / v.zoom
        const r = sightline(v.centerX + v.c * x - v.s * v.sin * y,
          v.centerY - v.s * x - v.c * v.sin * y, v.centerZ + v.cos * y)
        // A wall the pilot is facing can project into the lower corners.
        // Only consider objects on the camera side of the walking path.
        const start = .22 * r.limit
        r.x += r.dx * start
        r.y += r.dy * start
        r.z += r.dz * start
        r.limit -= start
        frame.push(r)
      }
    }
    // An awning can hide the opening while the walking pilot is still
    // fully visible. Test only the canopy over the active entrance.
    if (canopy) {
      const { part, target, data, amount } = canopy
      if (hit(sightline(...target), data, 5, part.first, part.end)) {
        covered.add(part.key)
        // Follow a swinging door. When panning over an already open
        // door, ease in at the same rate from the last visible frame.
        const phase = last ? opening + Math.max(0, dt) * doorOpeningRate : 1
        near.set(part.key, Math.min(phase, amount))
      }
    }
    if (!walking) {
      const { x, y, z } = driving ? f.truck : f
      aim(x, y, z + (driving ? 0.76 : 1.3))
      aim(x, y, z + (driving ? 1.42 : 2))
    } else if (stream.torsoEnd) {
      const [x, y, z] = stream.chest
      const t = f.pilot.travel
      aim(x, y, t.mode === 'swim' ? Math.max(z, t.waterZ + .08) : z)
      aim(...stream.head)
    } else return
    // A treetop can sweep across the entire subject before the depth
    // query and normal fade have finished. Measure motion across the
    // sightline in cabin widths, accounting for the narrower pilot.
    const r = rays[0], side = walking ? .17 : driving ? .48 : .67
    if (last && dt > 0 && dt < .15) {
      const reach = Math.min(r.limit * .5, walking ? 10 : 24)
      speed = Math.hypot(
        r.x - last.x + reach * (r.dx - last.dx),
        r.y - last.y + reach * (r.dy - last.dy),
        r.z - last.z + reach * (r.dz - last.dz),
      ) / dt * (.67 / side)
    } else if (mode === 'seated' && !f.grounded) speed = Math.hypot(f.vx, f.vy, f.vz)
    if (!walking || speed > 3) {
      for (const offset of [-side, side]) {
        for (let i = 0; i < 2; i++) {
          const { x, y, z } = rays[i]
          aim(x + offset * v.c, y - offset * v.s, z)
        }
      }
    }
    // Sweep a short way along the camera's motion. A slim trunk can
    // cross the whole subject in two frames, before a depth test returns.
    if (speed > 3 && lastHead && dt > 0 && dt < .12) {
      // Aim between the head and chest, ahead by up to one fade.
      const a = rays[1]
      // In a wide orbit the far end of the ray can travel several
      // tree widths between probes. Sample at roughly half a metre
      // to catch a trailing branch just as it crosses the near plane.
      const turn = Math.atan2(a.dx * lastHead.dy - a.dy * lastHead.dx, a.dx * lastHead.dx + a.dy * lastHead.dy)
      // Rotate the elevation as well as the bearing. As a walking
      // orbit comes back down from a ridge it can accelerate past
      // the very tip of a pine in one frame.
      const pitch = Math.asin(a.dz)
      const tilt = pitch - Math.asin(lastHead.dz)
      const rate = walking ? tilt * (tilt < 0 ? 1.4 : .68) : tilt
      const level = pitch - .38 * (pitch - Math.asin(r.dz))
      const radius = Math.max(.0001, Math.hypot(a.dx, a.dy))
      const reach = Math.min(160, a.limit)
      sweepDistance = (Math.hypot(a.x - lastHead.x, a.y - lastHead.y, a.z - lastHead.z) +
        reach * Math.hypot(a.dx - lastHead.dx, a.dy - lastHead.dy, a.dz - lastHead.dz)) * crossingDuration / dt
      // A jump can sweep the projected head through a wall or an eave.
      // On foot, anticipate solid scenery only as the camera swings
      // around the pilot. Trees still need the full motion of a sprint.
      partSweep = walking ? reach * radius * Math.abs(turn) * crossingDuration / dt : sweepDistance
      const steps = Math.min(16, Math.max(6, Math.ceil(sweepDistance / .55)))
      lead = (crossingDuration + Math.min(dt, 1 / 30)) / steps
      for (let i = 1; i <= steps; i++) {
        const t = i * (lead / dt)
        const x = a.x + t * (a.x - lastHead.x)
        const y = a.y + t * (a.y - lastHead.y)
        const z = a.z + t * (a.z - lastHead.z) - .38 * (a.z - r.z)
        const c = Math.cos(t * turn), s = Math.sin(t * turn)
        const elevation = level + t * rate
        const scale = Math.cos(elevation) / radius
        const dx = (a.dx * c + a.dy * s) * scale
        const dy = (a.dy * c - a.dx * s) * scale
        forecast.push({ x, y, z, dx, dy, dz: Math.sin(elevation), limit: a.limit })
      }
    }
    // During high flight most of the forest is below every sightline.
    lowest = Infinity
    for (const ray of rays) lowest = Math.min(lowest, ray.z + (ray.dz < 0 ? ray.dz * ray.limit : 0))
    for (const ray of forecast) lowest = Math.min(lowest, ray.z + (ray.dz < 0 ? ray.dz * ray.limit : 0))
    return hidden || speed > 3 || !!returning || frame.length > 0
  }
  // An object can be split across batches. Count each sightline once,
  // even when it crosses several panels or layers of foliage.
  function check(key: object, intersects: (r: Ray) => number, tree = false) {
    if (!tree && rays.length === 2 && key !== returning) {
      const hit = hidden && (intersects(rays[0]) || intersects(rays[1]))
      if (hit) covered.add(key)
      return hit ? 1 : 0
    }
    let mask = samples.get(key) ?? 0
    for (let i = 0; i < rays.length; i++) {
      const bit = 1 << i
      if (!(mask & bit) && intersects(rays[i])) mask |= bit
    }
    if (mask) samples.set(key, mask)
    return mask
  }
  function count(mask: number) {
    let n = 0
    for (; mask; mask &= mask - 1) n++
    return n
  }
  function finish() {
    // Two crowns can leave a slit through which a few pixels pass the
    // depth test. Require five of six samples between them. A lone
    // grazing branch cannot trigger or join the group.
    let union = 0
    for (const mask of samples.values()) if (count(mask) >= 2) union |= mask
    const total = count(union)
    const rapid = ease((speed - 3) / 5)
    const walking = tracked === 'walking'
    for (const [key, mask] of samples) {
      // The last depth sample from a cutaway contains no roof. Bring
      // the exterior back already faded if it covers head and chest.
      // Either ray can pass through a gap and hit a moving door.
      if (key === returning && (mask & 3) === 3) {
        covered.add(key)
        near.set(key, 1)
        continue
      }
      const hits = count(mask)
      const together = total >= 5 && hits >= 2
      const sweep = !walking && rapid && (mask & 3) === 3 && hits >= 4
      if (!together && !sweep && !(hidden && (mask & 3))) continue
      covered.add(key)
      if (!walking && rapid && !crossings.has(key) && (together || sweep)) {
        const phase = rapid * (.1 + .125 * total)
        near.set(key, Math.max(near.get(key) ?? 0, phase))
      }
    }
    return walking && total >= 5 ? rapid : 0
  }
  // An orbit can put the eye through a cliff between depth samples.
  // Anticipate a moving near plane, but don't fade a cliff several
  // metres behind a stationary camera.
  function clip(cliffs: StaticPart[]) {
    const sight = rays[0]
    if (!sight || !Number.isFinite(sight.limit)) return
    const distance = sight.limit - 3
    const ahead = .3 + 2.7 * ease(speed / 8)
    const r = { ...sight, limit: 3 + ahead,
      x: sight.x + sight.dx * distance,
      y: sight.y + sight.dy * distance,
      z: sight.z + sight.dz * distance }
    for (const part of cliffs) {
      if (!crosses(r, part.x, part.y, part.z, part.radius)) continue
      const t = hit(r, part.xyz, 3, 0, part.end - part.first)
      if (!t) continue
      covered.add(part.key)
      near.set(part.key, Math.max(near.get(part.key) ?? 0, Math.min(1, (r.limit - t) / ahead)))
    }
  }
  // Hold until the predicted crossing. A single twig can otherwise
  // alternate between samples and reverse the fade on successive frames.
  function crossing(key: object, test: (r: Ray) => number, checkPilot = false) {
    for (let i = forecast.length - 1; i >= 0; i--) {
      const ray = forecast[i]
      if (!test(ray)) continue
      // During a turn mid-jump, confirm the predicted angle also
      // screens the actual pilot before starting a whole-object fade.
      if (checkPilot) {
        const [chest, head] = rays
        if (!test({ ...ray, x: chest.x, y: chest.y, z: chest.z }) ||
            !test({ ...ray, x: head.x, y: head.y, z: head.z })) continue
      }
      passing.set(key, Math.max(passing.get(key) ?? 0, time + (i + 1) * lead))
      break
    }
    if (passing.has(key)) {
      covered.add(key)
      crossings.add(key)
    }
  }
  function fillsFrame(test: (r: Ray) => number) {
    let hits = 0
    for (let i = 0; i < frame.length && hits + frame.length - i >= 4; i++) {
      // Require some cover in the top row. A low wall across the
      // entire view should stay solid while the pilot can see over it.
      if (i === 4 && !hits) return false
      if (test(frame[i]) && ++hits === 4) return true
    }
    return false
  }
  function scan(parts: StaticPart[]) {
    if (!rays.length) return
    // Inside a cutaway keep the precise doorway tests.
    const forecastPart = !cutaway && partSweep > 2
    const centre = forecast[forecast.length >> 1]
    for (const part of parts) {
      if (part.z + part.radius < lowest) continue
      // Opening the arch already reveals the walker or cab. Fading
      // the coping again lets the eye see through the solid roof.
      if (part.key === tunnel && tracked !== 'seated') continue
      const trace = forecastPart && part.radius > 1
      const margin = trace ? .65 * sweepDistance : 0
      if (!crosses(trace ? centre : rays[0], part.x, part.y, part.z, part.radius + 1.5 + margin)) continue
      const test = (r: Ray) => crosses(r, part.x, part.y, part.z, part.radius)
        ? hit(r, part.xyz, 3, 0, part.end - part.first) : 0
      check(part.key, test)
      if (!part.cliff && part.radius > 1 && fillsFrame(test)) covered.add(part.key)
      if (trace) crossing(part.key, test, tracked === 'walking')
    }
  }
  function moving(part: Part, vertices: Float32Array) {
    if (!rays.length || covered.has(part.key)) return
    // The sightlines are close together. Reject the whole vehicle before
    // testing its wheel wells, cabin and load against each ray.
    const v = part.vehicle
    if (v && !crosses(rays[0], v.x, v.y, v.z + 1, v.length * .5 + 3)) return
    check(part.key, r => hit(r, vertices, 5, part.first, part.end))
  }
  function tree(t: Tree, mesh: Float32Array) {
    if (!rays.length || t.z + 1.06 * t.h < lowest) return
    const { x: tx, y: ty, z: tz } = t
    const radius = t.h * .65 + 1.5
    const centre = forecast[forecast.length >> 1] ?? rays[0]
    if (!crosses(centre, tx, ty, tz + t.h / 2, radius + .65 * sweepDistance)) return
    // Invert the instance transform so the same three meshes can serve
    // the whole forest. Gaps between branches stay open.
    const angle = (t.x * 0.2163 + t.y * 0.5791) * 2 * Math.PI
    const c = Math.cos(angle), s = Math.sin(angle), scale = 8 / t.h
    const test = (r: Ray) => {
      if (!crosses(r, tx, ty, tz + t.h / 2, radius)) return 0
      const x = r.x - tx, y = r.y - ty
      const local = {
        x: (c * x + s * y) * scale, y: (c * y - s * x) * scale, z: (r.z - tz) * scale,
        dx: c * r.dx + s * r.dy, dy: c * r.dy - s * r.dx, dz: r.dz, limit: r.limit * scale,
      }
      return hit(local, mesh, 5, 0, mesh.length / 5)
    }
    const mask = check(t, test, true)
    // One leaf on the helmet is a normal part of walking under a
    // canopy. Cover both head and chest or wait for the depth test.
    const screened = tracked === 'walking' && (mask & 3) === 3
    crossing(t, test)
    if (screened || fillsFrame(test)) covered.add(t)
    if (mask || covered.has(t)) {
      crossings.add(t)
      return true
    }
  }
  return { begin, scan, moving, tree, clip, finish, covered, near, crossings }
}
