/**
 * The road at the bus stop and the road away over the hill (docs/jumping-bus-ending.md).
 *
 * The stop is paved: a sidewalk at the ground line under the sign, a kerb, and the road `drop` below it, in a bed the
 * level cuts into its ground from the kerb to its right edge. The bus stands in the road against the kerb, its back to
 * us, and leaves straight away into the distance.
 *
 * The 3D camera is all but orthographic (space.ts LENS), so the room's depth cannot make the bus look far away: it
 * shrank in place at the ground line and read as sinking into the grass. The distance is painted instead, on the sky
 * behind the ground's far edge: a hill whose foot the ground hides, the road climbing it to the crest in perspective
 * (narrowing as it rises, its centre line's dashes shortening, poles along the verge getting smaller), and a farther
 * ridge, paler, behind. Leaving, the bus drives back along the real road to the ground's far edge as a solid
 * (bus3d.ts), then on up the painted road, at the size the road's width gives it there, and over the crest, where the
 * hill hides it from the wheels up. One model of its distance (`busRoute`) places it in both.
 */
import type { Goal } from './goal.ts'
import type { Platform } from './model.ts'
import { groundAt } from './terrain.ts'
/** The room's depth from the cut to the ground's far edge (world3d/space.ts WALL_Z - CUT_Z): the bus covers it on the real road. */
const WALL_Z_SPAN = 148
/** A gap between dashes shorter than this on screen closes up: past it the centre line is drawn unbroken. */
const GAP_SHORTEST = 1.5

/** When the bus sets off, seconds into the ending (busEnding.ts). */
export const BUS_RIDE_START = 8.3

/**
 * The centre line's dashes through the room's depth: each `length` long every `period`, the first starting `start` from
 * the cut (before it, cut off there), so the room's last gap and the painted road's first, half a gap each, make one gap
 * at the ground's far edge; `width` across. The room's depth shows as about 15 units on screen, so shorter dashes read
 * as a dotted line, and wider ones as square tiles.
 */
export const CENTRE_DASH = { length: 110, period: 170, start: 8, width: 5 } as const
/** The stop's layout, in units from the bus's middle (goal.x) and the ground at the stop (goal.y). */
export const BUS_ROAD = {
  /** The sidewalk's left end, and the kerb's road face: the bus stands 8 clear of it. */
  sidewalk: -260, kerb: -80,
  /** The kerb stone's width on the sidewalk, and how far the road is below the ground line. */
  kerbStone: 10, drop: 10,
  /** The road's far side and its centre line: one lane each way, the bus in the near one. */
  right: 270, centre: 95,
} as const
/**
 * How far the road is below the stop's ground: `BUS_ROAD.drop` where the level cuts the road's bed from the kerb, or
 * nothing where the ground runs on flat (a stop placed in the studio), when the road is laid flush with the sidewalk.
 */
export function busRoadDrop(goal: Pick<Goal, 'x' | 'y'>, platforms: readonly Platform[]) {
  const surface = groundAt(platforms, goal.x + BUS_ROAD.kerb + 20, goal.y, BUS_ROAD.drop + 1)
  return surface && Math.abs(surface.y - goal.y - BUS_ROAD.drop) < .5 ? BUS_ROAD.drop : 0
}
/**
 * Where the stop's ground ends to the left, no farther than `reach`: the distance painted behind it starts there, so no
 * hill shows past a cliff or through a gap where the sky shows below the ground line.
 */
export function stopGroundLeft(goal: Pick<Goal, 'x' | 'y'>, platforms: readonly Platform[], reach = 1200) {
  // From the sidewalk's kerb, where the stop's ground is at the stop's height whether or not a road bed is cut.
  let x = goal.x + BUS_ROAD.kerb
  while (x > goal.x - reach && groundAt(platforms, x - 5, goal.y, .5)) x -= 5
  if (x <= goal.x - reach) return goal.x - reach
  let lo = x - 5, hi = x
  while (hi - lo > .25) { const mid = (lo + hi) / 2; if (groundAt(platforms, mid, goal.y, .5)) hi = mid; else lo = mid }
  return hi
}
/** The road's width. */
const ROAD_WIDTH = BUS_ROAD.right - BUS_ROAD.kerb

