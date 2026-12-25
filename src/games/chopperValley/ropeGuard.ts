import type { BoardingPose } from './crew.ts'
import { bentKnee, ease, plant } from './gait.ts'
import type { Flight, Point } from './flight.ts'
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

// A link can span a limb even if both particles clear it. Project
// against a small sphere at the closest point along the segment.
function avoid(b: Point, a: Point, o: Point, r: number) {
  const x = b[0] - o[0],
    y = b[1] - o[1],
    z = b[2] - o[2]
  const d = x * x + y * y + z * z
  if (d > (r + 0.69) ** 2) return
  const u = a[0] - b[0],
    v = a[1] - b[1],
    w = a[2] - b[2]
  const k = u * u + v * v + w * w
  const t = k > 1e-9 ? clamp(-(x * u + y * v + z * w) / k, 0, 1) : 0
  const nx = x + u * t,
    ny = y + v * t,
    nz = z + w * t
  const e = nx * nx + ny * ny + nz * nz
  if (e >= r * r || e < 1e-10) return
  const scale = (r * Math.sqrt(e) - nx * x - ny * y - nz * z) / e
  if (scale > 0) {
    b[0] += nx * scale
    b[1] += ny * scale
    b[2] += nz * scale
  }
}

export function suitContact(p: Flight['pilot'], pose: BoardingPose, brake = 0, fastening = 0) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const at = (x: number, y: number, z: number): Point => [p.x + c * x - s * y, p.y + s * x + c * y, p.z + z]
  const x = pose.hipX ?? 0,
    y = pose.shift ?? 0,
    z = pose.hips ?? 0.976
  const f = Math.sin(0.71 * pose.duck + 0.022)
  const w = -Math.sin((pose.roll ?? 0) + 0.688 * y)
  const hip = at(x, y, z)
  const chest = at(x + 0.28 * f, y + 0.28 * w, z + 0.254)
  const gaze = (pose.look ?? 0) - 0.45 * pose.duck
  const helmet = at(
    x + 0.046 + 0.47 * f - 0.2 * Math.sin(gaze),
    y + 0.548 * w,
    z + 0.475 + 0.199 * Math.cos(gaze) - 0.22 * (f * f + w * w),
  )
  function leg(side: number) {
    const { ankle, hip, fy, pitch, level } = plant(undefined, side, y, 0, pose.foot?.(side), undefined, x)
    hip[2] += z
    const knee = bentKnee(hip, ankle, side, fy, pose.kneeOut)
    const boot = at(
      ankle[0] + 0.08 * level + 0.061 * pitch,
      ankle[1],
      ankle[2] + 0.08 * pitch - 0.061 * level,
    )
    return { knee: at(...knee), boot }
  }
  const bootRadius = p.rappel?.catch ? 0.19 : 0.171
  const left = leg(-1),
    right = leg(1)
  const catching = p.rappel?.catch ? 1 - ease((p.travel.time - 0.096) / 0.19) : 0
  const spin = (p.rappel?.catch?.angle ?? 0) * (1 - ease(p.travel.time / 0.214))
  const radius =
    0.368 +
    (0.182 + 0.185 * ease((p.z - (p.rappel?.floor ?? 0) - 0.12) / 0.31)) * catching +
    0.082 * Math.abs(Math.sin(spin))
  const guide = at(x + radius * Math.cos(spin), radius * Math.sin(spin), 0)
  // Landing resets the pose clock, but the brake hand is still holding
  // the tail in front of the shins as the pilot pays out the last metre.
  const guiding = p.travel.mode === 'ground' ? 1 :
    p.rappel?.catch ? .641 + .359 * ease(p.travel.time / .064) : ease((p.travel.time - .089) / .19)
  const side =
    ((left.boot[1] + right.boot[1] - 2 * p.y) * c - (left.boot[0] + right.boot[0] - 2 * p.x) * s) * 0.5
  const kneeSide =
    ((left.knee[1] + right.knee[1] - 2 * p.y) * c - (left.knee[0] + right.knee[0] - 2 * p.x) * s) * 0.5
  guide[0] -= s * side
  guide[1] += c * side
  // The free tail must miss the knees. As the fitting clears them,
  // let the last links run straight down from the glove to the belt.
  const grip = p.rappel?.tail?.p[0]
  if (fastening && grip) {
    guide[0] += (grip[0] - guide[0]) * fastening
    guide[1] += (grip[1] - guide[1]) * fastening
  }
  return (b: Point, a: Point, tail = Infinity, length = Infinity) => {
    if (tail <= brake + 0.6 && length < Infinity && brake) {
      const hold = ease((brake + 0.6 - tail) / 0.35) * guiding
      if (hold) {
        const bend =
          clamp(kneeSide - side, -0.05, 0.05) *
          ease((brake - tail - 0.16) / 0.44) *
          ease((Math.hypot(left.boot[0] - hip[0], left.boot[1] - hip[1]) - 0.53) / 0.26)
        const x = (guide[0] - s * bend - a[0]) * hold + (b[0] - a[0]) * (1 - hold)
        const y = (guide[1] + c * bend - a[1]) * hold + (b[1] - a[1]) * (1 - hold)
        const h = -length * hold + (b[2] - a[2]) * (1 - hold)
        const z = length / (Math.hypot(x, y, h) || 1)
        b[0] = a[0] + x * z
        b[1] = a[1] + y * z
        b[2] = a[2] + h * z
      }
    }
    if (
      Math.max(a[2], b[2]) < Math.min(left.boot[2], right.boot[2]) - 0.21 ||
      Math.min(a[2], b[2]) > p.z + 1.85
    )
      return
    avoid(b, a, helmet, 0.209)
    avoid(b, a, chest, 0.253)
    avoid(b, a, hip, 0.224)
    if (Math.min(a[2], b[2]) < p.z + 1.48) {
      avoid(b, a, left.knee, 0.146)
      avoid(b, a, right.knee, 0.146)
      avoid(b, a, left.boot, bootRadius)
      avoid(b, a, right.boot, bootRadius)
    }
  }
}
