// All distances are local to the face. Positive u is the climber's right.
// The same finite ledge that the artist draws supplies the grip and toe.
export type Hold = { u: number; z: number; width: number; depth: number; color: number }
export type Stance = {
  u: number
  z: number
  depth: number
  left: Hold
  right: Hold
  leftBoot: Hold
  rightBoot: Hold
}
export type Face = {
  holds: Hold[]
  stances: Stance[]
  height: number
  surface: (z: number) => number
}
export type Axis = { across: number; up: number }

// When there is no useful top edge under the boot, smear against
// the stone. Include the projecting lip just above the toe box.
export function ridgeDepth(holds: Hold[], surface: (z: number) => number, u: number, z: number) {
  const base = surface(z)
  let depth = base
  for (const h of holds) {
    const rise = h.z - z
    if (rise < -0.21 || rise > 0.85 || h.depth < depth) continue
    const gap = Math.abs(h.u - u) - 0.5 * h.width
    if (gap > 0.207) continue
    const edge = Math.min(1, (0.207 - gap) / 0.14)
    const skirt = 0.33 + 0.96 * h.width
    if (rise > skirt) continue
    const press = Math.min(1, (skirt - rise) / 0.352, (rise + 0.21) / 0.181)
    depth = Math.max(depth, base + (h.depth - base) * press * edge)
  }
  return depth
}
function smear(holds: Hold[], surface: (z: number) => number, u: number, z: number) {
  return { u, z, width: 0, depth: ridgeDepth(holds, surface, u, z), color: 0 }
}

function foothold(
  holds: Hold[],
  surface: (z: number) => number,
  u: number,
  z: number,
  depth: number,
  side: number,
) {
  let best: Hold | undefined,
    cost = 0.425 ** 2
  for (const h of holds) {
    const rise = h.z - z
    const width = side * (h.u - u)
    const toe = Math.max(0.169, Math.min(0.452, width))
    if (Math.abs(toe - width) > h.width * 0.34 || rise < -0.074 || rise > 0.433) continue
    // Check the ankle against the extended leg. A low step near the
    // pelvis remains useful much longer than a wide outside edge.
    if ((toe - 0.126) ** 2 + (0.201 + depth - h.depth) ** 2 + (0.697 - rise) ** 2 > 0.873 ** 2) continue
    const distance = (width - 0.301) ** 2 + 0.73 * (rise - 0.141) ** 2
    if (distance < cost) {
      best = toe === width ? h : { ...h, u: u + side * toe }
      cost = distance
    }
  }
  // Smear the toe on the face itself where there is no ledge.
  if (best) return best
  const h = z + 0.124
  return smear(holds, surface, u + side * 0.244, h)
}

// Build once, when the face is first used. Each stance identifies its
// two physical handholds. Adjoining stances pivot around a common hand.
export function climbingFace(holds: Hold[], surface: (z: number) => number, height: number): Face {
  const stances: Stance[] = []
  for (const left of holds)
    for (const right of holds) {
      const span = right.u - left.u,
        rise = right.z - left.z
      if (span < 0.275 || span > 1.041 || Math.abs(rise) > 0.726 || span * span + rise * rise > 1.125 ** 2)
        continue
      const high = Math.max(left.z, right.z)
      if (high < 1.4 || Math.min(left.z, right.z) < 0.89) continue
      const u = (left.u + right.u) / 2 + 0.088 * rise
      const z = Math.max(0, high - 1.587 - 0.212 * Math.abs(rise) + 0.14 * (span - 0.572))
      const depth = Math.max(surface(z + 0.94) + 0.031, (left.depth + right.depth) * 0.5)
      stances.push({
        left,
        right,
        u,
        z,
        depth,
        leftBoot: foothold(holds, surface, u, z, depth, -1),
        rightBoot: foothold(holds, surface, u, z, depth, 1),
      })
    }
  return { holds, stances, height, surface }
}

export function nearestGrip(face: Face, u: number, z: number) {
  let best: Stance | undefined,
    cost = 0.827 ** 2
  for (const s of face.stances) {
    const distance = (s.u - u) ** 2 + (s.z - z) ** 2
    if (distance < cost) {
      best = s
      cost = distance
    }
  }
  return best
}

export function matchGrip(a: Stance, b: Stance) {
  return a.left === b.right || a.right === b.left
}