/** The span the stop paves, where no ground cover grows. */
export const pavedSpan = (goal: Pick<Goal, 'x'>) => ({ x0: goal.x + BUS_ROAD.sidewalk, x1: goal.x + BUS_ROAD.right })
/**
 * Whether a point on a top is on the stop's paving: the sidewalk at the stop's ground up to the kerb, or the road `drop`
 * below it from the kerb, either `margin` past its outer ends. A top at another height over the span (a ledge above the
 * stop) is not paved.
 */
export function onBusPaving(goal: Pick<Goal, 'x' | 'y'>, drop: number, x: number, y: number, margin = 0) {
  const { x0, x1 } = pavedSpan(goal), kerb = goal.x + BUS_ROAD.kerb
  return x > x0 - margin && x <= kerb && Math.abs(y - goal.y) < .5 || x >= kerb && x < x1 + margin && Math.abs(y - goal.y - drop) < .5
}

/** How high the crest is above the ground line, and how far the hill runs either side of the road. */
const CREST = 150, HILL_LEFT = 760, HILL_RIGHT = 980
/**
 * The bus's size at the ground's far edge, where it leaves the room for the painted road, and at the crest. Its size
 * is its parked distance over its distance now, and the painted road's width at its wheels is in proportion: the road
 * at the far edge is the real road's width.
 */
const AT_EDGE = .88, AT_CREST = .16
/** Seconds after it sets off: pulling away (accelerating), at the crest, and gone behind it. */
const PULL = 2.4, CREST_TIME = 5, GONE_TIME = 5.85
const ramp = (t: number) => t < PULL ? t * t / (2 * PULL) : t - PULL / 2
/** How far it has gone beyond its parked distance, in parked distances: zero parked, `1 / AT_CREST - 1` at the crest. */
const SPEED = (1 / AT_CREST - 1) / ramp(CREST_TIME)
const travelAt = (t: number) => SPEED * ramp(Math.max(0, t))
const EDGE_TRAVEL = 1 / AT_EDGE - 1, CREST_TRAVEL = 1 / AT_CREST - 1, GONE_TRAVEL = travelAt(GONE_TIME)

export type BusRoute =
  /** In the room, a solid on the real road: `depth` from 0 at the cut to 1 at the ground's far edge. */
  | { at: 'room'; depth: number; scale: number }
  /** On the painted road, on the sky's plane: its wheels' middle at (x, y); `sink` how much of it the crest hides, 0 to 1. */
  | { at: 'far'; x: number; y: number; scale: number; sink: number; haze: number; travel: number }
  | { at: 'gone' }

/** Where the bus is, `elapsed` seconds into the ending: parked until it sets off at BUS_RIDE_START. */
export function busRoute(goal: Pick<Goal, 'x' | 'y'>, elapsed: number, drop: number): BusRoute {
  const travel = travelAt(elapsed - BUS_RIDE_START), scale = 1 / (1 + travel)
  if (travel <= EDGE_TRAVEL) return { at: 'room', depth: travel / EDGE_TRAVEL, scale }
  if (travel >= GONE_TRAVEL) return { at: 'gone' }
  const climbing = travel <= CREST_TRAVEL, road = roadAt(goal, Math.min(travel, CREST_TRAVEL), drop)
  const sink = climbing ? 0 : (travel - CREST_TRAVEL) / (GONE_TRAVEL - CREST_TRAVEL)
  return { at: 'far', x: laneX(road), y: road.y, scale, sink, haze: hazeAt(Math.min(travel, CREST_TRAVEL)), travel }
}
/** The middle of the bus's lane across the painted road. */
const laneX = (road: { x0: number; x1: number }) => road.x0 + (road.x1 - road.x0) * (-BUS_ROAD.kerb / ROAD_WIDTH)

