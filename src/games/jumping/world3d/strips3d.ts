/**
 * Loose things' shadows (docs/jumping-3d-renderer.md section 6.2): a crate, ball or figure shadows only the structure
 * surface it stands on or over, as a strip about a crate deep that starts at the thing's own contact with the surface
 * (a figure's foot line and a ball's contact on the play plane, a crate's front bottom edge) and runs back toward the
 * wall: the thing is always in front of its shadow. In the side view the strip is the thing's body swept away from the
 * light; the shader keeps it to structure surfaces and to the band's depth.
 *
 * What casts is the body in its own orientation, not its outline: a figure's body box turned with the figure (on a
 * wall in sideways gravity, upside down, rolling in zero g), a crate's turned square, a ball's disc. So the shadow is
 * calm while the robot runs.
 */
import type { Vec } from '../geometry.ts'
import { polygonPoints } from '../geometry.ts'
import type { Player } from '../model.ts'
import type { Run } from '../challenge.ts'
import type { AthletePose } from '../athleteRig.ts'
import { HEAD_RADIUS } from '../athleteRig.ts'
import { presentedAthletePose } from '../athletePose.ts'
import { bodySize } from '../sizeFrame.ts'
import { wallFrameAngle } from '../wallFrame.ts'
import { ballShape, boxShape } from '../propGeometry.ts'
import { robotPlatforms } from '../robotPhysics.ts'
import { repulsorBotPresentation } from '../repulsorBotRig.ts'
import { goalEase } from '../goal.ts'
import type { framePassages, Passage } from './passages3d.ts'
import { BAY_FRONT_Z } from './bays3d.ts'
import { propDepth } from './props3d.ts'
export { STRIP_DEPTH } from './space.ts'

/**
 * A loose thing's body in the side view (a convex outline), how solid its shadow is, and where its contact with the
 * surface under it is through the depth (`near`, the play plane when left out). A `thin` body is a figure: slim
 * through the depth, on the play plane, so on another thing its shadow is a short one close under it (thingShadows).
 */
export interface Body {
  points: readonly Vec[]; opacity: number; near?: number; thin?: boolean
  /** Centre and radius for the shadow's cross-section through the play plane. */
  sphere?: readonly [x: number, y: number, radius: number]
}
/**
 * A thing shadow's value in the mask's fourth channel: a figure's (thin) at half its opacity, any other thing's at its
 * opacity. For a sphere the mask shader encodes its depth above .68 instead. A value near .5 is a thin shadow (gl3d.ts
 * thingShade); the largest is kept where they overlap, so a whole shadow wins over a thin one. A whole shadow's soft
 * edge passes through one half only over a fraction of a mask pixel.
 */
export const thingValue = (opacity: number, thin = false) => thin ? opacity * .5 : opacity
/**
 * How far a whole shadow's swept edges stand out from its body. The shadow's sides run tangent to a ball, and their
 * soft edge otherwise lay on the ball's own rim, where it read as a thin shadow: a dark sliver on the rim.
 */
const THING_SHADOW_GROW = 1.5
/**
 * How far a figure's shadow reaches on another thing: a contact shadow under it, not a strip to the room's end. A
 * figure is slim, so across a ball it shades little; swept the whole way its shadow blacked out the whole ball under
 * it (read once at the ball's centre) or cut a stripe down it (read at each point). The owner: "The way the player
 * casts shadows on objects is too binary."
 */
export const THIN_SHADOW_LENGTH = 22

/**
 * How long a lamp's shadow of a thing may be, in the thing's own size (the larger of its width and height in the side
 * view). A lamp far along a floor grazes it, and swept as far as the side view says, a robot's shadow from it ran
 * five times the robot's height along the floor; where a nearer lamp filled part of it in, what was left was a dark
 * strip standing apart from the robot. The owner, 2026-12-13: "there are some shadows on the terrain I don't
 * understand." At one and a half times its size a shadow is what a lamp 34 degrees up throws, and stays with its thing.
 * The sun's are not limited: it is high, and the same everywhere.
 */
export const LONGEST_LAMP_SHADOW = 1.5

/** Half a figure's body box across its own axis, in its body units: about the torso's. */
const FIGURE_HALF_WIDTH = 7

