import { chimneyEdges } from './chimney.ts'
import { ladderSolids } from './access.ts'
import { ease } from './gait.ts'
import { ladderEnd, rung } from './ladder.ts'
import type { Flight, Point } from './flight.ts'
import { chimney, firstMineWall, inHollow, mineBounds, mineHeight, mineLadder } from './mine.ts'
import type { View } from './view.ts'
import { crossingDuration, inverseFocal } from './visibility.ts'

export type WindowRect = { left: number; bottom: number; width: number; height: number }

// The far lip can stay in view while the pilot hangs below it. On a
// reverse angle, start cutting into the shaft before the near lip hides
// the torso. Clip the sightline against the same edges used for grips.
export function chimneyExposure(v: View, p: Flight['pilot'], depth: number) {
  if (v.firstPerson) return Number(v.centerZ + .9 * v.sin < chimney.z)
  if (depth === 1 || p.z >= chimney.z) return depth
  const lens = inverseFocal(v)
  const x = v.s * v.cos + lens * (v.centerX - p.x)
  const y = v.c * v.cos + lens * (v.centerY - p.y)
  const rise = v.sin + lens * (v.centerZ - p.z - .75)
  let end = Infinity
  for (const e of chimneyEdges) {
    const out = y * e.dx - x * e.dy
    if (out > 0) end = Math.min(end, ((p.x - e.x) * e.dy - (p.y - e.y) * e.dx) / out)
  }
  if (!Number.isFinite(end) || end * lens >= 1) return depth
  const height = p.z + Math.max(0, end * rise)
  return Math.max(depth, ease((chimney.z - height - .16) / 1.16))
}

// When the far edge of the cutaway enters the frame, keep the canyon
// behind it. From below the lip we only want scenery above the opening.
export function chimneyBackground(v: View) {
  if (v.firstPerson) return
  const { x, y, z } = chimney
  if (v.sin + inverseFocal(v) * (v.centerZ - z) > 0) return 'surface'
  // The farthest point of the rock section is 3.52 m behind the centre.
  if (v.project(x - 3.6 * v.s, y + 2.5 - 3.6 * v.c, z).y >= -2) return 'sky'
}

export function chimneyWindow(v: View, width: number, height: number, inward = true) {
  const { x, y, z } = chimney.inside
  const side = v.sin + inverseFocal(v) * (v.centerZ - z)
  if (inward ? side <= 0 : side >= 0) return
  const distance = Math.hypot(v.centerX - x, v.centerY - y - 2.5, v.centerZ - z)
  const amount = 1 - ease((distance - 25) / 15)
  if (!amount) return
  return windowRect(v, [[x - 2.5, y, z], [x + 2.5, y, z],
    [x + 2.5, y + 5, z], [x - 2.5, y + 5, z]], amount, width, height)
}

function windowRect(v: View, corners: Point[], amount: number, width: number, height: number) {
  const lens = inverseFocal(v)
  // Restrict the extra pass to the part of the drawing buffer the
  // opening can actually sample. Expand by an art pixel for MSAA.
  let left = width, right = 0, top = 0, bottom = height
  let behind = 0
  for (const [x, y, z] of corners) {
    const along = (x - v.centerX) * v.s + (y - v.centerY) * v.c
    if (1 - lens * (along * v.cos + (z - v.centerZ) * v.sin) <= 0) behind++
    const point = v.project(x, y, z)
    const u = point.x * width / v.w, w = height - point.y * height / v.h
    left = Math.min(left, Math.floor(u) - 1)
    bottom = Math.min(bottom, Math.floor(w) - 1)
    right = Math.max(right, Math.ceil(u) + 1)
    top = Math.max(top, Math.ceil(w) + 1)
  }
  // project() clamps bearings behind the eye. An opening straddling
  // the eye plane can extend all the way to the edge of the viewport.
  if (behind === corners.length) return
  if (behind) return { left: 0, bottom: 0, width, height, amount }
  left = Math.max(0, left)
  bottom = Math.max(0, bottom)
  right = Math.min(width, right)
  top = Math.min(height, top)
  if (left >= right || bottom >= top) return
  return { left, bottom, width: right - left, height: top - bottom, amount }
}

