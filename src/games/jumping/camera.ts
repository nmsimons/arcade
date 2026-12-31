import { TUNING } from './model.ts'
import type { Player } from './model.ts'
import { levelHeight } from './level.ts'
import type { JumpLevel } from './level.ts'
import { playerTurnAngle } from './ropeGravity.ts'
import { landingDustStrength } from './worldEffects.ts'
export const LEVEL_BOTTOM_PADDING = 32

function verticalCamera(height: number, zoom: number, center: number, roomHeight: number) {
  const viewHeight = height / zoom, padding = LEVEL_BOTTOM_PADDING / zoom
  // Fit short rooms in the middle, and keep both enclosing contacts readable
  // in taller rooms. The two policies meet at the same position on resize.
  return roomHeight + padding * 2 <= viewHeight ? (roomHeight - viewHeight) / 2
    : Math.max(-padding, Math.min(center - viewHeight / 2, roomHeight + padding - viewHeight))
}

/**
 * How much closer the play camera sits than the room-fitting framing below: enough to show the robot and the art
 * (about 70 CSS pixels for the standing robot in a MacBook-sized window), at the cost of seeing less of a route at
 * once. Chosen December 3, 2026 over 1 and 1.4 (docs/jumping-look-plan.md).
 */
export const CAMERA_ZOOM = 1.25
let zoomPreview: number | null = null
/**
 * The play camera's zoom scale: CAMERA_ZOOM, or a trial value for judging another framing, `?zoom=1.4` in the URL
 * or `jumping:zoom` in local storage. Read once per page.
 */
export function cameraZoomPreview() {
  if (zoomPreview !== null) return zoomPreview
  zoomPreview = CAMERA_ZOOM
  if (typeof window === 'undefined') return zoomPreview
  try {
    const value = Number(new URLSearchParams(window.location.search).get('zoom') ?? window.localStorage.getItem('jumping:zoom') ?? CAMERA_ZOOM)
    if (Number.isFinite(value) && value > 0) zoomPreview = Math.max(.5, Math.min(2.5, value))
  } catch { /* storage unavailable: the default framing */ }
  return zoomPreview
}

/** The play camera's zoom, in CSS pixels per world unit, for a `width` by `height` view of `level`. */
export function playCameraZoom(width: number, height: number, level: Pick<JumpLevel, 'width'>) {
  return Math.max(.6, Math.min(1.3, height / 850, width / Math.min(1800, level.width + 80)) * cameraZoomPreview())
}

function normalZoom(width: number, height: number, level: JumpLevel, challenge: boolean) {
  return challenge ? playCameraZoom(width, height, level) : Math.max(.45, Math.min(1.6, height / 760))
}

// Fit the room with the same margins as the follow camera. For large levels
// limit the pullback to 2x and keep the standing robot at least 25 CSS px tall.
function surveyZoom(width: number, height: number, level: JumpLevel, normal: number) {
  const fit = Math.min(width / (level.width + 80), (height - 2 * LEVEL_BOTTOM_PADDING) / levelHeight(level))
  return Math.min(normal, Math.max(.41, normal / 2, fit))
}

/** Shared by the original and lit renderers so lighting never changes framing. */
export function gameCamera(width: number, height: number, p: Player, level: JumpLevel, challenge: boolean, lookAhead = 0, verticalLook = 0,
  zoom = normalZoom(width, height, level, challenge)) {
  const y = p.y + ((p.waterCamera?.y ?? p.y) - p.y) * (p.waterCamera?.amount ?? 0)
  const angle = playerTurnAngle(p), radius = TUNING.height / 2 * (p.inverted ? -1 : 1)
  // Follow occupied body space through a turn. The foot-root changes meaning
  // at inversion; treating it as upright until then makes the view jump a body height.
  const centerX = p.x + Math.sin(angle) * radius, center = y - Math.cos(angle) * radius
  const vertical = (zoom: number) => {
    const roomHeight = levelHeight(level), base = verticalCamera(height, zoom, center, roomHeight), viewHeight = height / zoom
    if (!verticalLook || roomHeight + LEVEL_BOTTOM_PADDING * 2 / zoom <= viewHeight) return base
    const margin = 12 / zoom, extent = Math.abs(Math.cos(angle) * radius) + Math.abs(Math.sin(angle) * TUNING.width / 2)
    const low = Math.max(-LEVEL_BOTTOM_PADDING / zoom, center + extent - viewHeight + margin)
    const high = Math.min(roomHeight + LEVEL_BOTTOM_PADDING / zoom - viewHeight, center - extent - margin)
    return Math.max(low, Math.min(high, base + verticalLook))
  }
  if (!challenge) {
    return { zoom, x: centerX - width / zoom / 2,
      y: vertical(zoom) }
  }
  // At .42 the entire standing figure is only 26 CSS pixels high. A .6 floor
  // keeps its hands/feet legible on phones while retaining more approach view
  // than .65; normal desktop scales remain governed by the room and viewport.
  // CAMERA_ZOOM brings a desktop view closer; a phone held at the .6 floor keeps all the route it can show.
  const half = width / zoom / 2
  const leadLimit = Math.max(0, half - 72)
  const ahead = Math.max(-leadLimit, Math.min(leadLimit, lookAhead))
  // A level that ends outdoors at its right (walking off, or the bus driving away over the hill) keeps its edge out of
  // view: past it is no more landscape.
  // The bus's stop stops a little short of the edge: the 3D room's back, farther than the play plane, shows about 1.3% of
  // the view's half width more, where the ground runs on past the edge without its grass.
  const walkOff = level.goal?.kind === 'walk-off', bus = level.goal?.kind === 'bus'
  const cameraX = level.width < half * 2 - 80 ? walkOff ? level.width - half : level.width / 2
    : Math.max(half - 40, Math.min(level.width - half + (walkOff ? 0 : bus ? -half * .02 : 40), centerX + ahead))
  return { zoom, x: cameraX - half, y: vertical(zoom) }
}

