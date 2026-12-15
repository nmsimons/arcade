import type { Player } from './model.ts'
import { drawLandscape } from './environment.ts'
import type { JumpLevel } from './level.ts'
import type { Goal } from './goal.ts'
import { boardingDoor, busEndingCamera, busEndingFrame, BUS_REAR_PIVOT_Y, BUS_REAR_WHEEL_BOTTOM_Y } from './busEnding.ts'
import type { BusEnding, EndingCamera, busCabin } from './busEnding.ts'
import { drawAthlete } from './athleteDraw.ts'
import { presentedAthletePose } from './athletePose.ts'
import { busPassengerPose } from './poses/passengerPose.ts'
import { MESSAGE_SCREEN_FONT } from './wallText.ts'

const path = (ctx: CanvasRenderingContext2D, points: number[][]) => {
  ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill()
}
type Cabin = NonNullable<ReturnType<typeof busCabin>>
/** The passenger in the game's own rig and proportions, standing on the cabin floor at its depth's scale. */
function drawPassenger(ctx: CanvasRenderingContext2D, passenger: Player, cabin: Cabin) {
  ctx.save(); ctx.translate(cabin.x, cabin.floor); ctx.scale(cabin.scale, cabin.scale)
  ctx.translate(-passenger.x, -passenger.y)
  const walking = cabin.turn < 1 ? presentedAthletePose(passenger) : undefined
  drawAthlete(ctx, passenger, '#303c36', walking && !cabin.turn && !cabin.sit ? walking
    : busPassengerPose(walking ?? presentedAthletePose(passenger), cabin.turn, cabin.sit, cabin.settle, cabin.lag))
  ctx.restore()
}

/**
 * The bus stood on its wheels for the 3D renderer, in the rear view's own units: the ground is at STAND_GROUND, and
 * everything below the rear window is closed up to fit between it and the window, so the roof stays where the solid
 * body (goal.ts busBody) has it. The side view's layout hangs the wheels below the ground line instead.
 */
const STAND_GROUND = -24
/** The standing bus's solid, in units up from the ground: half its width, its roof, its shoulders' radius, the
 * clearance under its body and the top of its green skirt. (A rear-view `y` is `STAND_GROUND - y` up: the clearance
 * and skirt were once taken the other way, so the solid's flanks ran 13 below the ground and its wheels were built
 * upside down.) */
export const BUS_STANDING = { half: 72, roof: 166 + STAND_GROUND, corner: 13, clearance: 37 + STAND_GROUND, skirt: 69 + STAND_GROUND } as const
/** How far the robot steps up onto the door's step as it boards (the step stands at the body's foot). */
export const BUS_STEP_UP = 8, BUS_STEP_SECONDS = .05
/**
 * The bus's running gear and what shows under it, in the rear view's units, for the solid in the room (bus3d.ts) and the
 * bus painted up the road (drawBusFar) alike, so nothing changes as it hands over. `gap` is the height from the road
 * to the body's underside: its clearance and the road's drop.
 *
 * Its tyres are seen from behind: dual at the back, each pair a quarter of the body's width with a narrow gap, single
 * at the front. Each is the back of a cylinder, built in bands from the road up to the body: near black all the way
 * down, so it stays apart from the lighter shadow it stands in, with one faint sheen where it crosses the daylight
 * seen under the bus, about the axle's height. Thinner tyres read as stilts. `along` is how far along the
 * body each pair's back stands, `x` each tyre's sides.
 */
export const BUS_WHEELS = [
  { along: .06, x: [[-70, -56.5], [-54.5, -41], [41, 54.5], [56.5, 70]] },
  { along: .78, x: [[-68, -54], [54, 68]] },
] as const
/**
 * The tread's bands, from the road up: their edges by the angle from straight down, finer where the tread rounds into
 * the road, and each band's colour.
 */
const TREAD = [[8, '#121614'], [25, '#141816'], [50, '#171b19'], [65, '#1a1f1c'], [80, '#1e2320'], [95, '#2b322e'],
  [110, '#1e2320'], [125, '#191d1b'], [180, '#161a18']] as const
const SHOULDER = 4
export const TYRE_SIDE = '#161a18'
/** A tyre's radius for the gap under the body: the axle about two thirds of the way up it, under the body. */
export const tyreRadius = (gap: number) => gap * .68
/**
 * One band of a tyre's tread: from `up0` to `up1` above the road, `d0` to `d1` behind the tyre's backmost point, and
 * drawn `inset` in from each side, where the tread's shoulders round down into the road.
 */
