// Athlete artwork: skin outlines and Canvas drawing of a solved pose.
import { reportHead } from './debugFrames.ts'
import { drawOrigin, PIXEL_TOLERANCE, pushingSlidingCrate } from './pixelGrid.ts'
import { wallFrameAngle } from './wallFrame.ts'
import { ArtPath } from './webgl/artPath.ts'
import { bodySize } from './sizeFrame.ts'
import { androidEyes, androidMaterials, androidRearArmColor, drawAndroidArm, drawAndroidEyes, drawAndroidHead, drawAndroidLeg, drawAndroidTorso, traceAndroidShell, withAndroidBuild } from './androidArtwork.ts'
import type { AndroidAppearance, AndroidMaterials } from './androidArtwork.ts'
import { handGeometry, traceAndroidHand } from './androidHand.ts'
import { footContours, handOutline } from './athleteClearance.ts'
import { athletePose, presentedAthletePose } from './athletePose.ts'
import { FOREARM, HEAD_RADIUS, TAU, add, lerp, smooth } from './athleteRig.ts'
import type { AndroidBuild, AthletePose, Leg } from './athleteRig.ts'
import { FOOT_BALL, footPoint } from './footwork.ts'
import type { Limb, Point } from './limbPose.ts'
import { drawSleeve } from './sleeveArtwork.ts'
import type { Player } from './characterTypes.ts'
import type { PaintBounds } from './worldPaint.ts'

export type AthleteOutline = Pick<CanvasPath, 'moveTo' | 'lineTo' | 'quadraticCurveTo' | 'bezierCurveTo' | 'ellipse' | 'closePath'>
const SHOULDER_SOCKET_RADIUS = 1.2
const NECK_ART_RADIUS = 1.5
function fillShape(ctx: CanvasRenderingContext2D, path: Path2D, color: string) {
  ctx.fillStyle = color; ctx.fill(path)
}
/** Simple connected shapes, with just enough taper to keep bent limbs readable. Every contour winds the same way,
 * so intersecting shapes stay solid. */
function traceSegment(path: AthleteOutline, a: Point, b: Point, r0: number, r1: number, belly: number) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const ux = (b[0] - a[0]) / length, uy = (b[1] - a[1]) / length, nx = -uy, ny = ux
  const side = (t: number, radius: number): Point => [lerp(a[0], b[0], t) + nx * radius, lerp(a[1], b[1], t) + ny * radius]
  const p0 = side(0, r0), p1 = side(1, r1), p2 = side(1, -r1), p3 = side(0, -r0)
  const mid0 = side(.38, belly), mid1 = side(.38, -belly)
  path.moveTo(...p0); path.quadraticCurveTo(...mid0, ...p1)
  path.quadraticCurveTo(b[0] + ux * r1, b[1] + uy * r1, ...p2)
  path.quadraticCurveTo(...mid1, ...p3); path.quadraticCurveTo(a[0] - ux * r0, a[1] - uy * r0, ...p0)
  path.closePath()
}
/** A taller foot grows up from its sole, which stays on the ground. */
const growFromSole = (y: number, height: number) => FOOT_BALL[1] + (y - FOOT_BALL[1]) * height
/** A boot (AndroidBuild.boot) in the foot's own units, ankle at the origin and sole on the player's. Its top is as
 * wide as the end of a full calf plate (calfScale 2.4) and meets it there, so the shin's outline runs on down into
 * the foot with no cuff over the shin. The low, rounded toe bends at the ball like the shoe's. */