/** Seconds a hard landing's settle takes to ease out, and its size in screen pixels at the softest and hardest landing. */
export const LANDING_SETTLE_SECONDS = .18
export const LANDING_SETTLE_PIXELS = [3, 5] as const
let reducedMotion: MediaQueryList | null | undefined
/** Whether the player asked for less motion; read live, so changing the setting applies at once. */
function prefersReducedMotion() {
  if (reducedMotion === undefined) reducedMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
  return reducedMotion?.matches ?? false
}

/** Presentation state belongs to the view, so sampling a camera never changes
 * the player or advances the motor. Both renderers can use the returned view. */
export class GameCamera {
  private player?: Player
  private level?: JumpLevel
  private lookAhead = 0
  private verticalLook = 0
  private survey = 0
  // Retain WebGL geometry at the ordinary view scale throughout a pull.
  restZoom = 1
  /** A hard landing nudges the view along the fall for a moment, in screen pixels, then eases back. */
  private settle = { pixels: 0, age: LANDING_SETTLE_SECONDS, airborne: false, fall: 0 }

  view(width: number, height: number, p: Player, level: JumpLevel, challenge: boolean, dt = 0, pressure = 0, touchControls = false) {
    if (p !== this.player || level !== this.level) {
      this.player = p; this.level = level; this.lookAhead = 0; this.verticalLook = 0; this.survey = 0
      this.settle = { pixels: 0, age: LANDING_SETTLE_SECONDS, airborne: !p.grounded, fall: 0 }
    }
    if (dt > 0 && this.survey !== pressure) {
      this.survey += (pressure - this.survey) * (1 - Math.exp(-dt / .055))
      if (Math.abs(pressure - this.survey) < .001) this.survey = pressure
    }
    const offset = this.landingSettle(p, Math.max(0, dt))
    const view = this.follow(width, height, p, level, challenge, dt, touchControls)
    // A short room is framed whole and holds still; only a view that follows the robot settles.
    const fixed = levelHeight(level) + LEVEL_BOTTOM_PADDING * 2 / view.zoom <= height / view.zoom
    return offset && !fixed ? { ...view, y: view.y + offset / view.zoom } : view
  }

  /** Reads the landing from the player each drawn frame: the last airborne fall speed, then the first frame on the ground. */
  private landingSettle(p: Player, dt: number) {
    const s = this.settle, up = p.inverted ? -1 : 1
    if (dt > 0) {
      s.age += dt
      if (s.airborne && p.grounded && !p.sliding?.active) {
        const strength = landingDustStrength(s.fall)
        if (strength > 0 && !prefersReducedMotion()) {
          s.pixels = up * (LANDING_SETTLE_PIXELS[0] + (LANDING_SETTLE_PIXELS[1] - LANDING_SETTLE_PIXELS[0]) * strength); s.age = 0
        }
      }
      s.airborne = !p.grounded; s.fall = p.grounded ? 0 : p.vy * up
    }
    if (s.age >= LANDING_SETTLE_SECONDS) return 0
    return s.pixels * (1 - s.age / LANDING_SETTLE_SECONDS) ** 2
  }

  private follow(width: number, height: number, p: Player, level: JumpLevel, challenge: boolean, dt: number, touchControls: boolean) {
    // The original desktop view already covers a full running jump. Add lead
    // only when the visible half-span falls short of that commitment.
    this.restZoom = normalZoom(width, height, level, challenge)
    // At full pull, leave 64 CSS px for Pause and 116 for the action row.
    // Ease the extra clearance in with the zoom, keeping the HUD stationary.
    const top = touchControls ? 64 - LEVEL_BOTTOM_PADDING : 0
    const bottom = touchControls ? 116 - LEVEL_BOTTOM_PADDING : 0
    const wide = this.survey ? surveyZoom(width, height - top - bottom, level, this.restZoom) : this.restZoom
    const zoom = this.restZoom + (wide - this.restZoom) * this.survey
    const lead = challenge ? Math.min(200, Math.max(0, 480 - width / zoom / 2)) : 0
    const speed = Math.max(0, Math.min(1, (Math.abs(p.vx) - TUNING.walkSpeed) / (TUNING.runSpeed - TUNING.walkSpeed)))
    const target = Math.sign(p.vx) * speed * speed * (3 - 2 * speed) * lead
    // Use actual outgoing velocity through turns, then blend the view itself;
    // changing facing or input never flips the camera in a single frame.
    const elapsed = Math.max(0, dt), change = (target - this.lookAhead) * (1 - Math.exp(-elapsed / .12))
    this.lookAhead += Math.max(-800 * elapsed, Math.min(800 * elapsed, change))
    const verticalTarget = (p.crouch - p.anim.look) * (p.inverted ? -1 : 1) * Math.cos(playerTurnAngle(p))
      * Math.min(80, height / zoom * .08)
    this.verticalLook += (verticalTarget - this.verticalLook) * (1 - Math.exp(-elapsed / .16))
    const view = gameCamera(width, height - (top + bottom) * this.survey, p, level, challenge, this.lookAhead, this.verticalLook, zoom)
    view.y -= top * this.survey / zoom
    return view
  }
}
