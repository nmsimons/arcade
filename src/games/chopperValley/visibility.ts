import type { View } from './view.ts'
import { ease } from './gait.ts'

// Use the simulation time of each depth sample. Pauses, frame rate and
// delayed GPU results must not change how long an obstruction has lasted.
export function occlusionFade(delay = 0.06, duration = 0.24) {
  let start = 0, from = 0, phase = 0, covered = false, last = 0
  return (time: number, hidden: boolean, minimum = 0) => {
    const limit = fadeToward(phase, minimum, time - last)
    last = time
    if (covered !== hidden) {
      // A brief glimpse between two steps can reverse a fade. Resume
      // from its current opacity instead of replaying the initial delay.
      covered = hidden
      from = phase
      start = time + (hidden && !phase ? delay : 0)
    }
    const elapsed = Math.max(0, time - start)
    phase = hidden ? from + elapsed / duration : from - elapsed / 0.3
    phase = Math.max(0, Math.min(1, phase))
    // A near-plane hit can shorten the delay, but must still take
    // several frames to clear. Reversing starts from the visible phase.
    if (phase < limit) {
      phase = from = limit
      start = time
    }
    return ease(phase)
  }
}

// A tree or wall sweeping past the lens has this much warning.
export const crossingDuration = .162

// Follow continuous cover directly. Limit abrupt changes in either
// direction, including a cliff appearing at the near plane.
export function fadeToward(current: number, target: number, seconds: number) {
  const step = Math.max(0, seconds) / crossingDuration
  return Math.min(current + step, Math.max(current - step, target))
}

// Terrain and the road tunnel blend complete passes. Keep their
// transitions independent of any one tree or building.
export function terrainFades() {
  let previous: object | undefined, last = 0, frame: View | undefined
  let bank = 0, ridge = 0, backdrop = 0, exit = 0, depth = 0, arch = 0, exterior = 0
  return (source: object, time: number, ground: number, cover: number, behind: number,
    rim: number, portal: number, sky: number, view?: View) => {
    // Several independent camera angles can be rendered at a single
    // simulation time. Repainting the same paused view must stay put.
    const separate = view && frame && last === time && (view.rotation !== frame.rotation ||
      view.sin !== frame.sin || view.zoom !== frame.zoom || view.centerX !== frame.centerX ||
      view.centerY !== frame.centerY || view.centerZ !== frame.centerZ)
    const dt = !separate && source === previous && time >= last ? time - last : Infinity
    frame = view
    previous = source
    last = time
    bank = fadeToward(bank, ground, dt)
    ridge = fadeToward(ridge, cover, dt)
    backdrop = fadeToward(backdrop, behind, dt)
    // Keep the last section in place as the camera clears the rock.
    if (rim) depth = rim
    exit = fadeToward(exit, rim ? 1 : 0, dt)
    arch = fadeToward(arch, portal, dt)
    exterior = fadeToward(exterior, sky, dt)
    return { bank, ridge, backdrop: Math.max(backdrop, ridge, exit), exit, depth, arch, exterior, dt }
  }
}

// A continuous obstruction can involve several different trees, vehicles
// or walls. Give each one its own transition, including when the player
// never reappears between them. Only retain objects while fading.
export function objectFades() {
  const active = new Map<object, ReturnType<typeof occlusionFade>>()
  const opacity = new Map<object, number>()
  let time = 0, prior = 0, start = 0
  function begin(first: number, last: number) {
    // The depth query can take two frames. Credit those samples even
    // when a paused view is redrawn, without letting an old result
    // skip the whole fade during a continuous pan.
    if (last !== time) prior = Math.min(time, last)
    start = Math.max(first, last - 2 * (last - prior))
    time = last
    opacity.clear()
  }
  function sample(key: object, hidden: boolean, minimum = 0, speed = 0, crossing = false) {
    let fade = active.get(key)
    if (!fade) {
      if (!hidden) return
      // During a fast pan on foot, ease in sooner but still start at
      // full opacity. A single covered frame must never flash a vehicle.
      fade = crossing ? occlusionFade(.007, crossingDuration) : occlusionFade(.06 - .05 * speed, .24 - .14 * speed)
      fade(start, true)
      active.set(key, fade)
    }
    const amount = fade(time, hidden, minimum)
    if (amount) opacity.set(key, 1 - 0.8 * amount)
    else if (!hidden) {
      active.delete(key)
    }
  }
  function update(hits: Set<object>, near: Map<object, number>, speed = 0, crossings?: ReadonlySet<object>) {
    for (const key of hits) sample(key, true, near.get(key), speed, crossings?.has(key))
    for (const key of active.keys()) if (!hits.has(key)) sample(key, false)
  }
  function reset() {
    active.clear()
    opacity.clear()
    time = prior = 0
  }
  return { begin, update, reset, opacity, active }
}