export interface TreadBand { up0: number; up1: number; d0: number; d1: number; inset: number; color: string }
export function treadBands(gap: number): TreadBand[] {
  const r = tyreRadius(gap), top = gap >= 2 * r ? Math.PI : Math.acos((r - gap) / r), bands: TreadBand[] = []
  const at = (a: number) => ({ up: r - r * Math.cos(a), d: r - r * Math.sin(a) })
  let from = 0
  for (const [end, color] of TREAD) {
    const to = Math.min(top, end * Math.PI / 180)
    if (to <= from) break
    const a = at(from), b = at(to), low = Math.max(0, SHOULDER - (a.up + b.up) / 2)
    bands.push({ up0: a.up, up1: b.up, d0: a.d, d1: b.d, inset: SHOULDER - Math.sqrt(SHOULDER * SHOULDER - low * low), color })
    from = to
  }
  return bands
}
/**
 * What shows under the body, painted on a screen standing across its width just behind its back tyres, at their axle
 * (`busUnderDepth` behind its back), from the road to the body, as under a coach seen from behind: the road in its
 * shadow, dark, which the tyres' feet sink into (the road in front of the screen carries the same shadow, bus3d.ts
 * busShade); a half-shaded step; daylight seen straight through under the body, the road past it, against which the
 * near-black tyres stand out; and the dark of the body's underside along the top. It also hides the hill behind and
 * the robot's legs as it boards. Its bands run across the body's width, `up` in fractions of the gap.
 */