const bootContours: [boolean, Point[][]][] = [
  [false, [[[-3.85, -1.7], [-3.85, 1]], [[-3.85, 1], [-3.85, 2.8], [-2.3, 2.8]], [[-2.3, 2.8], [2.2, 2.8]],
    [[2.2, 2.8], [2.2, -.2]], [[2.2, -.2], [3.9, -.6], [3.9, -1.7]], [[3.9, -1.7], [0, -2.1], [-3.85, -1.7]]]],
  [true, [[[2.2, 2.8], [5.8, 2.8]], [[5.8, 2.8], [7.6, 2.8], [7.9, .4], [6.4, -.3]],
    [[6.4, -.3], [4.2, -1], [2.2, -.2]], [[2.2, -.2], [2.2, 2.8]]]],
]
/** The boot's sole seen end on, as the body turns its back: as wide as the calf plate. */
const BOOT_REAR: Point = [3.6, 1.8], SHOE_REAR: Point = [2.1, 1.8]
type FootBuild = Partial<Pick<AndroidBuild, 'footScale' | 'footHeight' | 'boot'>>
function traceFoot(path: AthleteOutline, ankle: Point, angle: number, facing = 1, toeAngle = 0, profile = 1, scale = 1, height = 1, shape = footContours) {
  const at = (p: Point, toe: boolean): Point => {
    const point = footPoint([p[0] * scale, growFromSole(p[1], height)], angle * facing, toeAngle * facing, toe)
    return [ankle[0] + point[0] * facing * profile, ankle[1] + point[1]]
  }
  for (const [toe, contours] of shape) {
    path.moveTo(...at(contours[0][0], toe))
    for (const contour of contours) {
      if (contour.length === 2) path.lineTo(...at(contour[1], toe))
      else if (contour.length === 3) path.quadraticCurveTo(...at(contour[1], toe), ...at(contour[2], toe))
      else path.bezierCurveTo(...at(contour[1], toe), ...at(contour[2], toe), ...at(contour[3], toe))
    }
    path.closePath()
  }
}
function traceRound(path: AthleteOutline, center: Point, rx: number, ry = rx) {
  path.ellipse(...center, rx, ry, 0, 0, -TAU, true); path.closePath()
}
/** The dark frame of a leg, `bone` times the player's thickness: the artwork's and its shadow's. */
function traceLegFrame(path: AthleteOutline, leg: Leg, bone = 1) {
  traceSegment(path, leg.root, leg.joint, 2.2 * bone, 1.65 * bone, 2.2 * bone); traceRound(path, leg.joint, 1.7 * bone)
  traceSegment(path, leg.joint, leg.end, 1.7 * bone, 1.25 * bone, 1.8 * bone); traceRound(path, leg.end, 1.3 * bone)
}
/** The dark frame of an arm to the wrist, `bone` times the player's thickness. The hand is traced on its own. */
function traceArmFrame(path: AthleteOutline, arm: Limb, bone = 1) {
  const { palm } = handGeometry(arm), socket = SHOULDER_SOCKET_RADIUS * bone
  traceRound(path, arm.root, socket); traceSegment(path, arm.root, arm.joint, socket, 1.35 * bone, socket); traceRound(path, arm.joint, 1.4 * bone)
  traceSegment(path, arm.joint, arm.end, 1.4 * bone, .75 * bone, 1.3 * bone)
  if (Math.hypot(palm[0] - arm.end[0], palm[1] - arm.end[1]) > .01) traceSegment(path, arm.end, palm, .75 * bone, .65 * bone, .75 * bone)
}
function drawLeg(ctx: CanvasRenderingContext2D, limb: Leg, color: string, materials: AndroidMaterials, pose: AndroidBuild) {
  const frame = new ArtPath(); traceLegFrame(frame, limb, pose.boneWidth)
  fillShape(ctx, frame, materials.joint)
  drawAndroidLeg(ctx, limb, color, pose)
  const foot = new ArtPath(); traceLegFoot(foot, limb, pose)
  fillShape(ctx, foot, materials.grip)
}
/** The foot, and as the body turns its back, the sole seen end on: an oval resting on the same sole line. */
export function traceLegFoot(path: AthleteOutline, leg: Leg, { footScale = 1, footHeight = 1, boot = false }: FootBuild = {}) {
  const [rx, ry] = boot ? BOOT_REAR : SHOE_REAR
  if (leg.rear) traceRound(path, add(leg.end, [0, growFromSole(1, footHeight)]), rx * leg.rear * footScale, ry * footHeight)
  if ((leg.rear ?? 0) < 1) traceFoot(path, leg.end, leg.footAngle, leg.footFacing, leg.toeAngle, 1 - (leg.rear ?? 0), footScale, footHeight, boot ? bootContours : footContours)
}
function drawArm(ctx: CanvasRenderingContext2D, limb: Limb, color: string, materials: AndroidMaterials, pose: AndroidBuild, rear = false) {
  const hand = new ArtPath(), path = new ArtPath()
  traceAndroidHand(hand, limb, pose.handScale); traceArmFrame(path, limb, pose.boneWidth); path.addPath(hand)
  fillShape(ctx, path, materials.joint)
  const shell = rear ? androidRearArmColor(materials) : color
  drawAndroidArm(ctx, limb, shell, pose)
  // One flat fill in the arm's shell: a dark pad merges with the wrist frame and shrinks the hand.
  fillShape(ctx, hand, shell)
}
function drawTorso(ctx: CanvasRenderingContext2D, pose: AthletePose & AndroidBuild, color: string) {
  ctx.beginPath(); traceTorso(ctx, pose.hip, pose.waist, pose.shoulder, pose.boneWidth, pose.waistInset); ctx.fillStyle = color; ctx.fill()
}
export function traceTorso(ctx: AthleteOutline, hip: Point, waist: Point, shoulder: Point, bone = 1, inset = 0) {
  // The flexible frame tucks behind the plates. Contact traces keep their original contour.
  const at = (p: Point, x: number, y = 0): Point => {
    const a = p === hip ? waist : shoulder, b = p === shoulder ? waist : hip
    const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy) || 1
    x *= bone
    return [p[0] + (dy * x + dx * y) / length, p[1] + (dy * y - dx * x) / length]
  }
  ctx.moveTo(...at(shoulder, -1.2, -.7))
  ctx.bezierCurveTo(...at(shoulder, -2.2, 2), ...at(waist, -2.3, -3), ...at(waist, -2.6))
  ctx.bezierCurveTo(...at(hip, -3.3, -3), ...at(hip, -3.6, -1), ...at(hip, -3, 1.5))
  ctx.quadraticCurveTo(...at(hip, -.5, 4), ...at(hip, 2.4, 1.8))
  ctx.bezierCurveTo(...at(hip, 4.8 - inset, -1.5), ...at(waist, 4.6 - inset, 2), ...at(waist, 3.2 - .3 * inset, -1))
  ctx.quadraticCurveTo(...at(shoulder, 2.5, 4), ...at(shoulder, 1.4, -.7))
  ctx.closePath()
}
function neckPoints(shoulder: Point, head: Point, tilt = 0): [Point, Point] {
  const sin = Math.sin(tilt), cos = Math.cos(tilt)
  return [[shoulder[0] + sin, shoulder[1] - cos], [head[0] - sin * 4, head[1] + cos * 4]]
}
/** Keep the neck shaft fixed, then ease its base into the shoulder line. */
function traceNeckArtwork(path: AthleteOutline, pose: AthletePose) {
  const { shoulder, waist, head } = pose, [base, top] = neckPoints(shoulder, head, pose.headTilt)
  const length = Math.hypot(top[0] - base[0], top[1] - base[1]) || 1
  const axis: Point = [(top[0] - base[0]) / length, (top[1] - base[1]) / length], side: Point = [-axis[1], axis[0]]
  const chest = Math.hypot(waist[0] - shoulder[0], waist[1] - shoulder[1]) || 1
  const down: Point = [(waist[0] - shoulder[0]) / chest, (waist[1] - shoulder[1]) / chest]
  const across: Point = [down[1], -down[0]]
  if (across[0] * side[0] + across[1] * side[1] < 0) { across[0] *= -1; across[1] *= -1 }
  const seat = add(shoulder, down), at = (point: Point, normal: Point, radius: number) => add(point, [normal[0] * radius, normal[1] * radius])
  const bone = pose.boneWidth ?? 1, radius = NECK_ART_RADIUS * bone
  const right = at(base, side, radius), left = at(base, side, -radius)
  const seatRight = at(seat, across, 2.2 * bone), seatLeft = at(seat, across, -2.2 * bone)
  // Separate the shaft from its flared seat. Their union keeps the neckline
  // intact when a folded chest rotates past it, without a crossing contour.
  traceSegment(path, base, top, radius, radius, radius)
  const collar = [seatRight, right, left, seatLeft]
  const center: Point = [collar.reduce((n, point) => n + point[0], 0) / 4, collar.reduce((n, point) => n + point[1], 0) / 4]
  collar.sort((a, b) => Math.atan2(b[1] - center[1], b[0] - center[0]) - Math.atan2(a[1] - center[1], a[0] - center[0]))
  path.moveTo(...collar[0]); for (const point of collar.slice(1)) path.lineTo(...point); path.closePath()
}
function drawBack(ctx: CanvasRenderingContext2D, hip: Point, waist: Point, shoulder: Point, color: string, turn: number, facing = 1, bone = 1) {
  ctx.beginPath(); traceBack(ctx, hip, waist, shoulder, turn, facing, bone); ctx.fillStyle = color; ctx.fill()
}
export function traceBack(ctx: AthleteOutline, hip: Point, waist: Point, shoulder: Point, turn: number, facing = 1, bone = 1) {
  const width = lerp(1.6, 4.5, turn) * bone, hips = lerp(3.2, 4.9, turn) * bone, waistWidth = lerp(3.2, 5, turn) * bone
  // Width follows the spine's normal. Screen-horizontal offsets collapse a bent torso into a strip.
  const at = (p: Point, x: number, y = 0): Point => {
    const a = p === hip ? waist : shoulder, b = p === shoulder ? waist : hip
    const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy) || 1
    return [p[0] + (dy * x + dx * y) / length, p[1] + (dy * y - dx * x) / length]
  }
  // Keep the same rounded lower abdomen as the standing figure as the body turns into profile.
  // The back joins the outer thighs in one continuous contour, without separate hip bumps.
  const belly = 1.8 * (1 - turn), left = facing < 0 ? belly : 0, right = facing > 0 ? belly : 0
  ctx.moveTo(...at(shoulder, -width))
  ctx.quadraticCurveTo(...at(shoulder, -waistWidth, 6), ...at(waist, -waistWidth - left * .35))
  ctx.bezierCurveTo(...at(waist, -waistWidth - left, 2), ...at(hip, -hips - left, -1), ...at(hip, -hips, 1))
  ctx.quadraticCurveTo(...at(hip, 0, 4), ...at(hip, hips, 1))
  ctx.bezierCurveTo(...at(hip, hips + right, -1), ...at(waist, waistWidth + right, 2), ...at(waist, waistWidth + right * .35))
  ctx.quadraticCurveTo(...at(shoulder, waistWidth, 6), ...at(shoulder, width))
  ctx.quadraticCurveTo(...at(shoulder, 0, -2), ...at(shoulder, -width)); ctx.closePath()
}