// Vertical field of view. Keep the focus plane at the old pixel scale.
// In camera space a point at depth d has homogeneous weight 1 + d/f.
export const verticalFov = 22
const cruiseFov = 45
const walkingFov = 41
const pickupFov = 50
export const flightNear = 0.18
// The GPU clips where cameraZ * depthScale = -w. Express the same
// plane as a fraction of a segment from the subject towards the eye.
export function visibleRay(w: number, near: number) {
  return Math.max(0, 1 - near / ((1 + near) * w))
}
// Stream beyond the sky blend so a patch never appears at full contrast.
export const eyeRange = 420
const halfAngle = Math.tan((verticalFov * Math.PI) / 360)
const cruiseHalfAngle = Math.tan((cruiseFov * Math.PI) / 360)
const walkingHalfAngle = Math.tan((walkingFov * Math.PI) / 360)
const pickupHalfAngle = Math.tan((pickupFov * Math.PI) / 360)
// Ease into the closer, wider lens while boarding. Keep the same projection
// for the ground, markers, foreground sightlines and the WebGL camera.
export function inverseFocal(v: Pick<View, 'zoom' | 'h' | 'overhead' | 'driving' | 'onFoot' | 'cruise' | 'shaft'> & { firstPerson?: boolean }) {
  if (v.firstPerson) return 1
  const angle = halfAngle + (cruiseHalfAngle - halfAngle) * (v.cruise ?? 0) +
    (walkingHalfAngle - halfAngle) * (v.onFoot ?? 0) + (pickupHalfAngle - halfAngle) * v.driving
  const field = angle + (.72 - angle) * (v.shaft ?? 0)
  return (2 * field * (1 - v.overhead) * v.zoom) / v.h
}

// Trace from the exposed part of the subject to the eye. A hill beside
// the path can fill half the screen without crossing this line.
export function groundCover(
  v: View,
  { x, y, z }: { x: number; y: number; z: number },
  height: (x: number, y: number) => number,
  driving = false, waterZ = -Infinity,
) {
  const lens = inverseFocal(v)
  if (!lens || v.firstPerson) return 0
  // A low rise can hide the legs in Wide. In Close keep the knees in
  // view to judge a landing. Follow the exposed body when swimming.
  const knee = z + .7 - .17 * (v.onFoot ?? 0)
  const lower = driving ? z + .72 : Math.max(knee, Math.min(z + 1.04, waterZ + 1.3), waterZ + .21)
  const span = driving ? .61 : .3
  const dx = v.centerX - x + v.s * v.cos / lens
  const dy = v.centerY - y + v.c * v.cos / lens
  const dz = v.centerZ - lower + v.sin / lens
  // At least two samples per metre on the 2 m canyon mesh. Include the
  // eye itself so a bank clears before crossing the near plane.
  const steps = Math.min(256, Math.ceil(2 * Math.hypot(dx, dy)))
  const margin = driving ? Math.max(.86, .09 / lens) : .72
  let cover = 0
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const rise = height(x + dx * t, y + dy * t) - lower - dz * t
    // A narrow strip near the lens can cover the subject next frame.
    // Ease it away only over the final quarter of the sightline.
    const clearance = margin * ease((t - .75) * 4)
    cover = Math.max(cover, (rise + clearance) / Math.max(.12 + clearance, span * (1 - t)))
    if (cover >= 1) return 1
  }
  return ease(cover)
}

// The survey is linear between grid edges. Visit every row, column and
// both possible diagonals of the 2 m cliff grid (which also divides the
// 8 m valley grid). Follow a unit direction from 'stop' back to 'end'.
function surveyLine(x: number, y: number, dx: number, dy: number, stop: number) {
  function crossings(origin: number, delta: number) {
    const stride = 2 / Math.abs(delta)
    const at = origin * Math.sign(delta) / 2
    return { stride, next: delta ? (Math.floor(at + stop / stride) - at) * stride : -Infinity }
  }
  const grid = [crossings(x, dx), crossings(y, dy), crossings(x - y, dx - dy), crossings(x + y, dx + dy)]
  return (last: number, end: number) => {
    let d = end
    for (const edge of grid) {
      if (edge.next >= last - 1e-7) edge.next -= edge.stride
      d = Math.max(d, edge.next)
    }
    return d
  }
}

// A corner can be underground even when the cab or cabin is in the
// clear. Close only the exposed interior in that case. No fade.
export function clipsTerrain(v: View, lens: number, height: (x: number, y: number) => number, near = flightNear) {
  const depth = 1 / (lens * (1 + near))
  const scale = near / ((1 + near) * v.zoom)
  const half = v.w * scale * .5
  for (const row of [.52, 0, -.48]) {
    const down = row * v.h * scale
    const front = depth * v.cos + down * v.sin
    const z = v.centerZ + depth * v.sin - down * v.cos
    const x = v.centerX + v.s * front, y = v.centerY + v.c * front
    for (let i = -1; i <= 1; i++)
      if (height(x + v.c * half * i, y - v.s * half * i) >= z - 1) return true
  }
  return false
}

