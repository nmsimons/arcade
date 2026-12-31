import type { Prop } from './challenge.ts'
import type { Platform } from './model.ts'
import type { SupportTest } from './terrain.ts'
import type { Vec } from './geometry.ts'
import { polygonPoints } from './geometry.ts'

/** Maximum imperceptible resting rotation from a square face, in radians. */
export const BOX_RESTING_ANGLE_TOLERANCE = .001
/** Minimum preparation distance before entering the existing 38-unit push window. */
export const PROP_APPROACH_GAP = 50

/** Prop positions retain their file convention: center X and unrotated bottom Y. */
export const propWidth = (b: Pick<Prop, 'size' | 'gadget'>) => b.size * (b.gadget ? .4 : 1)
export const propHeight = (b: Pick<Prop, 'size' | 'gadget'>) => b.size * (b.gadget ? .2 : 1)
export function boxShape(b: Pick<Prop, 'x' | 'y' | 'size' | 'angle' | 'gadget'>): Platform {
  const w = propWidth(b), h = propHeight(b), rx = w / 2, ry = h / 2
  const quarter = Math.round(b.angle / (Math.PI / 2))
  if (Math.abs(b.angle - quarter * (Math.PI / 2)) < 1e-8) {
    const width = quarter % 2 ? h : w, height = quarter % 2 ? w : h
    return { looseProp: true, x: b.x - width / 2, y: b.y - ry - height / 2, w: width, h: height }
  }
  const c = Math.cos(b.angle), s = Math.sin(b.angle)
  // The corners (-rx, -ry), (rx, -ry), (rx, ry) and (-rx, ry) turned and placed, without lists to find their bounds:
  // this runs for every tilted prop each step.
  const x0 = b.x + -rx * c - -ry * s, y0 = b.y - ry + -rx * s + -ry * c, x1 = b.x + rx * c - -ry * s, y1 = b.y - ry + rx * s + -ry * c
  const x2 = b.x + rx * c - ry * s, y2 = b.y - ry + rx * s + ry * c, x3 = b.x + -rx * c - ry * s, y3 = b.y - ry + -rx * s + ry * c
  const x = Math.min(x0, x1, x2, x3), y = Math.min(y0, y1, y2, y3)
  return { looseProp: true, x, y, w: Math.max(x0, x1, x2, x3) - x, h: Math.max(y0, y1, y2, y3) - y,
    polygon: [[x0 - x, y0 - y], [x1 - x, y1 - y], [x2 - x, y2 - y], [x3 - x, y3 - y]] }
}

// A physics step synchronizes the same props several times. Keep only the latest
// read-only shape per prop. Never move a snapshot still held by an earlier contact.
export function createPropShapeCache() {
  const boxShapes = new WeakMap<Prop, { x: number; y: number; size: number; angle: number; gadget: Prop['gadget']; shape: Platform }>()
  return function propShape(prop: Prop): Platform {
    if (prop.kind === 'ball') return ballShape(prop)
    const previous = boxShapes.get(prop)
    const { x, y, size, angle, gadget } = prop
    if (previous && previous.x === x && previous.y === y && previous.size === size && previous.angle === angle && previous.gadget === gadget) return previous.shape
    const shape = boxShape(prop)
    boxShapes.set(prop, { x, y, size, angle, gadget, shape })
    return shape
  }
}
export const propShape = createPropShapeCache()

const circleHulls = new Map<number, Vec[]>()
/** Small balls halve the collision sides; corners stay within .15 units of the circle. */
export function ballHull(size: number, inWater = false): readonly Vec[] {
  const r = size / 2, sides = inWater && size <= 60 ? 32 : 64
  let unit = circleHulls.get(sides)
  if (!unit) {
    unit = Array.from({ length: sides }, (_, i) => {
      const angle = (i + .5) * Math.PI * 2 / sides
      return [Math.cos(angle), Math.sin(angle)] as Vec
    })
    circleHulls.set(sides, unit)
  }
  const radius = r / Math.cos(Math.PI / sides)
  return unit.map(([x, y]) => [x * radius, y * radius])
}
const ballShapes = new WeakMap<object, { size: number; inWater: boolean; shape: Platform }>()
/** Match the prop solver's round hull so feet, jumps and neighboring terrain
 * all participate in the same player contact resolution. */
export function ballShape(b: Pick<Prop, 'x' | 'y' | 'size'> & { waterImmersion?: number }): Platform {
  const cached = ballShapes.get(b)
  const r = b.size / 2, inWater = (b.waterImmersion ?? 0) > 0
  const x = b.x - r, y = b.y - b.size
  if (cached?.size === b.size && cached.inWater === inWater && cached.shape.x === x && cached.shape.y === y) return cached.shape
  // Reuse the local outline during translation, and the entire shape at rest.
  // A moving shape gets a new identity so world-space collision caches stay valid.
  const polygon = cached?.size === b.size && cached.inWater === inWater ? cached.shape.polygon
    : ballHull(b.size, inWater).map(([x, y]): Vec => [r + x, r + y])
  const shape = { looseProp: true, x, y, w: b.size, h: b.size, polygon }
  ballShapes.set(b, { size: b.size, inWater, shape })
  return shape
}

export function propBounds(b: Prop) {
  return b.kind === 'box' ? boxShape(b) : { x: b.x - b.size / 2, y: b.y - b.size, w: b.size, h: b.size }
}

/** A settled submerged prop can be worked with the hands near the pool floor. */
export const smallSubmergedProp = (b: Prop) => b.size <= 60 && b.grounded && (b.waterImmersion ?? 0) > .9

