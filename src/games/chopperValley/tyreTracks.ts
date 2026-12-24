import { chassis } from './driving.ts'
import type { Flight } from './flight.ts'
import { ease } from './gait.ts'
import type { Mesh } from './geometry.ts'
import { streamBed, streetGround } from './valley.ts'
import { waterLevel } from './lake.ts'
import type { View } from './view.ts'
import { inFrame } from './visibility.ts'

type Contact = { x: number; y: number; z: number }
type Pair = { left: Contact; right: Contact; time: number; strength: number; color: number; linked: boolean }
type Puff = Contact & { start: number; intensity: number; smoke: boolean; kick?: Contact }
type Spray = Contact & { start: number; angle: number; strength: number; seed: number }

const capacity = 800
const lifetime = 32
export const tyreTracks = () => ({
  marks: [] as Pair[],
  puffs: [] as Puff[],
  spray: [] as Spray[],
  lastSpray: -1,
  skid: 0,
  lastPuff: -1,
})

// Sample only during a dip. Each wet tyre pushes a short crest ahead of
// it on entry, then flicks water out to the side as the tread spins.
function displaceWater(d: Flight['truck'], time: number, pace: number, spin: number) {
  const t = d.tracks
  if (time - t.lastSpray < .105 || (pace < .16 && spin < .06)) return
  const { front, rear, halfTrack } = chassis.pickup
  const entry = time - t.lastSpray > .44
  const rush = ease(pace / (entry ? 1.7 : 2.7))
  for (const x of [front, -rear]) for (const side of [-1, 1]) {
    const u = d.x + x * d.c - side * halfTrack * d.s
    const v = d.y + x * d.s + side * halfTrack * d.c
    const z = waterLevel(u, v)
    if (streetGround(u, v) > z || streamBed(u, v, false) >= z) continue
    const seed = 17 * time + 3 * x + side
    const strength = Math.min(1, .14 + .94 * rush + .41 * spin) * (.91 + .09 * Math.sin(seed))
    const lead = Math.sign(d.speed) * rush * .69 - Math.sign(d.wheelSlip) * spin * .24
    const angle = Math.atan2(d.s, d.c) + side * (Math.PI / 2 - lead + .32 * Math.cos(seed))
    t.spray.push({
      x: u + Math.sign(x) * d.c * .15 - side * d.s * .09,
      y: v + Math.sign(x) * d.s * .15 + side * d.c * .09,
      z, angle, start: time, strength, seed,
    })
    t.lastSpray = time
  }
  while (t.spray.length > 24) t.spray.shift()
}

// A short-lived broken wave, with a few water drops on ballistic arcs.
// Use the swimmer's foam colours. Nothing persists around a parked SUV.
export function drawTyreSpray(m: Mesh, f: Flight) {
  for (const p of f.truck.tracks.spray) {
    const t = f.time - p.start
    const age = t / .61
    if (age >= 1) continue
    const c = Math.cos(p.angle), s = Math.sin(p.angle)
    const r = .16 + (.28 + p.strength * .78) * age * (2 - age)
    const crest = .16 * p.strength * (1 - age)
    const point = (u: number, v: number, h: number, color = 0xcdeee6) =>
      m.write(p.x + c * u - s * v, p.y + s * u + c * v, p.z + .023 + h, color, 12)
    for (let i = -1; i <= 1; i++) {
      const size = .83 + .17 * Math.cos(p.seed + i * 2.2)
      const x = r * (1 - .13 * i * i), y = i * (.13 + .22 * r)
      const w = (.19 + .14 * r) * size * (1 - age)
      point(x - w, y - w, 0, 0x8accc8)
      point(x, y + w, 0)
      point(x + crest, y, crest * size)
      const height = t * ((1.08 + 2.74 * p.strength) * size - 5.55 * t)
      if (height <= .02) continue
      const tip = .17 + t * (1.43 + p.strength) * size
      const a = .052 * p.strength * size
      // The base of the fan falls first, leaving its tip in the air.
      if (t < .3) {
        point(x - w, y - w, crest * .4, 0x94d2cc)
        point(x, y + w * .5, 0)
        point(tip, y + a, height * (1 - t / .3))
      }
      point(tip - a, y - a, height)
      point(tip + a, y + 1.35 * a, height - a)
      point(tip, y, height + 2.2 * a)
    }
  }
}

