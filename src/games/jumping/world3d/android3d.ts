import { ArtPath, appendTransformed, IDENTITY } from '../webgl/artPath.ts'
import { flatten, signedArea } from '../webgl/geometry.ts'
import { traceLegFoot, traceTorso, traceBack, nearArmFront } from '../athleteDraw.ts'
import {
  limbPlates,
  headShell,
  torso,
  paintHead,
  androidRearArmColor,
  withAndroidBuild,
  androidMaterials,
  type AndroidMaterials,
} from '../androidArtwork.ts'
import { handGeometry, traceAndroidHand } from '../androidHand.ts'
import { withinSocket } from '../athleteLimits.ts'
import { bodySize } from '../sizeFrame.ts'
import { wallFrameAngle } from '../wallFrame.ts'
import { FOOT_CONTACT, footPoint } from '../footwork.ts'
import { paintVisor } from '../repulsorBotRender.ts'
import { FOREARM, UPPER_ARM, add, solveNear, type AthletePose, type Leg } from '../athleteRig.ts'
import type { Player } from '../characterTypes.ts'
import type { Limb } from '../limbPose.ts'
import type { MeshBuilder, Vec3 } from './meshes.ts'
import { POD_FLOOR, SILL_FRONT_Z } from './bays3d.ts'
import type { Passage } from './passages3d.ts'
import { CLIMBER_Z } from './ladders3d.ts'
import { FIGURE_SELF } from './space.ts'
import { sleeveSolid } from './equipment3d.ts'
import { ballGripInset } from './props3d.ts'

export interface AndroidLighting {
  opacity: number
  occ: Float32Array
  head: number[]
  u: number[]
  spine: number[]
  faceColor: number[]
  cell: number[]
  bot: boolean
  visor: boolean
  back: number
  front: number
}

const masks = new Map<string, HTMLCanvasElement>()
/** Reuse the painted face including the original mirrored turn, projected onto
 * the headShell. Quantization is below a texel even in the enlarged camera. */
export function faceMask({ bot, visor, back, front }: AndroidLighting) {
  const key = [bot, visor, Math.round(256 * back), Math.round(front * 256)].join('/')
  const mask = masks.get(key)
  if (mask) {
    // Turns can visit many masks. Keep frequently used profiles resident.
    if (masks.size >= 64) {
      masks.delete(key)
      masks.set(key, mask)
    }
    return mask
  }
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 })
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, 128, 128)
  ctx.translate(64, 64)
  ctx.scale(10, 10)
  paintHead(
    ctx,
    [0, 0],
    0,
    { ...androidMaterials('#000'), cranial: '#000', face: '#f00', eye: bot ? undefined : '#0f0' },
    1,
    1,
    back,
    front,
    false,
  )
  if (visor) paintVisor(ctx, front, back, '#0f0')
  if (masks.size >= 64) masks.delete(masks.keys().next().value!)
  masks.set(key, canvas)
  return canvas
}
type Vertex = [Vec3, Vec3]
type XY = readonly [number, number]
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
const ringSamples = (n: number) => Array.from({ length: n }, (_, i) => [Math.cos((i * 2 * Math.PI) / n), Math.sin((i * 2 * Math.PI) / n)])
const circle = ringSamples(12),
  small = ringSamples(8),
  joint = ringSamples(6)
/** Closed shells around the solved pose. Depth is in local body units, so all
 * attachment points inherit wall orientation, facing, gravity and Rbot scale. */