/**
 * The painted bus's heading: where the middle of its wheels would be `along` its body (0 its back, 1 its front) on the
 * painted road, run aside as roadShift has it, with its back `travel` beyond its parked distance. `length` is its length
 * in the room's depth, so it spans as many of the line's dashes up the hill as in the room. Its front goes no further
 * than the crest, so it levels over the brow. `follow` is how far to turn the painted bus from the room's heading (toward
 * the vanishing point, as its solid has) to this one: none at the ground's far edge, where it hands over from its solid,
 * all of it by two lengths up the road, so it turns with the road as it eases off the room's lean and narrows.
 */
export function busHeading(goal: Pick<Goal, 'x' | 'y'>, travel: number, drop: number, lean: number, length: number) {
  const span = length * EDGE_TRAVEL / WALL_Z_SPAN, base = goal.y + drop
  const path = (along: number) => {
    const road = roadAt(goal, Math.min(CREST_TRAVEL, travel + span * along), drop)
    return [laneX(road) + roadShift(lean, base, road.y), road.y] as const
  }
  const t = Math.max(0, Math.min(1, (travel - EDGE_TRAVEL) / (2 * span)))
  return { path, follow: t * t * (3 - 2 * t) }
}

/**
 * The painted road's edges and height `travel` beyond the bus's parked distance. Its width is in proportion to the bus's
 * size there. It runs nearly level from the far edge and climbs the hill beyond: its height is a power of the distance
 * gone, so at a steady speed the bus climbs the screen steadily, rather than rushing up the first stretch and crawling
 * along under the crest as a plane road would have it.
 */
const RISE = .85, PLANE = .5
/** The brow: over the last of the climb the road levels off into the crest, so the bus tips over it. */
const BROW = .12
function brow(rise: number) {
  if (rise <= 1 - BROW) return rise
  const t = (rise - (1 - BROW)) / BROW
  return 1 - BROW + BROW * (t + .7 * t * t - .7 * t * t * t)
}
/** How far distance has thinned colours toward the sky's, `travel` beyond the parked distance: nothing at the far edge. */
const hazeAt = (travel: number) => HAZE * Math.max(0, Math.min(1, (travel - EDGE_TRAVEL) / (CREST_TRAVEL - EDGE_TRAVEL))) ** .8
const HAZE = .36
function roadAt(goal: Pick<Goal, 'x' | 'y'>, travel: number, drop: number) {
  const w = ROAD_WIDTH * Math.min(1, 1 / (1 + travel) / AT_EDGE)
  const u = Math.max(0, Math.min(1, (travel - EDGE_TRAVEL) / (CREST_TRAVEL - EDGE_TRAVEL)))
  // Blended with a plane road's rise, whose edges run straight to the crest: on its own, the steady climb flared the
  // road's foot like a trumpet.
  const crestW = ROAD_WIDTH * AT_CREST / AT_EDGE, plane = (ROAD_WIDTH - w) / (ROAD_WIDTH - crestW)
  const rise = brow(PLANE * plane + (1 - PLANE) * u ** RISE)
  const base = goal.y + drop, top = goal.y - CREST, y = base - (base - top) * rise, c = goal.x + BUS_ROAD.centre
  return { x0: c - w / 2, x1: c + w / 2, y, w }
}

/** The hill's skyline: the crest flat where the road goes over it, falling away to the ground line either side. */
export function hillTop(goal: Pick<Goal, 'x' | 'y'>, x: number) {
  const c = goal.x + BUS_ROAD.centre, u = Math.min(1, Math.abs(x - c) / (x < c ? HILL_LEFT : HILL_RIGHT))
  return goal.y - CREST * Math.cos(Math.PI / 2 * u) ** 2
}
/** The farther ridge's skyline, lower than the crest everywhere, so the bus goes over the hill against the sky. */
function ridgeTop(goal: Pick<Goal, 'x' | 'y'>, x: number) {
  const u = x - goal.x - BUS_ROAD.centre
  return goal.y - CREST * (.6 + .17 * Math.sin(u / 290 + 1.3) + .1 * Math.sin(u / 125 + .4))
}