/** The darker core of the shadow under each pair of back tyres, as wide as the pair and 3 more each side. */
export const BUS_CONTACT = [[-73, -38], [38, 73]] as const, BUS_CONTACT_CORE = '#1c211e'
export const busUnderDepth = (gap: number, length: number) => length * BUS_WHEELS[0].along + tyreRadius(gap) + 1
export const BUS_UNDER: readonly { up0: number; up1: number; color: string }[] = [
  { up0: 0, up1: .26, color: '#3a403c' },
  { up0: .26, up1: .34, color: '#4b504b' },
  { up0: .34, up1: .74, color: '#767a73' },
  { up0: .74, up1: 1, color: '#1f2421' },
]
/** `standing` lays it out on its wheels, without the wheels themselves, which the 3D renderer builds as solids. */
function drawBusRear(ctx: CanvasRenderingContext2D, door: number, passenger?: { actor: Player; cabin: Cabin }, standing = false, scale = 1) {
  // Where the body ends, its skirt begins, and its lamps, plate, vents and bumper sit, in each layout.
  const bottom = standing ? -37 : -15, skirt = standing ? -69 : -65, lamp = standing ? -57 : -50, lampHeight = standing ? 11 : 17
  const plate = standing ? -55 : -40, vents = standing ? -79 : -71, bumper = standing ? -43 : -21
  // A narrow side doorway lets the robot step around the bus's left side.
  ctx.fillStyle = '#303b35'
  if (!standing) { ctx.fillRect(-65, -22, 15, BUS_REAR_WHEEL_BOTTOM_Y + 22); ctx.fillRect(50, -22, 15, BUS_REAR_WHEEL_BOTTOM_Y + 22) }
  if (door > 0) {
    // The leaf and the step fold out from the flank, and close back into it.
    ctx.fillStyle = '#31463e'; ctx.fillRect(-72 - 7 * door, -109, 7 * door, bottom + 109)
    ctx.fillStyle = '#b1b39d'; ctx.fillRect(-72 - 15 * door, bottom - 1, 15 * door, 5)
  }
  ctx.fillStyle = '#d3cfb8'; ctx.beginPath(); ctx.roundRect(-72, -166, 144, bottom + 166, [13, 13, 4, 4]); ctx.fill()
  ctx.fillStyle = '#748878'; ctx.fillRect(-72, skirt, 144, bottom - 5 - skirt)
  ctx.fillStyle = '#9caa98'; ctx.fillRect(-72, skirt, 144, 4)
  ctx.fillStyle = '#334b4a'; ctx.beginPath(); ctx.roundRect(-59, -142, 118, 60, 4); ctx.fill()
  ctx.save(); ctx.beginPath(); ctx.roundRect(-57, -140, 114, 56, 3); ctx.clip()
  // The row ahead, then the robot in the aisle beyond the back seat, which hides it below the waist.
  ctx.fillStyle = '#3d544c'; ctx.fillRect(-45, -104, 26, 14); ctx.fillRect(19, -104, 26, 14)
  if (passenger) drawPassenger(ctx, passenger.actor, passenger.cabin)
  ctx.fillStyle = '#50655a'; ctx.fillRect(-49, -111, 34, 34); ctx.fillRect(15, -111, 34, 34)
  ctx.fillStyle = '#5a6f63'; ctx.fillRect(-49, -111, 34, 2); ctx.fillRect(15, -111, 34, 2)
  ctx.fillStyle = '#465d52'; ctx.fillRect(-52, -92, 104, 12)
  // Tinted glass sets the cabin, and whoever is in it, back behind the window.
  ctx.fillStyle = '#29403e'; ctx.globalAlpha *= .22; ctx.fillRect(-57, -140, 114, 56)
  ctx.restore()
  ctx.fillStyle = '#80918a'; ctx.fillRect(-1, -141, 2, 58)
  ctx.fillStyle = '#b3c6bf55'; path(ctx, [[-56, -139], [-22, -139], [-56, -119]])
  ctx.fillStyle = '#405448'; ctx.fillRect(-34, -158, 68, 9)
  // Its fine detail goes as it gets small, before it can shimmer: the destination's lettering and the vents' lines,
  // which fade, as it sets off, into flat bands of their tones over the body's.
  const fine = Math.max(0, Math.min(1, (scale - .9) / .1)), alpha = ctx.globalAlpha
  if (fine < 1) { ctx.fillStyle = '#818c7a'; ctx.globalAlpha = alpha * (1 - fine); ctx.fillRect(-13, -155, 26, 4); ctx.globalAlpha = alpha }
  if (fine > 0) { ctx.fillStyle = '#e2e0c4'; ctx.globalAlpha = alpha * fine; ctx.font = `6px ${MESSAGE_SCREEN_FONT}`; ctx.textAlign = 'center'; ctx.fillText('OUTBOUND', 0, -151); ctx.globalAlpha = alpha }
  ctx.fillStyle = '#9b6557'; ctx.fillRect(-64, lamp, 11, lampHeight); ctx.fillRect(53, lamp, 11, lampHeight)
  ctx.fillStyle = '#bd9a68'; ctx.fillRect(-64, lamp - 6, 11, 5); ctx.fillRect(53, lamp - 6, 11, 5)
  ctx.fillStyle = '#aab0a0'; ctx.fillRect(-17, plate, 34, 10)
  ctx.fillStyle = '#647366'; ctx.fillRect(-10, plate + 3, 20, 3)
  if (fine < 1) { ctx.fillStyle = '#9ca290'; ctx.globalAlpha = alpha * (1 - fine); ctx.fillRect(-26, vents, 52, 7); ctx.globalAlpha = alpha }
  if (fine > 0) { ctx.fillStyle = '#53665b'; ctx.globalAlpha = alpha * fine; for (let i = 0; i < 3; i++) ctx.fillRect(-26, vents + i * 3, 52, 1); ctx.globalAlpha = alpha }
  ctx.fillStyle = '#596a5d'; ctx.fillRect(-76, bumper, 152, 7)
}

/** The bus's back for the 3D renderer: standing on `ground` at `x`, `scale` about the middle of its wheels' footing. */
export function drawBusStanding(ctx: CanvasRenderingContext2D, x: number, ground: number, scale: number, door: number, passenger?: { actor: Player; cabin: Cabin }) {
  ctx.save(); ctx.translate(x, ground); ctx.scale(scale, scale); ctx.translate(0, -STAND_GROUND)
  drawBusRear(ctx, door, passenger, true, scale); ctx.restore()
}
/**
 * The bus far up the road (busRoad.ts), painted on the sky's plane at `scale`, its wheels' middle at (x, road): its
 * back as drawBusStanding draws it, raised `lift` on its wheels as it stands in the road, and its body behind, a
 * solid's projection toward the vanishing point `vp` (space.ts) for a body `length` long at that size, so it looks as
 * the solid in the room did where it hands over (bus3d.ts). `sink` (0 to 1) is how far it has gone over the crest:
 * `skyline` gives the hill's top, and nothing of the bus below it shows.
 */