/** A figure's body box: along its hip-to-head axis, from its lower foot to the top of its head, turned as it is drawn. */
export function figureBody(p: Player, pose: AthletePose): Vec[] {
  const size = bodySize(p), angle = wallFrameAngle(p.wall), c = Math.cos(angle), s = Math.sin(angle)
  const sx = p.facing * size, sy = (p.inverted ? -1 : 1) * size
  const to = ([x, y]: readonly number[]): Vec => { const u = x * sx, v = y * sy; return [p.x + u * c - v * s, p.y + u * s + v * c] }
  const hip = to(pose.hip), head = to(pose.head)
  const length = Math.hypot(head[0] - hip[0], head[1] - hip[1]) || 1, ax = (head[0] - hip[0]) / length, ay = (head[1] - hip[1]) / length
  const low = Math.min(0, ...[pose.frontLeg.end, pose.backLeg.end].map(to).map(([x, y]) => (x - hip[0]) * ax + (y - hip[1]) * ay))
  const high = length + HEAD_RADIUS * size, half = FIGURE_HALF_WIDTH * size, nx = -ay * half, ny = ax * half
  const at = (t: number, k: number): Vec => [hip[0] + ax * t + nx * k, hip[1] + ay * t + ny * k]
  return [at(low, -1), at(low, 1), at(high, 1), at(high, -1)]
}

/**
 * A figure climbing a ladder is at the back wall (ladders3d.ts), not on the play plane where its strip would lie, and
 * a loose thing never shadows the wall: it casts nothing until it steps off.
 */
const onLadder = (actor: Player) => !!actor.climbing && !actor.climbing.rope

/** Every loose thing's body: crates and balls, shovebots, Rbot and the player, with today's entrance and exit fades. */
/** How far round a robot's position its body can reach, either way (a shovebot's wheels and cab, a standing Rbot). */
const ROBOT_REACH = 150

/** `keep`, when given, says whether a thing whose bounds are these can shade anything this frame; a robot it refuses is not outlined. */
export function looseBodies(run: Run, passages: ReturnType<typeof framePassages>, keep?: (x0: number, y0: number, x1: number, y1: number) => boolean): Body[] {
  const bodies: Body[] = []
  for (const prop of run.props) if (!prop.gadget) {
    if (keep && !keep(prop.x - prop.size, prop.y - prop.size * 2, prop.x + prop.size, prop.y + prop.size)) continue
    if (prop.kind === 'ball') {
      const r = prop.size / 2
      bodies.push({ points: polygonPoints(ballShape(prop)), opacity: 1, sphere: [prop.x, prop.y - r, r] })
    } else bodies.push({ points: polygonPoints(boxShape(prop)), opacity: 1, near: propDepth(prop).front })
  }
  for (const robot of run.robots) {
    const at = robot.actor ?? robot
    if (keep && !keep(at.x - ROBOT_REACH, at.y - ROBOT_REACH, at.x + ROBOT_REACH, at.y + ROBOT_REACH)) continue
    if (!robot.actor) { for (const shape of robotPlatforms(robot)) bodies.push({ points: polygonPoints(shape), opacity: 1, thin: true }); continue }
    const actor = robot.entrance?.player ?? robot.actor, step = passages.robot(robot)
    if (step) addStep(actor, step)
    else if (!onLadder(actor)) bodies.push({ points: figureBody(actor, repulsorBotPresentation(robot).pose), opacity: 1, thin: true })
  }
  const player = run.entrance?.player ?? run.player
  if (passages.player) addStep(player, passages.player)
  else if (!onLadder(player)) {
    const opacity = run.exit && !run.exit.hatch ? 1 - goalEase((run.exit.elapsed - .25) / .5) : 1
    if (opacity > 0) bodies.push({ points: figureBody(player, presentedAthletePose(player)), opacity, thin: true })
  }
  // This mask can only place a figure's strip at the play plane. Fade it
  // away before it detaches. The actual heel contacts travel with the feet.
  function addStep(actor: Player, step: Passage) {
    const opacity = step.opacity * (1 - goalEase(step.z / BAY_FRONT_Z))
    if (opacity > 0) bodies.push({ points: figureBody(actor, step.pose).map(([x, y]) => [x, y - step.lift]), opacity, thin: true })
  }
  return bodies
}