// Distance thins the colours toward the sky's (aerial perspective): the near hill a little, the ridge more.
const SKY = [189, 219, 234]
/** The sky's colour that distance thins toward. */
export const HAZE_SKY = `rgb(${SKY.join(',')})`
const thin = (rgb: readonly number[], amount: number) => `rgb(${rgb.map((v, i) => Math.round(v + (SKY[i] - v) * amount)).join(',')})`
// The asphalt as the room's road shows it, lit (bus3d.ts PAVING.road).
// The centre line's paint as the room's shows it, lit.
const GRASS = [128, 150, 81], ASPHALT = [102, 105, 100], KERB = [200, 196, 181], KERB_FACE = [160, 156, 143], PAINT = [205, 201, 177], POLE = [104, 99, 86]
/** The unbroken far line: its dashes and the gaps between them, too fine to tell apart, so fainter than a dash. */
const FAR_LINE = PAINT.map((v, i) => v + (ASPHALT[i] - v) * .35)
const HILL = thin(GRASS, .3), RIDGE = thin(GRASS, .62)

/** The poles along the far verge, by their distance beyond the far edge (in parked distances). */
const POLES = [.4, 1.3, 2.2, 3.1, 4.0, 4.9]

/**
 * The distance behind the stop, on the sky's plane: the ridge, the hill, the road up it with its centre line, and the
 * poles along it. Only above the ground line and right of `left`, where the stop's ground hides its foot.
 */
/**
 * How far the painted road runs aside from straight up at height `y`, `base` its foot: at the foot it carries on the
 * room road's slope `lean` (x per unit of height on the sky's plane, toward the vanishing point), easing to a steady
 * offset over its first few dashes. The whole road, its kerb, its line, its poles and the bus on it move together, so
 * the line meets the room's at the seam on its slope with no kink, and stays in the road's middle all the way up.
 * (Bending only the line, and bringing it back to the middle, kinked at the seam once the dashes grew long.)
 */
export function roadShift(lean: number, base: number, y: number) {
  return -lean * ROAD_SETTLE * (1 - Math.exp(-Math.max(0, base - y) / ROAD_SETTLE))
}
const ROAD_SETTLE = 18
/**
 * `lean` is the room's centre line's slope where it meets the painting, in x per unit of height on the sky's plane: the
 * painted line carries it on and straightens over its first few units, so the line does not hook at the seam.
 */