/** Trace the original contact skin independently of the cosmetic shell. */
function traceAthleteSkin(path: AthleteOutline, p: Player, pose: AthletePose, includeHead: boolean, artwork = false) {
  const { hip, waist, shoulder, head, backView = 0 } = pose
  const round = (center: Point, rx: number, ry = rx, angle = 0) => {
    path.ellipse(...center, rx, ry, angle, 0, TAU, true); path.closePath()
  }
  // A build (its frame, foot and hand sizes) is artwork only: contacts keep the original rig's skin.
  const bone = artwork ? pose.boneWidth ?? 1 : 1
  for (const leg of [pose.backLeg, pose.frontLeg]) {
    traceLegFrame(path, leg, bone)
    if (artwork) traceLegFoot(path, leg, pose)
    else traceLegFoot(path, leg)
  }
  for (const arm of [pose.backArm, pose.frontArm]) {
    if (artwork) {
      // The slimmer visible socket must share its silhouette with shadows.
      traceArmFrame(path, arm, bone); traceAndroidHand(path, arm, pose.handScale)
    } else {
      // Physical clearance retains the existing shoulder and upper-arm skin.
      round(arm.root, 1.65); traceSegment(path, arm.root, arm.joint, 1.6, 1.35, 1.6); round(arm.joint, 1.4)
      traceSegment(path, arm.joint, arm.end, 1.4, 1.05, 1.45)
      const points = handOutline(arm)
      path.moveTo(...points[0]); for (const point of points.slice(1)) path.lineTo(...point); path.closePath()
    }
  }
  if (p.climbing || backView > 0) traceBack(path, hip, waist, shoulder, backView, Math.sign(p.climbing?.lean ?? 0) * p.facing || 1, bone)
  else traceTorso(path, hip, waist, shoulder, bone, artwork ? pose.waistInset : 0)
  if (artwork) traceNeckArtwork(path, pose)
  else {
    const [neck, nape] = neckPoints(shoulder, head, pose.headTilt)
    traceSegment(path, neck, nape, 1.15, 1.15, 1.15)
  }
  if (includeHead) round(head, HEAD_RADIUS)
}

