/**
 * Splashes for the 3D renderer: water thrown up through the room's depth rather than drawn on the play plane.
 * Today's splash (impactRender.ts drawSplashes) is two lobes and a spray of squares in the side view; seen in the
 * room it was a cut-out standing on the water. Here the same entry, at the same strength and size, is matter in the
 * air (space.ts MATTER_SELF): a crown, a sheet ringed round the entry that flares up and out and falls back, its
 * near part in front of the body that went in and its far part behind it; on a hard entry a jet that rises from the
 * middle once the crown falls; foam and a ring spreading out on the water's top; and drops thrown out every way,
 * through the depth as well as across. Form before light (palette3d.ts): every face takes a value from the way it
 * faces, tops a step lighter, ends a step darker, the inside of the crown darker still, and the room lights it as it
 * lights dust, in no shadow. The splash keeps today's timing and reach (worldEffects.ts), so what the sound, the
 * tests and the Canvas renderer say about a splash holds here.
 */
import type { MeshBuilder, Vec3 } from './meshes.ts'
import { CUT_Z, MATTER_SELF, WALL_Z } from './space.ts'
import { lighten } from './palette3d.ts'
import { SPLASH_COLOR } from '../impactRender.ts'
import { TUNING } from '../movementTuning.ts'
import { splashDropSpeed, splashOnset, splashScale, worldEffectLife, worldEffects } from '../worldEffects.ts'
import type { WorldEffect } from '../worldEffects.ts'

/** The water's top where a splash is: its height at x (waves and all) and the open span it lies along. */
export interface SplashSurface { y: (x: number) => number; left: number; right: number }
interface Run { activeTime: number; waterEffectsEnabled?: boolean; waterSurface?: { enabled: boolean } }

/** The sheet low down, where it is still solid water: today's spray colour. */
const SHEET = SPLASH_COLOR
/** The crown's rim and the jet's top, torn into spray and full of air: paler. */
const RIM = '#cfe8f5'
/** Drops: between the two. */
const DROP = '#a9d6ef'
/** Foam and the ring on the water's top. */
const FOAM = '#eef8fc'
/** How far through the depth the splash reaches, either side of the entry: the pool's front is the cut, 42 in front. */
const DEPTH_REACH = 36
/** Depth is drawn at this fraction of the width: a crown as round in depth as across stood out past the cut. */
const DEPTH_SQUASH = .7
/** Today's lobes' rise and fall (impactRender.ts LOBE_LIFE): the crown keeps it. */
const LOBE_LIFE = .45
const SEGMENTS = 32
/** The rings up the crown's sheet, from the water to the rim: its colour and clearness change smoothly up it. */
const RINGS = [0, .12, .24, .36, .48, .58, .67, .75, .82, .88, .94, 1] as const

const random = (seed: number) => {
  seed = Math.imul(seed ^ seed >>> 16, 0x21f0aaad)
  seed = Math.imul(seed ^ seed >>> 15, 0x735a2d97)
  return ((seed ^ seed >>> 15) >>> 0) / 4294967296
}
/** The same scatter as today's, so a splash is the same splash however often it is drawn. */
const effectSeed = (e: WorldEffect) => Math.imul(Math.round(e.x * 4), 73856093) ^ Math.imul(Math.round(e.y * 4), 19349663) ^ Math.imul(Math.round(e.time * 240), 83492791)

/** Too faint to show once the alpha is quantised (`tone`): not built. */
const faint = (alpha: number) => Math.round(Math.min(1, alpha) * 32) === 0
const tones = new Map<string, string>()
/**
 * A face's colour: `body` lifted or lowered by the way the face turns (a top a step lighter, an end a step darker,
 * an underside or the crown's inside darker still), at `alpha`. Steps and alpha are quantised, so the colours a
 * splash uses are few and the mesh builder's colour cache stays small.
 */
function tone(body: string, n: Vec3, alpha: number, soft = 1) {
  const step = Math.round(soft * (n[2] > .35 ? -10 : 12 * Math.max(0, -n[1]) - 16 * Math.max(0, n[1]) - 8 * Math.abs(n[0])))
  const a = Math.round(Math.min(1, alpha) * 32) / 32, key = `${body}:${step}:${a}`
  let value = tones.get(key)
  if (!value) {
    const hex = step ? lighten(body, step) : body
    value = `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`
    tones.set(key, value)
  }
  return value
}