/** A key for the bodies a light may reach, so a kept field knows when they moved. */
export function bodiesKey(bodies: readonly Body[]) {
  let key = ''
  for (const body of bodies) { for (const [x, y] of body.points) key += `${x.toFixed(2)},${y.toFixed(2)},`; key += `${body.opacity},${body.near ?? 0};` }
  return key
}

export interface Rect { x: number; y: number; w: number; h: number }

/** The convex hull of some points, counter-clockwise (y down: clockwise on screen). */
export function convexHull(points: readonly Vec[]): Vec[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: Vec, a: Vec, b: Vec) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: readonly Vec[]) => {
    const out: Vec[] = []
    for (const p of list) { while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop(); out.push(p) }
    out.pop(); return out
  }
  return [...half(sorted), ...half([...sorted].reverse())]
}

/**
 * Whether a body can shade any of `region`, a convex polygon: where a light's rays reach the mask (a lamp and the
 * mask's rectangle, or the rectangle swept back along the sun). A body that misses it casts nothing the mask holds.
 * Tested on the body's bounds, so it never leaves out a body that meets it.
 */
export function bodyMeets(body: Body, region: readonly Vec[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [x, y] of body.points) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  let rx0 = Infinity, ry0 = Infinity, rx1 = -Infinity, ry1 = -Infinity
  for (const [x, y] of region) { if (x < rx0) rx0 = x; if (x > rx1) rx1 = x; if (y < ry0) ry0 = y; if (y > ry1) ry1 = y }
  if (x1 < rx0 || x0 > rx1 || y1 < ry0 || y0 > ry1) return false
  // Separated along an edge of the region: every corner of the bounds outside it.
  for (let i = 0; i < region.length; i++) {
    const a = region[i], b = region[(i + 1) % region.length], nx = b[1] - a[1], ny = a[0] - b[0]
    const outside = (x: number, y: number) => (x - a[0]) * nx + (y - a[1]) * ny > 0
    if (outside(x0, y0) && outside(x1, y0) && outside(x1, y1) && outside(x0, y1)) return false
  }
  return true
}
/**
 * A convex polygon's triangles, from `rect`'s corner, unless it lies wholly to one side of `rect`. They are not clipped
 * to it: the mask's viewport clips them, and strips are drawn with MAX, so where pieces overlap nothing changes.
 */
function fan(polygon: readonly (readonly number[])[], rect: Rect, out: number[]) {
  let left = true, right = true, above = true, below = true
  for (let i = 0; i < polygon.length; i++) {
    const x = polygon[i][0], y = polygon[i][1]
    left &&= x < rect.x; right &&= x > rect.x + rect.w; above &&= y < rect.y; below &&= y > rect.y + rect.h
  }
  if (left || right || above || below) return
  const x0 = polygon[0][0], y0 = polygon[0][1]
  for (let i = 1; i < polygon.length - 1; i++) out.push(x0 - rect.x, y0 - rect.y, polygon[i][0] - rect.x, polygon[i][1] - rect.y, polygon[i + 1][0] - rect.x, polygon[i + 1][1] - rect.y)
}
/** `fan` for the quadrilateral a, b, c, d, given by its corners: as fan([a, b, c, d]) draws it, with no arrays made each frame. */
function fanQuad(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number, rect: Rect, out: number[]) {
  const x1 = rect.x + rect.w, y1 = rect.y + rect.h
  if (ax < rect.x && bx < rect.x && cx < rect.x && dx < rect.x || ax > x1 && bx > x1 && cx > x1 && dx > x1
    || ay < rect.y && by < rect.y && cy < rect.y && dy < rect.y || ay > y1 && by > y1 && cy > y1 && dy > y1) return
  const ox = ax - rect.x, oy = ay - rect.y
  out.push(ox, oy, bx - rect.x, by - rect.y, cx - rect.x, cy - rect.y, ox, oy, cx - rect.x, cy - rect.y, dx - rect.x, dy - rect.y)
}
/** The far ends of a body's sweep (stripShadows), kept between calls. */
const castScratch: number[] = []