export function traceAthlete(path: AthleteOutline, p: Player, pose = athletePose(p)) {
  traceAthleteSkin(path, p, pose, true)
}

/** The shell casts light shadows without becoming part of the contact rig. */
export function traceAthleteArtwork(path: AthleteOutline, p: Player, solved = presentedAthletePose(p)) {
  const pose = withAndroidBuild(solved)
  traceAthleteSkin(path, p, pose, false, true)
  traceAndroidShell(path, pose, !!p.climbing || (pose.backView ?? 0) > 0)
}

export const NIGHT_PLAYER_COLOR = '#e5e7e6'
/** What of a body one call draws. Two bodies with their hands on each other are drawn a layer at a time, so each has
 * an arm in front of the other and one behind it (clinch.ts `heldRobot`): the far arm, the body, the near arm. */
export type AthleteLayers = 'all' | 'far-arm' | 'body' | 'near-arm' | 'without-near-arm'
/** Shift the whole solved figure once, including separate arm, eye and visor passes.
 * Leave the joints and the actor used by the simulation at full precision. */
export function placeAthlete(ctx: CanvasRenderingContext2D, p: Player) {
  const origin = drawOrigin(p)
  ctx.translate(origin.x, origin.y)
  const m = ctx.getTransform()
  if (m && !m.b && !m.c && m.a && m.d) {
    // A relative correction can leave a fractional remainder that differs
    // between the full canvas and a cropped daylight mask.
    const x = pushingSlidingCrate(p) ? m.e : Math.round(m.e + PIXEL_TOLERANCE)
    ctx.setTransform(m.a, 0, 0, m.d, x, Math.round(m.f + PIXEL_TOLERANCE))
  }
  const size = bodySize(p)
  if (p.wall) ctx.rotate(wallFrameAngle(p.wall))
  ctx.scale(p.facing * size, (p.inverted ? -1 : 1) * size)
}