export function androidSolid(
  mesh: MeshBuilder,
  p: Player,
  solved: AthletePose,
  colors: AndroidMaterials,
  baseZ: number,
  floor: number,
  held: boolean,
  powered?: boolean,
  zoom = 1,
  passage?: Passage,
): AndroidLighting {
  const pose = withAndroidBuild(solved),
    bot = powered !== undefined

  let bootYaw: { cx: number; cz: number; cos: number; sin: number } | null = null
  function swivel(x: number, y: number, z: number, isNormal: boolean): Vec3 {
    if (!bootYaw) return [x, y, z]
    const { cx, cz, cos, sin } = bootYaw
    const px = isNormal ? 0 : cx,
      pz = isNormal ? 0 : cz
    return [px + (x - px) * cos - (z - pz) * sin, y, pz + (x - px) * sin + (z - pz) * cos]
  }
  const scale = bodySize(p),
    sx = p.facing,
    sy = p.inverted ? -1 : 1
  // Leave clearance for the rear half of the body when entering the
  // ladder passage. Keep every knee and hand on the near side of its rails.
  const ladder = passage ? 0 : Math.min(1, Math.max(0, (baseZ - CLIMBER_Z + 20) / 20))
  const centerZ = baseZ - 4.5 * scale * ladder, baseY = p.y - (passage?.lift ?? 0)
  // Keep the same silhouette at game zoom with half as many submitted vertices.
  const detailed = zoom * scale > 2
  const angle = wallFrameAngle(p.wall),
    c = Math.cos(angle),
    s = Math.sin(angle)
  const orient = (x: number, y: number, z: number): Vec3 => [x * sx * c - y * sy * s, x * sx * s + y * sy * c, z]
  const point = (x: number, y: number, z: number): Vec3 => {
    const a = orient(...swivel(x, y, z, false))
    // Even a foreshortened sleeve on the far arm must stay this side
    // of the stile. Compress only the last two units of clearance.
    const depth = centerZ + scale * a[2],
      excess = passage ? 0 : depth - CLIMBER_Z
    return [p.x + scale * a[0], baseY + scale * a[1], excess > 0 ? CLIMBER_Z + (2 * excess) / (2 + excess) : depth]
  }
  const vec = (q: XY, z: number) => point(q[0], q[1], z)
  const unit = (x: number, y: number, z: number) => {
    const k = 1 / (Math.hypot(x, y, z) || 1)
    return orient(...swivel(x * k, y * k, z * k, true))
  }
  const { head, hip, shoulder, waist, headTilt: tilt = 0, headScale: hs, headWidth: hw, boneWidth: bone } = pose
  const back = !!p.climbing || (pose.backView ?? 0) > 0
  const occ = new Float32Array(11 * 8)
  const occPart = (key: number, a: Vec3, b: Vec3, ra: number, rb = ra) => occ.set([...a, ra * scale, ...b, rb * scale], key * 8)
  const faceAxis = orient(Math.cos(tilt), Math.sin(tilt), 0)
  const faceUp = orient(-Math.sin(tilt), Math.cos(tilt), 0)
  const H = vec(head, -0.42),
    S = vec(shoulder, 0),
    W = vec(waist, 0)
  const t = colors.accent ? Math.max(0, Math.min(1, ((pose.backView ?? 0) - 0.3) / 0.4)) : 0
  const figure = {
    opacity: passage?.opacity ?? 1,
    occ,
    head: [...H, 1 / (12.8 * hs * scale)],
    u: [faceAxis[0] / hw, faceAxis[1] / hw, faceUp[0], faceUp[1]],
    bot,
    faceColor: [...rgb(colors.face), Number(bot)],
    spine: [S[0], S[1], W[0], W[1]],
    cell: [rgb(colors.mark)[0], rgb(colors.joint)[0], t * t * (3 - 2 * t), scale],
    back: pose.backView ?? 0,
    front: pose.faceView ?? 0,
    visor: !!powered && !p.climbing && (pose.backView ?? 0) < 0.5,
  }
  let ink = '',
    kind = 0
  const tri = (a: Vertex, b: Vertex, c: Vertex) =>
    mesh.smoothTriangle([a[0], b[0], c[0]], [a[1], b[1], c[1]], ink, FIGURE_SELF, -100 - kind, floor)
  function join(a: Vertex[], b: Vertex[]) {
    if (a.length === 1) {
      for (let j = 0; j < b.length; j++) tri(a[0], b[j], b[(j + 1) % b.length])
      return
    }
    if (b.length === 1) {
      for (let j = 0; j < a.length; j++) tri(a[j], b[0], a[(j + 1) % a.length])
      return
    }
    for (let j = 0; j < a.length; j++) {
      const k = (j + 1) % a.length
      tri(a[j], b[j], b[k])
      tri(a[j], b[k], a[k])
    }
  }
  // A complete tapered body from the exact projected endpoints, terminal
  // widths and cap lengths of the original. The other axis follows rig depth.
  function tube(a: XY, b: XY, az: number, bz: number, ra: number, rb: number, capA: number, capB: number, color: string, group: number) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = bz - az,
      L = Math.hypot(dx, dy)
    if (L < 0.001) return
    const vx = dx / L,
      vy = dy / L,
      nx = -vy,
      ny = vx
    const denom = Math.hypot(L, dz),
      slope = dz / denom,
      axial = L / denom
    const taper = (ra - rb) / denom
    ink = color
    kind = group
    const ring = (t: number, r: number, offset: number, rad: number, axialN: number): Vertex[] => {
      const x = a[0] + dx * t + vx * offset,
        y = a[1] + dy * t + vy * offset,
        z = az + dz * t
      if (rad === 0) return [[point(x, y, z), unit(vx * axialN * axial, vy * axialN * axial, slope * axialN)]]
      return (detailed ? circle : group === 12 ? joint : small).map(([side, deep]) => {
        const nside = side * rad,
          ndepth = deep * rad,
          na = axialN + taper * rad
        const normal = unit(
          nside * nx + vx * (na * axial - slope * ndepth),
          nside * ny + vy * (na * axial - slope * ndepth),
          na * slope + axial * ndepth,
        )
        return [point(x + nx * r * nside, y + ny * r * nside, z + r * ndepth), normal]
      })
    }
    let last = ring(0, ra, -capA * ra * 0.5, 0, -1)
    const next = (r: Vertex[]) => {
      join(last, r)
      last = r
    }
    // Joint tubes are mostly inside the shells. Their hidden caps need
    // no intermediate ring at gameplay size.
    if (detailed || group !== 12) next(ring(0, ra, -capA * ra * 0.32, 0.75, -0.76))
    next(ring(0, ra, 0, 1, 0))
    next(ring(1, rb, 0, 1, 0))
    if (detailed || group !== 12) next(ring(1, rb, capB * rb * 0.32, 0.75, 0.76))
    next(ring(1, rb, capB * rb * 0.5, 0, 1))
  }
  // Rounded closed sections, with both poles and a single shared perimeter.
  function solid(points: readonly number[], depth: number, rz: number, color: string, group: number, round = 1) {
    const n = points.length / 2
    if (n < 3) return
    let cx = 0,
      cy = 0
    for (let i = 0; i < n; i++) {
      cx += points[i * 2] / n
      cy += points[i * 2 + 1] / n
    }
    const sign = Math.sign(signedArea(points))
    const edge = []
    for (let i = 0; i < n; i++) {
      const x = points[2 * i],
        y = points[2 * i + 1],
        a = (i + n - 1) % n,
        b = (i + 1) % n
      const px = x - points[2 * a],
        py = y - points[2 * a + 1],
        qx = points[2 * b] - x,
        qy = points[2 * b + 1] - y
      const dp = Math.hypot(px, py) || 1,
        dq = Math.hypot(qx, qy) || 1
      let nx = sign * (py / dp + qy / dq),
        ny = -sign * (px / dp + qx / dq)
      const k = Math.hypot(nx, ny) || 1
      nx /= k
      ny /= k
      edge.push([x - cx, y - cy, nx, ny])
    }
    ink = color
    kind = group
    let last: Vertex[] = [[point(cx, cy, depth + rz), orient(0, 0, 1)]]
    const count = group === 0 ? (detailed ? 10 : 6) : detailed ? 6 : 4
    for (let l = 1; l <= count; l++) {
      const a = (l * Math.PI) / count,
        cs = Math.cos(a),
        sn = Math.sin(a),
        profile = Math.pow(sn, round)
      const next: Vertex[] =
        l === count
          ? [[point(cx, cy, depth - rz), orient(0, 0, -1)]]
          : edge.map(([dx, dy, nx, ny]) => [
              point(cx + dx * profile, cy + dy * profile, depth + rz * cs),
              unit(nx * sn, ny * sn, cs * round),
            ])
      join(last, next)
      last = next
    }
  }
  const outline = (fn: (p: ArtPath) => void, tol = 0.12) => {
    const path = new ArtPath()
    fn(path)
    const commands: number[] = []
    appendTransformed(commands, path.commands, IDENTITY)
    return flatten(commands, tol).map((c) => c.points)
  }
  const depths = (limb: Limb, near: boolean, arm: boolean) => {
    const side = near ? -1 : 1,
      base = arm ? 5.25 : 2.95
    const rear = pose.backView ?? 0
    const root = base * side * (1 - 0.86 * rear)
    const grip = arm && p.climbing ? 1 - nearArmFront(p, pose) : 0
    // Clinch choreography puts the player’s outer arm over Rbot’s gauntlet.
    const j = limb.jointDepth ?? 0,
      e = limb.endDepth ?? 0
    if (arm && held && !bot) return near ? [root, -12.5, -11.65] : [root, 12.5, 11.65]
    if (arm && held && bot && near) return [root, -5.35, -5.1]
    const jz = root + j,
      ez = root + e
    const fit = (depth: number) => depth - ladder * Math.max(0, depth - 4.5)
    return [root, fit(jz * (1 - 0.52 * grip) + grip * 3), fit(ez * (1 - 0.55 * grip) + grip * 5)]
  }
  // The contact solver touches a circle on the play plane. At either palm's
  // depth the sphere recedes, most noticeably on the smallest balls. Seat
  // the mitt along its normal. Let the shoulder carry most of that small
  // adjustment, keeping the bones rigid and the wrist short even at full reach.
  const propGrip = (part: Limb, near: boolean) => {
    const radius = p.pushing?.gripRadius
    if (radius === undefined || !part.handOpen || !part.hand || part.handAngle === undefined) return part
    const x = Math.sin(part.handAngle), y = -Math.cos(part.handAngle)
    const [nx, ny] = orient(x, y, 0)
    const z = centerZ + scale * depths(part, near, true)[2]
    const inset = radius ? ballGripInset(radius, nx, ny, z) / scale : 0
    // Allow for the rounded edge of the open mitt.
    const travel = (radius ? Math.min(2, inset + 0.3) : 0.18) * part.handOpen
    const shift: [number, number] = [-x * travel, -y * travel]
    const wrist = add(part.end, [shift[0] * 0.8, shift[1] * 0.8])
    const dx = wrist[0] - part.root[0], dy = wrist[1] - part.root[1]
    const reach = Math.hypot(dx, dy)
    // Carry the load on extended arms with a little elbow bend. During
    // approach and release the open hand blends the shoulder back to rest.
    const extension = UPPER_ARM + FOREARM - 0.18
    const pull = (reach - extension) * part.handOpen / (reach || 1)
    const root = withinSocket(shoulder, add(part.root, [pull * dx, pull * dy]))
    const arm = solveNear({ ...part, root }, wrist, UPPER_ARM, FOREARM)
    return { ...arm, hand: add(part.hand, shift) }
  }
  const limb = (part: Limb | Leg, near: boolean, key: number) => {
    const arm = !('footFacing' in part)
    const [r, j, e] = depths(part, near, arm)
    const { root: a, joint: b, end: d } = part
    const shell = near ? colors.shell : arm ? androidRearArmColor(colors) : colors.rear
    const upper = arm ? 1.26 : 1.7,
      lower = arm ? 1.02 : 1.29
    tube(a, b, r, j, (arm ? 1.2 : 2.1) * bone, upper * bone, 1.25, 1.45, colors.joint, 12)
    tube(b, d, j, e, upper * bone, lower * bone, 1.35, 1.4, colors.joint, 12)
    const plates = limbPlates(arm, pose)
    for (let i = 0; i < 2; i++) {
      const [from, to, ra, rb, A, B] = plates[i]
      const u = i ? b : a,
        v = i ? d : b
      const at = (t: number): XY => [u[0] + t * (v[0] - u[0]), u[1] + t * (v[1] - u[1])]
      const start = at(from),
        end = at(to)
      const z = (t: number) => (i ? j + (e - j) * t : r + (j - r) * t)
      tube(start, end, z(from), z(to), ra, rb, A, B, shell, key + i)
      occPart(key + i, vec(start, z(from)), vec(end, z(to)), ra * 0.85, rb * 0.85)
    }
    if (arm) {
      // The sleeve stays on the same physical arm across a turn. Its long
      // axis follows both wrist depth and projected forearm foreshortening.
      const tool = p.heldTool
      if (tool && near === p.facing >= 0) {
        const dx = d[0] - b[0],
          dy = d[1] - b[1],
          len = Math.hypot(dx, dy)
        const angle = Math.atan2(dy, dx),
          c = Math.cos(angle),
          s = Math.sin(angle),
          k = tool.size / 40
        const squash = Math.min(1, len / FOREARM),
          rise = (e - j) / FOREARM
        const place = (u: number, v: number, z: number) =>
          point(
            (d[0] + b[0]) * 0.5 + k * (u * c * squash - v * s),
            (d[1] + b[1]) * 0.5 + k * (u * s * squash + v * c),
            (j + e) * 0.5 + k * (z + rise * u),
          )
        sleeveSolid(mesh, tool.kind, place, FIGURE_SELF, floor, tool.blocked)
      }
      const palm = handGeometry(part).palm
      tube(d, palm, e, e, 0.76 * bone, 0.65 * bone, 1, 1, colors.joint, 12)
      for (const pts of outline((path) => traceAndroidHand(path, part, pose.handScale)))
        solid(pts, e, 1.6 * pose.handScale, shell, key + 1, 0.85)
    } else {
      // A foot seen end-on keeps its depth instead of collapsing to a line.
      const f = Math.min(1, Math.abs(part.footFacing))
      const turn = f < 0.9999 && !part.rear
      if (turn) bootYaw = { cx: d[0], cz: e, cos: f, sin: (near ? -1 : 1) * Math.sqrt(1 - f * f) * (Math.sign(part.footFacing) || 1) }
      const leg = turn
        ? { ...part, footFacing: Math.sign(part.footFacing) || 1, footAngle: part.footAngle * f, toeAngle: part.toeAngle * f }
        : part
      for (const pts of outline((path) => traceLegFoot(path, leg, pose)))
        solid(pts, e - (part.rear ?? 0) * 1.25, pose.boot ? 3.05 : 2.15, colors.grip, 13, 0.56)
      bootYaw = null
    }
  }
  const body = outline((path) =>
    back
      ? traceBack(path, hip, waist, shoulder, pose.backView ?? 0, Math.sign(p.climbing?.lean ?? 0) * p.facing || 1, bone)
      : traceTorso(path, hip, waist, shoulder, bone, pose.waistInset),
  )
  for (const pts of body) solid(pts, 0, 2.65 * bone, colors.joint, 12, 0.62)
  const shells = outline((path) => torso(path, pose, back))
  solid(shells[0], -0.18, 4.25 * pose.chestScale, colors.shell, 1, 0.67)
  solid(shells[1], -0.18, 3.65 * pose.waistScale, colors.shell, 2, 0.72)
  occPart(1, S, W, 3.6, 2.8)
  occPart(2, vec(hip, 0), vec(hip, 0), 3.4)
  tube(shoulder, head, 0, -0.42, 1.85 * bone, 1.14 * bone, 1, 1, colors.joint, 12)
  for (const pts of outline((path) => headShell(path, head, tilt, hw, hs), 0.058))
    solid(pts, -0.42, 5.45 * hs * hw, colors.cranial, 0, 0.91)
  occPart(0, H, H, 5.12 * hs)
  limb(pose.backLeg, false, 3)
  limb(pose.frontLeg, true, 5)
  limb(propGrip(pose.backArm, false), false, 7)
  limb(propGrip(pose.frontArm, true), true, 9)
  return figure
}
export function heelContacts(mesh: MeshBuilder, p: Player, pose: AthletePose, passage?: Passage) {
  if (!p.grounded || p.inverted || p.wall || p.climbing || p.waterMotion) return
  const k = bodySize(p)
  const slope = Math.tan(p.groundAngle)
  for (const leg of [pose.backLeg, pose.frontLeg]) {
    if (!leg.planted && leg.end[1] < -7) continue
    let low = -Infinity,
      left = Infinity,
      right = -Infinity
    const pts = FOOT_CONTACT.map((q) => footPoint(q, leg.footAngle * leg.footFacing, leg.toeAngle * leg.footFacing))
    for (const pt of pts) low = Math.max(low, pt[1])
    for (const [x, y] of pts)
      if (low - y < 0.34) {
        left = Math.min(x, left)
        right = Math.max(x, right)
      }
    const x = p.x + (leg.end[0] + (left + right) * 0.5 * leg.footFacing) * p.facing * k
    const floor = p.y + slope * (x - p.x)
    const z = (passage?.z ?? 0) + ((leg === pose.frontLeg ? -2.95 : 2.95) + (leg.endDepth ?? 0)) * k
    const onSill = passage?.pod && z >= SILL_FRONT_Z
    const surface = floor - (onSill ? POD_FLOOR : 0)
    const gap = Math.abs(p.y - (passage?.lift ?? 0) + (leg.end[1] + low) * k - surface) / k
    if (gap >= 3.2) continue
    const weight = (1 - Math.min(1, Math.max(0, gap - 0.2) / 3)) ** 2
    const w = ((right - left) * 0.5 + 1.15) * k
    const center: Vec3 = [x, surface - 0.24, z]
    for (const [span, alpha] of [
      [1.4, 0.105],
      [1, 0.225],
    ]) {
      const ink = 'rgba(12,18,19,' + (alpha * weight * (passage?.opacity ?? 1)).toFixed(2) + ')'
      const edge = circle.map(([dx, dz]): Vec3 => {
        const depth = z + dz * span * 7 * k
        return [x + dx * span * w, center[1] + dx * span * w * slope, onSill ? Math.max(SILL_FRONT_Z, depth) : depth]
      })
      for (let i = 0; i < edge.length; i++) mesh.triangle(center, edge[i], edge[(i + 1) % edge.length], [0, -1, 0], ink, 0, 1)
    }
  }
}