/** The face at hand height, rather than the outermost rotated corner. */
export function boxPushFace(b: Prop, x: number, y: number, direction: number, handHeight = 43) {
  if (b.kind !== 'box') return null
  const points = polygonPoints(boxShape(b)), handY = y - handHeight
  for (let i = 0; i < points.length; i++) {
    const a = points[i], c = points[(i + 1) % points.length], dx = c[0] - a[0], dy = c[1] - a[1]
    if (dy * direction >= 0 || Math.abs(dy) < Math.abs(dx) * .7 || handY < Math.min(a[1], c[1]) || handY > Math.max(a[1], c[1])) continue
    const wallX = a[0] + (handY - a[1]) * dx / dy, gap = (wallX - x) * direction
    if (gap >= 6 && gap <= 38) return { wallX, slope: dx / dy }
  }
  return null
}

export interface PushPalm { x: number; y: number; nx: number; ny: number }
export interface PushHands {
  wallX: number
  /** Change in the hand face's X as the player's footing rises or falls. */
  slope: number
  height?: number
  palms?: [PushPalm, PushPalm]
}

/** Two reachable contacts on the visible surface, independent of a ball's
 * rotation. Short props lower the hands instead of dropping the pushing pose. */
/** A pull (px/s²) weaker than this is weightless (gravity.ts isWeightless: 5 percent of ordinary gravity). */
const WEIGHTLESS_PULL = 1550 * .05
export function propPushHands(b: Prop, x: number, y: number, direction: number, handHeight = 43, maxGap = 38): PushHands | null {
  if (b.kind === 'ball') {
    const r = b.size / 2, cy = b.y - r
    const handY = Math.max(cy - r * .6 + 3, Math.min(cy + r * .6, y - handHeight))
    const palm = (height: number): PushPalm => {
      const ny = (height - cy) / r, nx = -direction * Math.sqrt(1 - ny * ny)
      return { x: b.x + nx * r, y: height, nx, ny }
    }
    const palms: [PushPalm, PushPalm] = [palm(handY), palm(handY - 3)]
    const gap = (palms[0].x - x) * direction
    if (gap < 6 || gap > maxGap) return null
    return { wallX: palms[0].x, slope: handY === y - handHeight ? -palms[0].ny / palms[0].nx : 0, height: y - handY, palms }
  }
  const shape = boxShape(b), points = polygonPoints(shape)
  // Base low grips on the center, not the top of whichever edge is currently
  // facing us: a tumbling box must not make the stance jump between corners.
  // A higher footing can bring the upper face into ordinary standing reach.
  // Keep the center-based low grip for short props, but do not drag those hands
  // down toward a tall box's center while the player is standing on a ball.
  const lowGrip = propHeight(b) * .7 < handHeight ? b.y - propHeight(b) * .7
    : Math.min(b.y - propHeight(b) * .7, Math.max(shape.y + 3, y - handHeight))
  const handY = Math.max(lowGrip, Math.min(shape.y + shape.h - 5, y - handHeight))
  const palm = (height: number) => {
    for (let i = 0; i < points.length; i++) {
      const a = points[i], c = points[(i + 1) % points.length], dx = c[0] - a[0], dy = c[1] - a[1]
      if (dy * direction >= 0 || height < Math.min(a[1], c[1]) || height > Math.max(a[1], c[1])) continue
      const length = Math.hypot(dx, dy)
      return { point: { x: a[0] + (height - a[1]) * dx / dy, y: height, nx: dy / length, ny: -dx / length }, a, c }
    }
    return null
  }
  const face = palm(handY)
  if (!face) return null
  let front = face.point, back = palm(handY - 3)?.point
  if (!back) return null
  if (Math.hypot(front.x - back.x, front.y - back.y) > 19) {
    // A higher hand must not select the distant end of a nearly flat top.
    // Lower the pair just enough to share the near face. Nearby contacts
    // around a tumbling corner retain their continuous, independent heights.
    const { a, c } = face, dx = c[0] - a[0], dy = c[1] - a[1], top = Math.min(a[1], c[1])
    if (Math.abs(dy) < 3 || Math.hypot(dx, dy) * 3 > 19 * Math.abs(dy)) return null
    const height = Math.max(top + 3, handY)
    const at = (y: number): PushPalm => ({ ...face.point, x: a[0] + (y - a[1]) * dx / dy, y })
    front = at(height); back = at(height - 3)
  }
  const gap = (front.x - x) * direction
  return gap >= 6 && gap <= maxGap ? { wallX: front.x, slope: front.y === y - handHeight ? -front.ny / front.nx : 0,
    height: y - front.y, palms: [front, back] } : null
}

/** Only the contacting edge/corner loads a plate, including a tilted box. */
export function propLoadsPlate(b: Prop, left: number, y: number, width: number, ceiling = false, accepts?: SupportTest) {
  // Under weight a plate counts a prop resting on it. Without weight nothing rests, so contact presses it, as it does a
  // wall plate: a prop held or drifted against its face.
  if (!b.grounded && !(b.gravity !== undefined && Math.abs(b.gravity) < WEIGHTLESS_PULL)) return false
  if (b.kind === 'ball') return Math.abs(b.y - (ceiling ? b.size : 0) - y) < 2 && b.x > left + 2 && b.x < left + width - 2
    && (!accepts || accepts(b.x, b.x, ceiling))
  const shape = boxShape(b)
  let lo = shape.x, hi = shape.x + shape.w
  if (shape.polygon) {
    lo = Infinity; hi = -Infinity
    for (const [px, py] of shape.polygon) if (Math.abs(shape.y + py - y) < 2) {
      lo = Math.min(lo, shape.x + px); hi = Math.max(hi, shape.x + px)
    }
  } else if (Math.abs(shape.y + (ceiling ? 0 : shape.h) - y) >= 2) return false
  return hi > left + 2 && lo < left + width - 2 && (!accepts || accepts(lo, hi, ceiling))
}