const mixes = new Map<string, string>()
/** `a` to `b` by `t`, in sRGB, quantised to eighths. */
function mixHex(a: string, b: string, t: number) {
  const q = Math.round(Math.max(0, Math.min(1, t)) * 8) / 8, key = `${a}${b}${q}`
  let value = mixes.get(key)
  if (!value) {
    value = '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - q) + parseInt(b.slice(i, i + 2), 16) * q).toString(16).padStart(2, '0')).join('')
    mixes.set(key, value)
  }
  return value
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
/** A face's normal, turned to point away from `inside`. */
function outward(a: Vec3, b: Vec3, c: Vec3, inside: Vec3): Vec3 {
  const n = unit(cross(sub(b, a), sub(c, a))), m = [(a[0] + b[0] + c[0]) / 3 - inside[0], (a[1] + b[1] + c[1]) / 3 - inside[1], (a[2] + b[2] + c[2]) / 3 - inside[2]]
  return n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0 ? [-n[0], -n[1], -n[2]] : n
}
const depthOf = (z: number) => Math.max(CUT_Z + 2, Math.min(WALL_Z - 2, z))
/** A point `r` out from the entry at angle `a`, squashed in depth and held inside the room. */
const around = (x: number, r: number, a: number) => [x + Math.cos(a) * r, depthOf(Math.max(-DEPTH_REACH, Math.min(DEPTH_REACH, Math.sin(a) * r * DEPTH_SQUASH)))] as const

/**
 * A drop: a small bead (a six-sided bipyramid) drawn out along the way it is going, its faces valued by the way they
 * face, so it has a lit top and a darker underside and reads as a bead of water rather than a square.
 */
function drop(m: MeshBuilder, c: Vec3, v: Vec3, r: number, alpha: number) {
  if (faint(alpha)) return
  const speed = Math.hypot(v[0], v[1], v[2]), u: Vec3 = speed > 1 ? [v[0] / speed, v[1] / speed, v[2] / speed] : [0, -1, 0]
  const along = r * (1 + Math.min(.9, speed / 600))
  const w1 = unit(cross(u, Math.abs(u[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), w2 = cross(u, w1)
  const head: Vec3 = [c[0] + u[0] * along, c[1] + u[1] * along, c[2] + u[2] * along]
  const tail: Vec3 = [c[0] - u[0] * along * .7, c[1] - u[1] * along * .7, c[2] - u[2] * along * .7]
  // Six round its waist, so a drop is round enough at the size it is seen.
  const ring = Array.from({ length: 6 }, (_, i): Vec3 => {
    const a = i / 6 * Math.PI * 2, cw = Math.cos(a) * r, sw = Math.sin(a) * r
    return [c[0] + w1[0] * cw + w2[0] * sw, c[1] + w1[1] * cw + w2[1] * sw, c[2] + w1[2] * cw + w2[2] * sw]
  })
  for (let i = 0; i < 6; i++) {
    const a = ring[i], b = ring[(i + 1) % 6]
    for (const tip of [head, tail]) {
      const n = outward(tip, a, b, c)
      m.triangle(tip, a, b, n, tone(DROP, n, alpha, .5), MATTER_SELF)
    }
  }
}

/** A band of quads between two rings of points round the entry, valued face by face. */
function band(m: MeshBuilder, lower: readonly Vec3[], upper: readonly Vec3[], centre: Vec3, body: string, alpha: number) {
  if (faint(alpha)) return
  for (let k = 0; k < lower.length; k++) {
    const j = (k + 1) % lower.length, a = lower[k], b = lower[j], c = upper[j], d = upper[k]
    // The crown's outside faces away from its axis: its inside faces toward it, which `tone` darkens when it is
    // turned away from the eye (the far half, seen from within).
    const axis: Vec3 = [centre[0], (a[1] + c[1]) / 2, centre[2]], n = outward(a, b, c, axis)
    m.quad(a, b, c, d, n, tone(body, n, alpha), MATTER_SELF)
  }
}

/** How far round from angle `b` angle `a` is, either way: 0 to pi. */
const apart = (a: number, b: number) => { const d = Math.abs(a - b) % (Math.PI * 2); return d > Math.PI ? Math.PI * 2 - d : d }

function crown(m: MeshBuilder, e: WorldEffect, age: number, seed: number, surface: SplashSurface) {
  const s = e.strength, scale = splashScale(e.size), onset = splashOnset(s)
  // Today's lobes' life and reach outward; a little lower, since a ring of sheet reads bigger than two blades.
  const peak = (8 + 20 * s) * onset * .85, life = LOBE_LIFE * Math.sqrt(Math.max(1, peak / .85 / 28))
  if (age >= life) return
  // It leaps up, then sinks back more slowly, clearing as it goes: standing at its height it read as a vase.
  const p = age / life, rise = p < .28 ? Math.sin(Math.PI / 2 * p / .28) : Math.cos(Math.PI / 2 * Math.min(1, (p - .28) / .6))
  const height = peak * scale * rise
  if (height < .5) return
  // A wall round the hole the body made, a little wider than the body, flaring out toward the rim. Falling back, the
  // rim closes in over the hole as a crown's does.
  const base = (7 + 3 * Math.min(s, 2) + 5 * p) * scale, flare = (4 + 8 * s) * onset * scale * (.6 + .6 * p)
  const close = 1 - .4 * Math.max(0, (p - .45) / .55) ** 2
  // Clear water, not glass: a hop in barely shows, and the sheet clears as it falls.
  const alpha = .6 * Math.min(1, .45 + .55 * s) * (1 - Math.min(1, Math.max(0, (p - .25) / .6)) ** 1.3)
  const y0 = surface.y(e.x), centre: Vec3 = [e.x, y0, 0], turn = random(seed + 7) * Math.PI * 2
  // The rim tears into points, some tall, some barely there, unevenly round it.
  const points = Array.from({ length: 7 + Math.round(3 * Math.min(s, 2)) }, (_, i) => {
    const r = seed ^ Math.imul(i + 11, 3266489917)
    return { at: turn + (i + .7 * (random(r) - .5)) / (7 + Math.round(3 * Math.min(s, 2))) * Math.PI * 2, tall: .08 + .32 * random(r + 1) ** 1.5, width: .22 + .14 * random(r + 2) }
  })
  const rim = (a: number) => {
    let lift = 0
    for (const point of points) lift = Math.max(lift, point.tall * Math.max(0, 1 - apart(a, point.at) / point.width) ** 1.6)
    return .9 + lift
  }
  // The wall's wobble changes slowly round it, so the sheet is one sheet, not facets.
  const wobble = (a: number) => 1 + .05 * Math.sin(a * 3 + turn) + .04 * Math.sin(a * 5 - 2 * turn)
  const rings = RINGS.map(t => Array.from({ length: SEGMENTS }, (_, k): Vec3 => {
    const a = k / SEGMENTS * Math.PI * 2 + turn
    const reach = (base + flare * t * t) * wobble(a) * (t > .5 ? close : 1)
    const [x, z] = around(e.x, reach, a)
    // Standing on the water's top under each point, so the sheet rides the swell rather than cutting into it.
    return [x, surface.y(x) - height * t * (t > .99 ? rim(a) : 1), z]
  }))
  for (let i = 0; i + 1 < rings.length; i++) {
    const t = (RINGS[i] + RINGS[i + 1]) / 2
    // A thin sheet low down, nearly clear, so its near and far sides over each other do not make a solid cup; it
    // thickens toward the rim, torn and full of air, paler and more opaque.
    band(m, rings[i], rings[i + 1], centre, mixHex(SHEET, RIM, .3 + .8 * t), alpha * (.3 + .7 * t ** 1.5))
  }
  // Beads on the tallest points, as a crown throws them, once it has risen.
  if (p > .15) for (const [i, point] of points.entries()) {
    if (point.tall < .2) continue
    const a = point.at, reach = (base + flare) * wobble(a) * close, [x, z] = around(e.x, reach * 1.02, a)
    const r = seed ^ Math.imul(i + 31, 2246822519)
    drop(m, [x, y0 - height * rim(a) - (1.2 + 2.5 * p) * scale, z], [0, -1, 0], (.8 + .5 * random(r)) * scale, Math.min(1, alpha * 1.4))
  }
}

/** On a hard entry, the column the water throws up from the middle once the crown falls (a Worthington jet). */
function jet(m: MeshBuilder, e: WorldEffect, age: number, life: number, surface: SplashSurface) {
  const s = e.strength
  if (s <= 1) return
  const scale = splashScale(e.size), peak = (8 + 20 * s) * splashOnset(s), crownLife = LOBE_LIFE * Math.sqrt(Math.max(1, peak / 28))
  const start = .72 * crownLife, span = Math.min(.42, life - start - .02), q = (age - start) / span
  if (q <= 0 || q >= 1) return
  const height = Math.min(1, s - 1) * (16 + 14 * Math.min(s, 3)) * scale * Math.sin(Math.PI * q ** .8)
  if (height < 1) return
  const alpha = .55 * Math.min(1, (1 - q) / .35), y0 = surface.y(e.x), sides = 8
  const ring = (r: number, up: number) => Array.from({ length: sides }, (_, k): Vec3 => {
    const a = k / sides * Math.PI * 2, x = e.x + Math.cos(a) * r
    return [x, Math.min(surface.y(x), y0) - up, Math.sin(a) * r]
  })
  const foot = ring(4.5 * scale, 0), waist = ring(2.4 * scale, height * .55), neck = ring(1.5 * scale, height)
  band(m, foot, waist, [e.x, y0, 0], mixHex(SHEET, RIM, .5), alpha * .6)
  band(m, waist, neck, [e.x, y0, 0], RIM, alpha)
  drop(m, [e.x, y0 - height - 1.5 * scale, 0], [0, -1, 0], 2.2 * scale, alpha)
}

/** A flat ring round the entry on the water's top, following its waves: `inner` to `outer` out from the entry. */
function ring(m: MeshBuilder, e: WorldEffect, surface: SplashSurface, inner: number, outer: number, body: string, alpha: number) {
  if (faint(alpha)) return
  const sides = 36, color = tone(body, [0, -1, 0], alpha), lift = .3
  const at = (r: number, a: number): Vec3 => {
    const [x, z] = around(e.x, r, a), cx = Math.max(surface.left, Math.min(surface.right, x))
    return [cx, surface.y(cx) - lift, z]
  }
  for (let k = 0; k < sides; k++) {
    const a0 = k / sides * Math.PI * 2, a1 = (k + 1) / sides * Math.PI * 2
    if (inner <= 0) { m.triangle([e.x, surface.y(e.x) - lift, 0], at(outer, a0), at(outer, a1), [0, -1, 0], color, MATTER_SELF); continue }
    m.quad(at(inner, a0), at(inner, a1), at(outer, a1), at(outer, a0), [0, -1, 0], color, MATTER_SELF)
  }
}

function spread(m: MeshBuilder, e: WorldEffect, age: number, life: number, surface: SplashSurface) {
  const s = e.strength, scale = splashScale(e.size), onset = splashOnset(s), base = (4 + 3 * Math.min(s, 2)) * scale
  // Foam where the body went in: it opens to the crown's foot and clears.
  const foam = age / .4
  if (foam < 1) ring(m, e, surface, 0, base * (.7 + .8 * foam), FOAM, .55 * onset * (1 - foam) ** 1.5)
  // Two rings run out across the water's top, slowing as they go.
  for (const [delay, strength] of [[0, .5], [.12, .3]] as const) {
    const t = age - delay
    if (t <= 0) continue
    const q = t / (life - delay), r = base + (24 + 40 * Math.min(s, 2)) * scale * (1 - (1 - q) ** 2), width = (1.5 + 1.5 * Math.min(s, 1.5)) * scale * (1 - .5 * q)
    ring(m, e, surface, Math.max(.5, r - width / 2), r + width / 2, FOAM, strength * onset * (1 - q) ** 1.5 * Math.min(1, t / .05))
  }
}

function drops(m: MeshBuilder, e: WorldEffect, age: number, life: number, seed: number, surface: SplashSurface) {
  const s = e.strength, scale = splashScale(e.size), onset = splashOnset(s), fastest = splashDropSpeed(s, e.size)
  // Thrown every way round the entry, half as many again as today's two sides throw, so as many go across.
  const count = Math.round((6 + 4 * s + Math.max(0, s - 1)) * onset * 1.5), alpha = .9 * (1 - (age / life) ** 2)
  for (let i = 0; i < count; i++) {
    const r = seed ^ Math.imul(i + 1, 104395301)
    const tilt = (8 + 50 * random(r)) * Math.PI / 180, speed = fastest * (.6 + .4 * random(r + 1))
    // Mostly across, as today's go, but every way round: a drop thrown toward the eye or away rises nearly straight.
    const side = i % 2 ? 0 : Math.PI, a = side + (random(r + 4) - .5) * Math.PI * 1.1
    const out = (2 + 5 * random(r + 2)) * scale + Math.sin(tilt) * speed * age
    const [x, z] = around(e.x, out, a)
    const y = e.y - Math.cos(tilt) * speed * age + TUNING.gravity * age * age / 2
    const size = (.9 + .7 * random(r + 3) * (.5 + Math.min(s, 1.5))) * scale ** .5
    // Gone once any of it is under the water's top.
    if (y + 2 * size > surface.y(x)) continue
    const v: Vec3 = [Math.cos(a) * Math.sin(tilt) * speed, -Math.cos(tilt) * speed + TUNING.gravity * age, Math.sin(a) * Math.sin(tilt) * speed * DEPTH_SQUASH]
    drop(m, [x, y, z], v, size, alpha)
  }
}

/**
 * Every live splash in the run, built into `m` as matter in the air. `surfaceAt` gives the water's top under a
 * splash, or nothing where there is no open water there (then the splash is not built). A run with its water
 * effects reduced builds none, as today's draws none.
 */
export function splashSolids(m: MeshBuilder, run: Run, surfaceAt: (x: number, y: number) => SplashSurface | undefined) {
  if (run.waterEffectsEnabled === false || run.waterSurface?.enabled === false) return
  for (const e of worldEffects(run)) {
    if (e.kind !== 'splash') continue
    const age = run.activeTime - e.time, life = worldEffectLife(e)
    if (age < 0 || age >= life) continue
    const surface = surfaceAt(e.x, e.y) ?? { y: () => e.y, left: -Infinity, right: Infinity }
    const seed = effectSeed(e)
    spread(m, e, age, life, surface)
    crown(m, e, age, seed, surface)
    jet(m, e, age, life, surface)
    drops(m, e, age, life, seed, surface)
  }
}