export function drawBusFar(ctx: CanvasRenderingContext2D, x: number, road: number, scale: number, lift: number,
  view: { vp: { x: number; y: number }; depthAt: (along: number) => number; length: number; heading?: { path: (along: number) => readonly [number, number]; follow: number } },
  door: number, colors: { roof: string; flank: string; skirt: string },
  sink: number, skyline: (x: number) => number, haze: { amount: number; sky: string }, passenger?: { actor: Player; cabin: Cabin }) {
  const s = scale, { half, roof, corner, clearance, skirt } = BUS_STANDING, height = roof + lift
  // Past the crest it drops behind the hill: its wheels go below the skyline, then all of it.
  const drop = sink * (height + 6) * s, ground = road + drop, body = ground - lift * s
  ctx.save()
  if (sink > 0) {
    const x0 = x - (half + 8) * s, x1 = x + (half + 8) * s
    ctx.beginPath(); ctx.moveTo(x0, road - height * s * 3)
    for (let i = 0; i <= 8; i++) { const px = x0 + (x1 - x0) * i / 8; ctx.lineTo(px, skyline(px)) }
    ctx.lineTo(x1, road - height * s * 3); ctx.closePath(); ctx.clip()
  }
  // A point `along` its body from one on its back: toward the vanishing point as its solid has it, turned toward its
  // heading up the painted road (busRoad.ts busHeading), so it follows the road as the road bends and narrows.
  const toward = (along: number) => {
    const k = view.depthAt(along), h = view.heading
    let cx = view.vp.x + (x - view.vp.x) * k, cy = view.vp.y + (ground - view.vp.y) * k
    if (h) {
      const [px, py] = h.path(along), [bx, by] = h.path(0)
      cx += h.follow * ((x + px - bx) - cx); cy += h.follow * ((ground + py - by) - cy)
    }
    return (px: number, py: number) => [cx + (px - x) * k, cy + (py - ground) * k] as const
  }
  const quad = (points: (readonly [number, number])[]) => { ctx.beginPath(); ctx.moveTo(...points[0]); for (const q of points.slice(1)) ctx.lineTo(...q); ctx.closePath(); ctx.fill() }
  // What shows under it, on its screen behind the back tyres, then the back tyres in their bands, as the solid's
  // (bus3d.ts busSolid). The front tyres stand behind the screen.
  const gap = clearance + lift, under = toward(busUnderDepth(gap, view.length) / view.length)
  // Its shadow on the road, as the solid's (bus3d.ts busShade): under its back up to the screen, which stands back from
  // the back, as dark as the screen's foot, with a darker core under each pair of back tyres.
  const wide = (half + 3) * s, tyres = toward(BUS_WHEELS[0].along - 1.5 / view.length)
  ctx.fillStyle = BUS_UNDER[0].color
  quad([[x - wide, ground], [x + wide, ground], under(x + wide, ground), under(x - wide, ground)])
  ctx.fillStyle = BUS_CONTACT_CORE
  for (const [a, b] of BUS_CONTACT) quad([tyres(x + a * s, ground), tyres(x + b * s, ground), under(x + b * s, ground), under(x + a * s, ground)])
  for (const band of BUS_UNDER) {
    ctx.fillStyle = band.color
    const x0 = x - half * s, x1 = x + half * s, y0 = ground - band.up0 * gap * s, y1 = ground - band.up1 * gap * s
    quad([under(x0, y1), under(x1, y1), under(x1, y0), under(x0, y0)])
  }
  const { along } = BUS_WHEELS[0]
  for (const band of treadBands(gap)) {
    ctx.fillStyle = band.color
    const near = toward(along + band.d0 / view.length), far = toward(along + band.d1 / view.length)
    const y0 = ground - band.up0 * s, y1 = ground - band.up1 * s
    for (const [a, b] of BUS_WHEELS[0].x) {
      const l = x + (a + band.inset) * s, r = x + (b - band.inset) * s
      quad([far(l, y1), far(r, y1), near(r, y0), near(l, y0)])
    }
  }
  // The body behind its back: each edge of its outline swept toward the vanishing point by the body's length.
  const far = toward(1)
  const outline: { x: number; up: number; color: string }[] = [{ x: -half, up: clearance, color: colors.skirt }, { x: -half, up: skirt, color: colors.flank }]
  for (const [cx, from, to] of [[-half + corner, Math.PI, Math.PI / 2], [half - corner, Math.PI / 2, 0]] as const)
    for (let i = 0; i <= 4; i++) {
      const a = from + (to - from) * i / 4
      outline.push({ x: cx + Math.cos(a) * corner, up: roof - corner + Math.sin(a) * corner, color: i < 2 === (cx < 0) ? colors.flank : colors.roof })
    }
  outline.push({ x: half, up: skirt, color: colors.skirt }, { x: half, up: clearance, color: colors.skirt })
  // Only the faces turned toward us: as it turns with the road, those turned away would show over the others.
  for (let i = 0; i + 1 < outline.length; i++) {
    const a = outline[i], b = outline[i + 1]
    const ax = x + a.x * s, ay = body - a.up * s, bx = x + b.x * s, by = body - b.up * s
    const face = [[ax, ay], [bx, by], far(bx, by), far(ax, ay)] as const
    if (facesUs(face)) { ctx.fillStyle = a.color; quad([...face]) }
  }
  drawBusStanding(ctx, x, body, s, door, passenger)
  // Distance thins it toward the sky's colour, as it does the road: the sky's colour over its silhouette, which is the
  // hull of its back and its front.
  if (haze.amount > 0) {
    const corners = [[x - half * s, body - roof * s], [x + half * s, body - roof * s], [x + half * s, ground], [x - half * s, ground]] as const
    const hull = convexHull([...corners, ...corners.map(([px, py]) => far(px, py))])
    ctx.save(); ctx.beginPath(); ctx.moveTo(...hull[0]); for (const q of hull.slice(1)) ctx.lineTo(...q); ctx.closePath(); ctx.clip()
    ctx.globalAlpha *= haze.amount; ctx.fillStyle = haze.sky
    ctx.fillRect(x - (half + 4) * s - Math.abs(far(x, 0)[0] - x) - 4, body - (roof + 4) * s - 40, (half * 2 + 8) * s + Math.abs(far(x, 0)[0] - x) * 2 + 8, (roof + clearance + 8) * s + 80)
    ctx.restore()
  }
  ctx.restore()
}
/**
 * Whether a face swept back from an edge of the bus's back outline faces us: the outline runs clockwise on screen (up its
 * left side, over the roof, down its right), so a face we see winds the other way.
 */