export function drawRoadDistance(ctx: CanvasRenderingContext2D, goal: Pick<Goal, 'x' | 'y'>, left: number, right: number, drop: number, lean = 0) {
  const c = goal.x + BUS_ROAD.centre, x0 = Math.max(left, c - HILL_LEFT - 400), x1 = right
  if (x1 <= x0) return
  ctx.save()
  ctx.beginPath(); ctx.rect(x0, goal.y - CREST * 3, x1 - x0, CREST * 3 + drop + 2); ctx.clip()
  const skyline = (top: (x: number) => number, from: number, to: number, bottom: number) => {
    ctx.beginPath(); ctx.moveTo(from, bottom)
    for (let x = from; x <= to; x += 8) ctx.lineTo(x, top(Math.min(x, to)))
    ctx.lineTo(to, top(to)); ctx.lineTo(to, bottom); ctx.closePath(); ctx.fill()
  }
  // The ridge tapers into the ground at its left end, where the stop's ground begins.
  ctx.fillStyle = RIDGE
  skyline(x => { const t = Math.min(1, (x - x0) / 360); return goal.y - (goal.y - ridgeTop(goal, x)) * t * t * (3 - 2 * t) }, x0, x1, goal.y + 2)
  ctx.fillStyle = HILL; skyline(x => hillTop(goal, x), c - HILL_LEFT, x1, goal.y + drop + 2)
  // The road, its kerb and its line, all within the hill's skyline, so nothing stands proud of the crest.
  ctx.save(); ctx.beginPath(); ctx.moveTo(c - HILL_LEFT, goal.y + drop + 4)
  for (let x = c - HILL_LEFT; x <= x1; x += 4) ctx.lineTo(x, hillTop(goal, x))
  ctx.lineTo(x1, hillTop(goal, x1)); ctx.lineTo(x1, goal.y + drop + 4); ctx.closePath(); ctx.clip()
  // The road from the ground's far edge up to the crest, fading with distance, and its centre line's dashes.
  // In flat bands, each a little paler with distance (the 3D renderer draws no gradients); the edges follow the climb.
  const BANDS = 24, along = (i: number) => EDGE_TRAVEL + (CREST_TRAVEL - EDGE_TRAVEL) * i / BANDS, base = goal.y + drop
  // The painted road at `travel`, run aside as roadShift has it.
  const at = (travel: number) => { const r = roadAt(goal, travel, drop), dx = roadShift(lean, base, r.y); return { ...r, x0: r.x0 + dx, x1: r.x1 + dx, dx } }
  for (let i = 0; i < BANDS; i++) {
    const a = at(along(i)), b = at(along(i + 1)), bottom = i ? a.y + .6 : a.y + 2
    ctx.fillStyle = thin(ASPHALT, hazeAt(along(i + .5)))
    ctx.beginPath(); ctx.moveTo(a.x0, bottom); ctx.lineTo(b.x0, b.y); ctx.lineTo(b.x1, b.y); ctx.lineTo(a.x1, bottom); ctx.closePath(); ctx.fill()
  }
  // At its foot, the road carried out to the kerb under the ground line, where the painted edge leaves the kerb on a
  // slant; then its kerb along the near side, as at the stop, standing its distance's height above the road, so it meets
  // the room's kerb at the far edge and the bus is seen in its lane up the hill.
  ctx.fillStyle = thin(ASPHALT, 0)
  ctx.fillRect(goal.x + BUS_ROAD.kerb - BUS_ROAD.kerbStone, goal.y - 1, BUS_ROAD.kerbStone + 40, drop + 3)
  for (let i = 0; i < BANDS; i++) {
    const a = at(along(i)), b = at(along(i + 1)), bottom = i ? a.y + .6 : a.y + 2
    const ka = BUS_ROAD.kerbStone * a.w / ROAD_WIDTH, kb = BUS_ROAD.kerbStone * b.w / ROAD_WIDTH
    // It stands its distance's height, lying down over the last bands to meet the crest.
    const stand = (j: number) => drop * roadAt(goal, along(j), drop).w / ROAD_WIDTH * Math.min(1, (BANDS - j) / 3)
    const ha = stand(i), lift = 0, hb = stand(i + 1), haze = hazeAt(along(i + .5))
    ctx.fillStyle = thin(KERB_FACE, haze)
    ctx.beginPath(); ctx.moveTo(a.x0, a.y - ha); ctx.lineTo(b.x0, b.y - hb); ctx.lineTo(b.x0, b.y); ctx.lineTo(a.x0, bottom); ctx.closePath(); ctx.fill()
    ctx.fillStyle = thin(KERB, haze)
    ctx.beginPath(); ctx.moveTo(a.x0 - ka, a.y - ha - lift + (i ? .6 : 0)); ctx.lineTo(b.x0 - kb, b.y - hb); ctx.lineTo(b.x0, b.y - hb); ctx.lineTo(a.x0, a.y - ha + (i ? .6 : 0)); ctx.closePath(); ctx.fill()
  }
  // The centre line, its dashes the room's (CENTRE_DASH, through the room's depth), each its distance's length and width;
  // where they get too short to tell apart, a fainter unbroken line, as a far road's paint looks.
  const roomDepth = EDGE_TRAVEL / (WALL_Z_SPAN), dash = CENTRE_DASH.length * roomDepth, period = CENTRE_DASH.period * roomDepth, half = CENTRE_DASH.width / 2
  let merged = CREST_TRAVEL
  const line = (y: number) => c + roadShift(lean, base, y)
  for (let travel = EDGE_TRAVEL + (period - dash) / 2; travel < CREST_TRAVEL; travel += period) {
    const a = roadAt(goal, travel, drop), b = roadAt(goal, travel + dash, drop)
    if (b.y - roadAt(goal, travel + period, drop).y < GAP_SHORTEST) { merged = travel; break }
    const hw = half * a.w / ROAD_WIDTH, hb = half * b.w / ROAD_WIDTH
    ctx.fillStyle = thin(PAINT, hazeAt(travel))
    const ca = line(a.y), cb = line(b.y)
    ctx.beginPath(); ctx.moveTo(ca - hw, a.y); ctx.lineTo(cb - hb, b.y); ctx.lineTo(cb + hb, b.y); ctx.lineTo(ca + hw, a.y); ctx.closePath(); ctx.fill()
  }
  for (let travel = merged; travel < CREST_TRAVEL - 1e-6; travel += .25) {
    const a = roadAt(goal, travel, drop), b = roadAt(goal, Math.min(CREST_TRAVEL, travel + .25), drop)
    const hw = Math.max(.3, half * a.w / ROAD_WIDTH), hb = Math.max(.3, half * b.w / ROAD_WIDTH)
    ctx.fillStyle = thin(FAR_LINE, hazeAt(travel))
    const ca = line(a.y), cb = line(b.y)
    ctx.beginPath(); ctx.moveTo(ca - hw, a.y + .3); ctx.lineTo(cb - hb, b.y); ctx.lineTo(cb + hb, b.y); ctx.lineTo(ca + hw, a.y + .3); ctx.closePath(); ctx.fill()
  }
  ctx.restore()
  // Poles along the far verge, each at its distance's size: the clearest measure of how far the road goes.
  for (const beyond of POLES) {
    const travel = EDGE_TRAVEL + beyond, s = 1 / (1 + travel), road = roadAt(goal, travel, drop)
    if (travel >= CREST_TRAVEL) break
    const x = road.x1 + roadShift(lean, base, road.y) + road.w * .14, h = 230 * s, w = Math.max(1, 5 * s)
    ctx.fillStyle = thin(POLE, hazeAt(travel) * 1.4)
    ctx.fillRect(x - w / 2, road.y - h, w, h)
    ctx.fillRect(x - 18 * s, road.y - h + 10 * s, 36 * s, Math.max(.8, 3.5 * s))
  }
  ctx.restore()
}