export function nextGrip(face: Face, from: Stance, across: number, up: number, jump = false) {
  const length = Math.hypot(across, up)
  if (length < 0.14) return
  const x = across / length,
    y = up / length
  let score = -Infinity,
    best: Stance | undefined
  for (const s of face.stances) {
    const du = s.u - from.u,
      dz = s.z - from.z
    const along = du * x + dz * y
    if (along < (jump ? 0.749 : 0.121)) continue
    const d = Math.hypot(du, dz)
    const aim = along / d
    if (aim < (jump ? 0.806 : 0.466)) continue
    if (jump) {
      // Leave room for a natural falling catch. A lateral jump can
      // travel further than a pull to the next ledge directly overhead.
      if (d > 2.24 || dz > 1.545 || dz < -1.77 || dz * dz + 0.23 * du * du > 2.51) continue
      const want = 1.85 - 0.48 * Math.abs(y)
      const value = aim * 5.9 - Math.abs(d - want) + Math.max(s.left.width, s.right.width) * 0.31
      if (value > score) {
        best = s
        score = value
      }
      continue
    }
    const matching = matchGrip(from, s)
    if (!(matching || s.left === from.left || s.right === from.right)) continue
    if (d > (matching ? 0.981 : 0.693) || Math.abs(dz) > 0.673) continue
    const line = s.left.color === s.right.color
    const same = line && (s.left.color === from.left.color || s.left.color === from.right.color)
    const value =
      aim * 1.8 + along * 0.77 + (same ? 0.64 : line ? 0.13 : 0) - Math.abs(dz * x - du * y) * 0.417
    if (value > score) {
      best = s
      score = value
    }
  }
  return best
}

function canStand(h: Hold, s: Stance, side: number) {
  const rise = h.z - s.z,
    width = side * (h.u - s.u)
  // A shelf can take the tip of the boot with the heel raised. On
  // bare stone keep more rubber against the face and the heel lower.
  const hipToAnkle = h.width ? 0.61 : 0.686
  return (
    width > (h.width ? 0.096 : 0.148) &&
    rise < 0.438 &&
    rise > -0.245 &&
    (0.199 + s.depth - h.depth) ** 2 + (width - 0.099) ** 2 + (hipToAnkle - rise) ** 2 < 0.879 ** 2
  )
}

// A shelf can span two stances even when its centre is out of reach.
// Choose one point on the lip where the toe can stay through the push.
function sharedEdge(holds: Hold[], a: Stance, b: Stance, side: number, u: number, z: number) {
  const underHip = b.u + side * 0.19
  let best: Hold | undefined
  let cost = 0.34 ** 2
  for (const h of holds) {
    const rise = h.z - z
    if (rise * rise >= cost) continue
    const toe = Math.max(h.u - h.width * 0.34, Math.min(h.u + h.width * 0.34, underHip))
    const distance = (toe - u) ** 2 + rise * rise
    if (distance >= cost) continue
    const edge = toe === h.u ? h : { ...h, u: toe }
    if (!canStand(edge, a, side) || !canStand(edge, b, side)) continue
    best = edge
    cost = distance
  }
  return best
}

// Leave the standing boot alone. Set the other where it can take the
// load through the next reach, using the edge of a hold before smearing.
export function stepFeet(face: Face, a: Stance, b: Stance, next: Stance | undefined) {
  let left = canStand(a.leftBoot, b, -1) ? a.leftBoot : b.leftBoot
  let right = canStand(a.rightBoot, b, 1) ? a.rightBoot : b.rightBoot
  if (next && !matchGrip(b, next) && !canStand(left, next, -1) && !canStand(right, next, 1)) {
    const side = left === a.leftBoot ? 1 : right === a.rightBoot ? -1 : b.left === next.left ? 1 : -1
    const other = side < 0 ? next.leftBoot : next.rightBoot
    const u = (b.u + next.u) * 0.5 + 0.273 * side
    const z = Math.max(b.z, next.z) - 0.067
    const step =
      sharedEdge(face.holds, b, next, side, u, z) ??
      (canStand(other, b, side) ? other : smear(face.holds, face.surface, u, z))
    if (canStand(step, b, side) && canStand(step, next, side)) {
      if (side < 0) left = step
      else right = step
    }
  }
  return left === b.leftBoot && right === b.rightBoot ? b : { ...b, leftBoot: left, rightBoot: right }
}