// Follow the exact intersection of the survey with the vertical plane
// through the cabin. A regular sample interval can miss a sharp crest,
// leaving a pinhole of sky where the eye is inside the mountain.
export function ridgeSection(
  v: Pick<View, 'c' | 's'>, x: number, y: number, radius: number,
  height: (x: number, y: number) => number,
  column: (x: number, y: number, z: number) => void,
) {
  const next = surveyLine(x, y, -v.c, v.s, radius)
  for (let d = radius;; d = next(d, -radius)) {
    const u = x - v.c * d, w = y + v.s * d
    column(u, w, height(u, w))
    if (d === -radius) break
  }
}

// Lead and altitude move the aircraft off the optical axis. Trace from
// the cabin to the actual eye, not along the centre of the screen. Keep
// lower peaks solid even when their summits are higher than the aircraft.
export function ridgeView(
  v: View,
  { x, y, z }: { x: number; y: number; z: number },
  height: (x: number, y: number) => number,
  sweep = 0,
) {
  const lens = inverseFocal(v)
  if (!lens || v.firstPerson) return { cover: 0, behind: 0, exit: 0 }
  const dx = v.centerX - x + v.s * v.cos / lens
  const dy = v.centerY - y + v.c * v.cos / lens
  const range = Math.hypot(dx, dy)
  if (range < 7) return { cover: 0, behind: 0, exit: 0 }
  const dz = v.centerZ + v.sin / lens - z - 1.5
  const w = lens * ((dx * v.s + dy * v.c) * v.cos + dz * v.sin)
  // Walk from the near plane towards the cabin. When the eye is inside
  // a mountain the first crossing is a back face, already discarded
  // by the terrain shader. It cannot justify fading the opposite wall.
  const stop = range * visibleRay(w, flightNear)
  const next = surveyLine(x, y, dx / range, dy / range, stop)
  let approach = 0, previous = -Infinity, last = stop, behind = 0, exit = 0
  for (let d = stop; d >= 7;) {
    const line = z + 1.5 + dz * d / range
    const gap = line - height(x + dx * d / range, y + dy * d / range)
    if (d === stop) {
      behind = ease(1 - gap / 2)
      // A grazing crest may cross the near plane for just one frame.
      // Start revealing it while the lens is still turning towards it,
      // on both the way into a hillside and the way out.
      if (sweep) {
        const c = Math.cos(sweep), s = Math.sin(sweep)
        const ahead = height(x + (dx * c + dy * s) * d / range, y + (dy * c - dx * s) * d / range)
        if ((gap < 0) !== (line < ahead)) approach = 1
      }
    }
    if (previous > 0 && gap <= 0) return { cover: 1, behind: 1, exit }
    if (d < stop && previous <= 0 && gap > 0) {
      // Deep inside a slope, its underside can form a false ceiling
      // across the valley. Keep a full near-plane width at the rim so
      // grazing a wall to either side leaves its silhouette intact.
      const width = v.w / v.zoom * flightNear / (1 + flightNear)
      const rim = d + (last - d) * gap / (gap - previous)
      const edge = (rim + width) * (dx * v.s + dy * v.c) / range
      // Once the whole near plane has passed through, clear the
      // attached bank down to its foot, keeping the rotor clearance.
      exit = edge + (7 - edge) * ease((stop - rim - width) / width)
    }
    // The cabin subtends a smaller span near the lens. A clear sightline
    // several metres above a ridge should never make that ridge fade.
    if (gap > 0 && previous > gap) approach = Math.max(approach, 1 - gap / (.85 * (1 - d / range)))
    previous = gap
    if (d === 7) break
    last = d
    d = next(last, 7)
  }
  // A continuous wall can reach the rotor without ever crossing back
  // into open air. Clear that wall to the same limit as a deep exit.
  if (behind && previous <= 0) exit = 7
  const cover = ease(approach)
  return { cover, behind: Math.max(cover, behind), exit }
}

// Use the object's actual projected scale for distant silhouettes and LOD.
export function localScale(v: View, x: number, y: number, z: number) {
  const front = (x - v.centerX) * v.s + (y - v.centerY) * v.c
  const depth = front * v.cos + (z - v.centerZ) * v.sin
  return 1 / Math.max(0.15, 1 - depth * inverseFocal(v))
}

// Test the same expanding frustum as the colour pass. The margin covers
// both the silhouette and the extra depth of its most distant vertex.
// Keep one fast survey pan in reserve for the landscape. This is a
// fraction of the frame so it works at every art pixel scale.
export const panMargin = .025

export function inFrame(v: View, x: number, y: number, z: number, margin: number, edge = 0) {
  const dx = x - v.centerX,
    dy = y - v.centerY,
    dz = z - v.centerZ
  const front = dx * v.s + dy * v.c
  const span = (1 + (margin - front * v.cos - dz * v.sin) * inverseFocal(v)) / v.zoom
  return (
    Math.abs(dx * v.c - dy * v.s) <= v.w * (0.5 + edge) * span + margin &&
    Math.abs(front * v.sin - dz * v.cos) <= v.h * (0.52 + edge) * span + margin
  )
}