// Sample the rear contact patches after collision resolution. Measure
// slip across the rear axle, where yaw adds to the chassis' sideways speed.
export function trackTyres(d: Flight['truck'], time: number, yawRate: number) {
  const t = d.tracks
  const { rear, halfTrack } = chassis.pickup
  const pace = Math.hypot(d.speed, d.slide)
  const slip = Math.abs(d.slide - rear * yawRate)
  const skid = Math.abs(d.slide) > 0.7 ? ease((slip - 1.8) / 7) * ease((pace - 3) / 5) : 0
  const hard = d.paved || d.deck
  const spinning = ease((Math.abs(d.wheelSlip) - 1) / 6)
  if (d.depth) displaceWater(d, time, pace, spinning)
  const dust = hard || d.depth ? 0 : Math.max(
    (1 - d.grass) * ease((pace - 3) / 12) * (d.braking ? 1 : 0.62 + d.power * 0.38),
    .8 * spinning,
  )
  const emit = (dust || skid) && time - t.lastPuff >= (skid ? 0.03 : 0.075)
  const sliding = t.skid > 0
  t.skid = skid
  if (!emit && !skid) return

  function contact(side: number): Contact {
    const x = d.x - rear * d.c - side * halfTrack * d.s
    const y = d.y - rear * d.s + side * halfTrack * d.c
    return { x, y, z: streetGround(x, y, 0.32) }
  }
  const left = contact(-1), right = contact(1)
  if (emit) {
    t.lastPuff = time
    for (const wheel of [left, right]) {
      if (dust) {
        let kick: Contact | undefined
        if (spinning) {
          const side = wheel === left ? -1 : 1
          const along = -Math.sign(d.wheelSlip) * spinning * (1.22 + .39 * Math.sin(time * 17 + side))
          const across = side * spinning * (.43 + .21 * Math.cos(time * 11.3))
          kick = { x: along * d.c - across * d.s, y: along * d.s + across * d.c, z: along * d.slope + across * d.grade }
        }
        t.puffs.push({ ...wheel, start: time, intensity: dust, smoke: false, kick })
      }
      if (skid) t.puffs.push({ ...wheel, start: time, intensity: skid * (hard ? 1 : 0.58), smoke: true })
    }
    while (t.puffs.length > 144) t.puffs.shift()
  }
  if (!skid) return
  const last = t.marks.at(-1)
  const span = last ? Math.hypot(left.x - last.left.x, left.y - last.left.y) : Infinity
  const linked = sliding && !!last && time - last.time < 0.2 && span < 2
  if (linked && span < 0.24) return
  const color = hard ? 0x1b1c21 : d.grass > 0.5 ? 0x584628 : 0x59381e
  const strength = skid * (hard ? 0.68 : 0.53)
  if (t.marks.length === capacity) t.marks.shift()
  t.marks.push({ left, right, time, strength, color, linked })
}

const edges = [-1, -0.6, 0.6, 1]
// Share the ends of adjacent strips so even a tight donut is continuous.
// Draw in the translucent pass, after the road paint and before the smoke.
export function drawTracks(m: Mesh, f: Flight, v: View) {
  const marks = f.truck.tracks.marks
  if (marks.length < 2 || v.zoom < 2 || f.time - marks[marks.length - 1].time >= lifetime) return
  const point = (p: Contact, x: number, y: number, u: number, strength: number, color: number) =>
    m.write(p.x + u * x, p.y + u * y, p.z + 0.04, color, 7 + (Math.abs(u) < 1 ? strength : 0))
  for (const side of ['left', 'right'] as const) {
    let ux = 0, uy = 0, alpha = 0
    for (let i = 1; i < marks.length; i++) {
      const mark = marks[i], b = mark[side], a = marks[i - 1][side]
      const age = f.time - mark.time
      if (!mark.linked || age >= lifetime || !inFrame(v, b.x, b.y, b.z, 2)) {
        alpha = 0
        continue
      }
      const dx = b.x - a.x, dy = b.y - a.y
      const width = 0.145 / Math.max(0.01, Math.hypot(dx, dy))
      const vx = -dy * width, vy = dx * width
      if (!alpha) {
        ux = vx
        uy = vy
      }
      const opacity = mark.strength * ease((lifetime - age) / 6) * ease((capacity - marks.length + i) / 42)
      // Material 7 carries opacity in its fractional part. Let each
      // shoulder feather out over the outer few centimetres of tread.
      for (let j = 1; j < edges.length; j++) {
        const u = edges[j - 1], w = edges[j]
        point(a, ux, uy, u, alpha, mark.color)
        point(b, vx, vy, u, opacity, mark.color)
        point(b, vx, vy, w, opacity, mark.color)
        point(b, vx, vy, w, opacity, mark.color)
        point(a, ux, uy, w, alpha, mark.color)
        point(a, ux, uy, u, alpha, mark.color)
      }
      ux = vx
      uy = vy
      alpha = opacity
    }
  }
}
