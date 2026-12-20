import { chassis } from './driving.ts'
import type { Flight } from './flight.ts'
import { ease } from './gait.ts'
import type { Mesh } from './geometry.ts'
import { streetGround } from './valley.ts'
import type { View } from './view.ts'
import { inFrame } from './visibility.ts'

type Contact = { x: number; y: number; z: number }
type Pair = { left: Contact; right: Contact; time: number; strength: number; color: number; linked: boolean }
type Puff = Contact & { start: number; intensity: number; smoke: boolean }

const capacity = 800
const lifetime = 32
export const tyreTracks = () => ({
  marks: [] as Pair[],
  puffs: [] as Puff[],
  skid: 0,
  lastPuff: -1,
})

// Sample the rear contact patches after collision resolution. Measure
// slip across the rear axle, where yaw adds to the chassis' sideways speed.
export function trackTyres(d: Flight['truck'], time: number, yawRate: number) {
  const t = d.tracks
  const { rear, halfTrack } = chassis.pickup
  const pace = Math.hypot(d.speed, d.slide)
  const slip = Math.abs(d.slide - rear * yawRate)
  const skid = Math.abs(d.slide) > 0.7 ? ease((slip - 1.8) / 7) * ease((pace - 3) / 5) : 0
  const hard = d.paved || d.deck
  const dust = hard ? 0 : (1 - d.grass) * ease((pace - 3) / 12) * (d.braking ? 1 : 0.62 + d.power * 0.38)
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
      if (dust) t.puffs.push({ ...wheel, start: time, intensity: dust, smoke: false })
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