export function facesUs(face: readonly (readonly [number, number])[]) {
  let area = 0
  for (let i = 0; i < face.length; i++) { const [ax, ay] = face[i], [bx, by] = face[(i + 1) % face.length]; area += ax * by - bx * ay }
  return area < 0
}
function convexHull(points: (readonly [number, number])[]) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: readonly number[], a: readonly number[], b: readonly number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: (readonly [number, number])[]) => {
    const out: (readonly [number, number])[] = []
    for (const p of list) { while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop(); out.push(p) }
    return out.slice(0, -1)
  }
  return [...half(sorted), ...half([...sorted].reverse())]
}
/** The stop's sign alone, for the 3D renderer. */
export function drawBusStopSign(ctx: CanvasRenderingContext2D, goal: Goal) {
  ctx.save(); drawBusStop(ctx, goal.x, goal.y, false); ctx.restore()
}

function drawBusStop(ctx: CanvasRenderingContext2D, busX: number, ground: number, bench = true) {
  const stop = busX - 164
  ctx.fillStyle = '#697a6d'; ctx.fillRect(stop - 2, ground - 128, 4, 128)
  ctx.save(); ctx.translate(stop, ground - 143)
  // A dark plate with the light face set in it: flat fills, no outline.
  ctx.fillStyle = '#456359'; ctx.beginPath(); ctx.roundRect(-20.5, -1.5, 41, 43, 4); ctx.fill()
  ctx.fillStyle = '#e7e5d8'; ctx.beginPath(); ctx.roundRect(-19, 0, 38, 40, 3); ctx.fill()
  // A front-facing bus pictogram carries the meaning without a label:
  // windshield, headlights, and two distinct wheels.
  ctx.fillStyle = '#456359'; ctx.beginPath(); ctx.roundRect(-11, 6, 22, 25, 4); ctx.fill()
  ctx.fillRect(-8, 29, 4, 5); ctx.fillRect(4, 29, 4, 5)
  ctx.fillStyle = '#e7e5d8'; ctx.fillRect(-8, 10, 16, 10)
  ctx.fillStyle = '#456359'; ctx.fillRect(-.7, 10, 1.4, 10)
  ctx.fillStyle = '#e7e5d8'
  for (const x of [-7, 7]) { ctx.beginPath(); ctx.arc(x, 26, 1.5, 0, Math.PI * 2); ctx.fill() }
  ctx.restore()
  if (bench) {
    ctx.fillStyle = '#798174'; ctx.fillRect(stop - 110, ground - 23, 67, 6)
    ctx.fillRect(stop - 104, ground - 17, 4, 17); ctx.fillRect(stop - 53, ground - 17, 4, 17)
  }
}