/**
 * The strips' side-view shapes over `rect`, in world units from its corner, appended to `out`: each body and every
 * edge of it swept `reach` away from the light (`away` gives the unit direction at a point), clipped to the rectangle.
 * Returns the run of vertices added, batched by opacity and contact depth.
 * `longest`, when given, limits each sweep to that many times the body's own size (LONGEST_LAMP_SHADOW).
 */
export function stripShadows(bodies: readonly Body[], away: (x: number, y: number) => readonly [number, number], farthest: number, rect: Rect, out: number[], longest = Infinity) {
  const runs: { start: number; count: number; opacity: number; near: number }[] = []
  for (const body of bodies) {
    const points = body.points
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (let i = 0; i < points.length; i++) { const x = points[i][0], y = points[i][1]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
    const reach = Math.min(farthest, longest * Math.max(x1 - x0, y1 - y0))
    if (x1 + reach < rect.x || y1 + reach < rect.y || x0 - reach > rect.x + rect.w || y0 - reach > rect.y + rect.h) continue
    const start = out.length / 2, cast = castScratch
    cast.length = 0
    for (let i = 0; i < points.length; i++) { const x = points[i][0], y = points[i][1], u = away(x, y); cast.push(x + u[0] * reach, y + u[1] * reach) }
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length
      fanQuad(points[i][0], points[i][1], points[j][0], points[j][1], cast[2 * j], cast[2 * j + 1], cast[2 * i], cast[2 * i + 1], rect, out)
    }
    fan(points, rect, out)
    const count = out.length / 2 - start
    if (!count) continue
    const last = runs.at(-1), { opacity, near = 0 } = body
    if (last && last.opacity === opacity && last.near === near && last.start + last.count === start) last.count += count
    else runs.push({ start, count, opacity, near })
  }
  return runs
}

/**
 * On trial (section 6.2): the shadows loose things cast on each other, appended to `out` as `stripShadows` does. Only
 * the edges turned away from the light are swept, so the region starts at the body's far side and never covers the
 * body itself: a thing does not shadow itself. Each run's value is `thingValue`.
 */
export function thingShadows(bodies: readonly Body[], away: (x: number, y: number) => readonly [number, number], farthest: number, rect: Rect, out: number[], longest = Infinity) {
  const runs: { start: number; count: number; opacity: number; sphere?: Body['sphere'] }[] = []
  for (const body of bodies) {
    const points = body.points, start = out.length / 2
    let cx = 0, cy = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (let i = 0; i < points.length; i++) { const x = points[i][0], y = points[i][1]; cx += x / points.length; cy += y / points.length; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
    const reach = Math.min(farthest, longest * Math.max(x1 - x0, y1 - y0))
    // A point pushed out from the middle by THING_SHADOW_GROW, unless the body is thin.
    const grownX = (x: number, y: number) => { if (body.thin) return x; const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy) || 1; return x + dx / l * THING_SHADOW_GROW }
    const grownY = (x: number, y: number) => { if (body.thin) return y; const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy) || 1; return y + dy / l * THING_SHADOW_GROW }
    const length = body.thin ? Math.min(reach, THIN_SHADOW_LENGTH) : reach
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
      let nx = b[1] - a[1], ny = a[0] - b[0]
      if (nx * (mx - cx) + ny * (my - cy) < 0) { nx = -nx; ny = -ny }
      const u = away(mx, my)
      if (nx * u[0] + ny * u[1] <= 0) continue
      const ta = away(a[0], a[1]), ax = ta[0], ay = ta[1], tb = away(b[0], b[1]), bx = tb[0], by = tb[1]
      const gax = grownX(a[0], a[1]), gay = grownY(a[0], a[1]), gbx = grownX(b[0], b[1]), gby = grownY(b[0], b[1])
      // Keep the margin at the tangents, but begin at the contact under a ball.
      const inset = body.sphere ? THING_SHADOW_GROW : 0
      fanQuad(gax - ax * inset, gay - ay * inset, gbx - bx * inset, gby - by * inset, gbx + bx * length, gby + by * length, gax + ax * length, gay + ay * length, rect, out)
    }
    const count = out.length / 2 - start
    if (count) runs.push({ start, count, opacity: thingValue(body.opacity, body.thin), sphere: body.sphere })
  }
  return runs
}