/** The android shell follows the original solved joints and contact rig. */
export function drawAthlete(ctx: CanvasRenderingContext2D, p: Player, body: AndroidAppearance = '#686b6e', solved = presentedAthletePose(p), layers: AthleteLayers = 'all') {
  const far = layers === 'all' || layers === 'far-arm' || layers === 'without-near-arm', near = layers === 'all' || layers === 'near-arm'
  const trunk = layers === 'all' || layers === 'body' || layers === 'without-near-arm'
  const pose = withAndroidBuild(solved)
  const { hip, waist, shoulder, head, frontArm, backArm, frontLeg, backLeg, backView = 0, headTilt } = pose
  ctx.save(); placeAthlete(ctx, p)
  const materials = androidMaterials(body), shell = materials.shell
  const sleeve = (arm: Limb) => {
    const tool = p.heldTool
    if (!tool) return
    ctx.save(); ctx.translate((arm.joint[0] + arm.end[0]) / 2, (arm.joint[1] + arm.end[1]) / 2)
    ctx.rotate(Math.atan2(arm.end[1] - arm.joint[1], arm.end[0] - arm.joint[0]))
    // The arm folds through depth during grips and swings. Its cuff shares
    // that foreshortening rather than keeping a full side-on gun silhouette.
    ctx.scale(Math.min(1, Math.hypot(arm.end[0] - arm.joint[0], arm.end[1] - arm.joint[1]) / FOREARM), 1)
    // This local arm frame inherits the body's horizontal reflection. Turning
    // keeps the top panel on top, instead of rolling the sleeve upside down.
    drawSleeve(ctx, tool.kind, tool.size, tool.blocked); ctx.restore()
  }
  const backPose = !!p.climbing || backView > 0
  // Seen side-on on a rope, the near arm reaches up past the face, in front of the head; only with the back
  // turned to the camera do both arms reach away behind the body. Between the two it comes round in front
  // gradually (nearArmFront): drawn behind, and again over the head and chest past a line that sweeps across them.
  const front = nearArmFront(p, pose), armsBehind = front < 1
  if (trunk) drawLeg(ctx, backLeg, materials.rear, materials, pose)
  if (far) {
    drawArm(ctx, backArm, materials.rear, materials, pose, true)
    if (p.facing < 0) sleeve(backArm)
  }
  if (armsBehind && near) {
    drawArm(ctx, frontArm, shell, materials, pose)
    if (p.facing >= 0) sleeve(frontArm)
  }
  if (trunk) {
    if (backPose) drawBack(ctx, hip, waist, shoulder, materials.joint, backView, Math.sign(p.climbing?.lean ?? 0) * p.facing || 1, pose.boneWidth)
    else drawTorso(ctx, pose, materials.joint)
    const neck = new ArtPath(); traceNeckArtwork(neck, pose); fillShape(ctx, neck, materials.joint)
    drawAndroidTorso(ctx, pose, backPose, materials)
    drawLeg(ctx, frontLeg, shell, materials, pose)
    reportHead(ctx.canvas, () => ctx.getTransform(), head, ctx.globalAlpha, materials.face, p)
    drawAndroidHead(ctx, head, headTilt ?? 0, materials, pose.headWidth, pose.headScale, backView, pose.faceView)
  }
  if (front > 0 && near) {
    const sweeping = front < 1
    if (sweeping) {
      const ahead = new ArtPath(); ahead.rect(nearArmLine(pose, front), -1000, 2000, 2000)
      ctx.save(); ctx.clip(ahead)
    }
    drawArm(ctx, frontArm, shell, materials, pose)
    if (p.facing >= 0) sleeve(frontArm)
    if (sweeping) ctx.restore()
  }
  ctx.restore()
}
/** How far the near arm has come round in front of the head and chest, from 0 (behind them, back to the camera)
 * to 1 (in front, side-on). Hanging from a rope the body turns from one to the other as it leans into a swing; a
 * switch at half turned made the arm jump across the face. */