// Coalesce the horizontal runs of the walking survey into raised slabs.
// A wall can open for a cutaway. A walkable surface stays solid, even
// when an entire other gallery lies between it and the pilot.
function benches() {
  const list: { left: number; right: number; top: number; bottom: number; z: number }[] = []
  const { left, right, top, bottom } = mineBounds
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
    const z = mineHeight(x, y)
    if (z === undefined || z <= 9 || inHollow(x, y)) continue
    const start = x
    while (mineHeight(x + 1, y) === z) x++
    const above = list.find(b => b.z === z && b.left === start && b.right === x + 1 && b.bottom === y)
    if (above) above.bottom++
    else list.push({ left: start, right: x + 1, top: y, bottom: y + 1, z })
  }
  // The face of the rungs stands proud of the ledge. A clear ray
  // over the rock alone can still hide the pilot behind the ladder.
  const { x, y, w, d } = ladderSolids(mineLadder)[0]
  list.push({ left: x - w, right: x + w, top: y - d, bottom: y + d, z: ladderEnd(mineLadder) + rung })
  return list
}
const ledges = benches()

// Raise the eye just enough to see the lower floor under the boots.
// The ray to the feet is steeper than the optical axis because the
// camera is centred above them. Preserve the bearing and stick tilt.
export function minePitch(p: { x: number; y: number; z: number }, centerZ: number, lens: number,
  rotation: number, pitch: number) {
  const s = Math.sin(rotation), c = Math.cos(rotation)
  const offset = (centerZ - p.z) * lens
  let needed = pitch
  for (const { left, right, top, bottom, z } of ledges) {
    if (z <= p.z) continue
    // Ease over the last few centimetres as a boot steps onto a lip.
    const rise = (z - p.z) * ease((z - p.z) / .34)
    const dx = Math.max(0, left - p.x, p.x - right)
    const dy = Math.max(0, top - p.y, p.y - bottom)
    const near = Math.sqrt(dx * dx + dy * dy)
    if (!near || near > 14) continue
    // Sweep along the sightline instead of dividing by the bearing.
    // A glance parallel to a face should roll gently past its end.
    // Start at the closest possible hit and stop as soon as the ray
    // clears this height. The full-weight margin covers half a step.
    for (let d = near; d <= 14; d += Math.min(.14, d * .24)) {
      const run = Math.max(.1, d - Math.min(.19, rise * .13))
      if (rise * Math.cos(needed) <= run * (Math.sin(needed) + offset)) break
      const x = p.x + s * d, y = p.y + c * d
      const miss = Math.max(0, left - x, x - right, top - y, y - bottom)
      const padding = Math.min(.08, .14 * d)
      const margin = Math.min(.66, .67 * d)
      if (miss > margin + padding) continue
      const weight = 1 - ease((miss - padding) / margin)
      const tilt = Math.atan2(rise, run) - Math.asin(offset * run / Math.hypot(rise, run))
      needed = Math.max(needed, pitch + (tilt - pitch) * weight)
    }
  }
  return needed
}

// A small camera turn can change several cutaways at once.
// Store only the last fraction of a second, with one weight per distinct
// view. Repeated draws on pause don't advance a transition.
export const mineCutCount = 12
export function mineCutaways() {
  const data = new Float32Array(mineCutCount * 12)
  const frames: { time: number; pose: number[] }[] = []
  let previous: Flight | undefined
  return (f: Flight, v: View, source = f) => {
    const p = f.pilot, lens = inverseFocal(v)
    const rise = (v.sin + (v.centerZ - p.z) * lens) / Math.max(.04, v.cos)
    const pose = [
      p.x, p.y, p.z, 0,
      v.s, v.c, rise, firstMineWall(p, v.s, v.c),
      v.s * v.cos + lens * (v.centerX - p.x), v.c * v.cos + lens * (v.centerY - p.y), lens, Number(v.firstPerson),
    ]
    const time = f.time
    if (source !== previous || time < frames[0]?.time) frames.length = 0
    previous = source
    const last = frames[0]
    if (last && (last.time === time || pose.every((n, i) => Math.abs(n - last.pose[i]) < .00001))) {
      last.pose = pose
      last.time = time
    } else frames.unshift({ time, pose })
    // Integrate the time spent behind each surface. At 60 Hz the
    // window holds ten simulation ticks, including the partial last one.
    const start = time - crossingDuration
    let count = 0
    while (count < frames.length && count < mineCutCount) {
      const { pose, time: end } = frames[count]
      const from = count + 1 === mineCutCount ? start : Math.max(start, frames[count + 1]?.time ?? start)
      data.set(pose, count * 12)
      // Give newer views more weight, so reversing halfway through a
      // fade starts restoring the surface on the next moving frame.
      data[count * 12 + 3] = (end - from) / crossingDuration *
        (.5 + (.5 * (end + from) - start) / crossingDuration)
      count++
      if (from <= start) break
    }
    frames.length = count
    return { data, count }
  }
}