/** The actual level goal: ordinary gameplay, followed by the shared departure. */
export function drawBusGoal(ctx: CanvasRenderingContext2D, goal: Goal, ending?: BusEnding, boarding = 0) {
  const frame = ending ? busEndingFrame(ending) : undefined
  ctx.save(); drawBusStop(ctx, goal.x, goal.y, false)
  if (!frame || frame.busVisible) {
    ctx.save()
    if (frame?.beyondHorizon) {
      ctx.beginPath(); ctx.rect(goal.x - 1000, goal.y - 1200, 2000, 1200); ctx.clip()
    }
    ctx.translate(frame?.busX ?? goal.x, frame?.busY ?? goal.y + 24 + BUS_REAR_PIVOT_Y)
    ctx.scale(frame?.busScale ?? 1, frame?.busScale ?? 1); ctx.translate(0, -BUS_REAR_PIVOT_Y)
    drawBusRear(ctx, frame?.door ?? boardingDoor(boarding), frame?.cabin && ending ? { actor: ending.passenger, cabin: frame.cabin } : undefined)
    ctx.restore()
  }
  ctx.restore()
}

/** The callback paints the retained level only on its side of the boundary. */
export function drawBusEnding(ctx: CanvasRenderingContext2D, ending: BusEnding, level: JumpLevel, width: number, height: number,
  paintLevel?: (camera: EndingCamera) => void) {
  const camera = busEndingCamera(ending, width, height), frame = busEndingFrame(ending)
  const { edge, ground } = ending
  const world = () => { ctx.scale(camera.zoom, camera.zoom); ctx.translate(-camera.x, -camera.y) }
  ctx.save(); world()
  drawLandscape(ctx, { kind: 'landscape', horizon: level.environment?.horizon ?? ground, walls: [] },
    { x: camera.x, y: camera.y, w: width / camera.zoom, h: height / camera.zoom })
  ctx.fillStyle = '#a79b83'; ctx.fillRect(camera.x, ground, width / camera.zoom, height / camera.zoom)
  ctx.restore()
  if (paintLevel && camera.x < edge - 6) {
    const ratio = ctx.getTransform().a
    const right = Math.max(0, Math.floor((edge - 6 - camera.x) * camera.zoom * ratio) / ratio)
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, right, height); ctx.clip()
    paintLevel(camera); ctx.restore()
  }
  ctx.save(); world()
  // The flat ground line is the horizon; no separate hill or road plane.
  ctx.fillStyle = '#a79b83'; ctx.fillRect(camera.x, ground, width / camera.zoom, height / camera.zoom)
  ctx.strokeStyle = '#87906a'; ctx.lineWidth = 2
  for (let x = Math.floor(camera.x / 15) * 15; x < camera.x + width / camera.zoom; x += 15) {
    const n = Math.sin(x * .173)
    ctx.beginPath(); ctx.moveTo(x - 3, ground - 3 - n * 2); ctx.lineTo(x, ground); ctx.lineTo(x + 3, ground - 4 + n); ctx.stroke()
  }
  drawBusStop(ctx, edge + 640, ground)
  // The rear of the parked bus occludes the actor as they step around its side.
  if (frame.playerAlpha > 0) {
    ctx.save(); ctx.globalAlpha = frame.playerAlpha; drawAthlete(ctx, ending.player, '#303c36'); ctx.restore()
  }
  if (frame.busVisible) {
    ctx.save()
    if (frame.beyondHorizon) {
      ctx.beginPath(); ctx.rect(camera.x, camera.y, width / camera.zoom, Math.max(0, frame.horizonY - camera.y)); ctx.clip()
    }
    // Keep the center fixed until the wheel bottoms meet the horizon, then
    // lower the bus while it keeps shrinking. The passenger shares both.
    ctx.translate(frame.busX, frame.busY); ctx.scale(frame.busScale, frame.busScale)
    ctx.translate(0, -BUS_REAR_PIVOT_Y)
    drawBusRear(ctx, frame.door, frame.cabin ? { actor: ending.passenger, cabin: frame.cabin } : undefined); ctx.restore()
  }
  ctx.restore()
}