export function nearArmFront(p: Player, pose: AthletePose) {
  const backView = pose.backView ?? 0
  if (!p.climbing && backView <= 0) return 1
  if (p.climbing?.kind !== 'rope') return 0
  return smooth((.7 - backView) / .4)
}
/** The line, in the body's own frame, past which the near arm `front` of the way round is drawn over the head
 * and chest: it sweeps from their leading edge (the face's side, where the reaching arm crosses) to the back. */
function nearArmLine(pose: AthletePose & AndroidBuild, front: number) {
  const head = 6 * pose.headScale * pose.headWidth, chest = 6 * pose.chestScale
  const lead = Math.max(pose.head[0] + head, pose.shoulder[0] + chest), trail = Math.min(pose.head[0] - head, pose.shoulder[0] - chest)
  return lerp(lead, trail, front)
}

function segmentDistance(point: Point, a: Point, b: Point) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(point[0] - a[0] - dx * t, point[1] - a[1] - dy * t)
}
/** World bounds that hold a body's lights in either gravity frame, for the paint that draws them. */
export function athleteLightBounds(p: Player): PaintBounds {
  const size = bodySize(p)
  return { x: p.x - 30 * size, y: p.y - 80 * size, w: 60 * size, h: 160 * size }
}
/** The body's own lights, drawn over it again where light and shadow do not reach (worldPaint exposure 1), so
 * its eyes glow in the dark. Nothing is drawn where the near arm, which the body draws over its head, crosses an eye. */
export function drawAthleteLights(ctx: CanvasRenderingContext2D, p: Player, body: AndroidAppearance = '#686b6e', solved = presentedAthletePose(p)) {
  const materials = androidMaterials(body), backView = solved.backView ?? 0
  if (!materials.eye || backView >= 1) return
  const pose = withAndroidBuild(solved)
  const tilt = pose.headTilt ?? 0, scale = pose.headScale, width = pose.headWidth
  const cos = Math.cos(tilt), sin = Math.sin(tilt)
  // An eye the near arm is drawn over (see drawAthlete) stays covered.
  const front = nearArmFront(p, pose)
  if (front > 0) {
    const arm = pose.frontArm, reach = p.heldTool ? 7 : 4, hand = arm.hand ?? arm.end, line = front < 1 ? nearArmLine(pose, front) : -Infinity
    for (const eye of androidEyes(pose.faceView)) {
      const x = eye.x * width * scale, y = eye.y * scale, centre: Point = [pose.head[0] + x * cos - y * sin, pose.head[1] + x * sin + y * cos]
      if (centre[0] >= line && Math.min(segmentDistance(centre, arm.root, arm.joint), segmentDistance(centre, arm.joint, arm.end), segmentDistance(centre, arm.end, hand)) < eye.ry * scale + reach) return
    }
  }
  ctx.save(); placeAthlete(ctx, p)
  drawAndroidEyes(ctx, pose.head, tilt, materials, width, scale, backView, pose.faceView)
  ctx.restore()
}