/** The bus's colours where it is a solid (bus3d.ts), for the far bus's painted body. */
export const BUS_BODY = { roof: '#e0ddc9', flank: '#bbb7a1', skirt: '#66796a', tyre: '#303b35' } as const

/**
 * The paving's section where the ground is cut, over the earth: the sidewalk's slab under the ground line, the kerb
 * stone set deeper at its edge, and the road's asphalt over its base in the bed below.
 */
export function drawBusStopSection(ctx: CanvasRenderingContext2D, goal: Pick<Goal, 'x' | 'y'>, drop: number, right: number) {
  const r = BUS_ROAD, kerb = goal.x + r.kerb, road = goal.y + drop, end = Math.min(right, goal.x + r.right)
  ctx.fillStyle = '#a49e8d'; ctx.fillRect(goal.x + r.sidewalk, goal.y, kerb - r.kerbStone - goal.x - r.sidewalk, 12)
  ctx.fillStyle = '#b8b3a2'; ctx.fillRect(kerb - r.kerbStone, goal.y, r.kerbStone, 26)
  ctx.fillStyle = '#9a9081'; ctx.fillRect(kerb, road + 7, end - kerb, 8)
  ctx.fillStyle = '#585c57'; ctx.fillRect(kerb, road, end - kerb, 7)
  // The sidewalk's edging stone at its far end, set deeper like the kerb's.
  ctx.fillStyle = '#b8b3a2'; ctx.fillRect(goal.x + r.sidewalk, goal.y, 6, 18)
}
