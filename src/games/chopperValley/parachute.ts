import { chimney, chimneyClearance, chimneyShoulder, overChimney } from './chimney.ts'
import type { BoardingPose } from './crew.ts'
import type { Flight, Point } from './flight.ts'
import { ease } from './gait.ts'
import type { LiveMesh } from './geometry.ts'

type Pilot = Flight['pilot']
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Extraction, line stretch, then the skirt catches air. Use the same
// inflation curve to load the harness and brake the descent.
const fill = (time: number) => ease((time - 0.235) / 0.47)
export const inflation = (p: Pilot) => p.travel.parachute ? fill(p.travel.time) : 0
export const collapseTime = 1.65

// Once the pilot releases the toggles the cloth stays at the landing
// site, even if they run, turn or jump again immediately.
export function canopyPose(p: {
  x: number
  y: number
  z: number
  yaw: number
  vx: number
  vy: number
  travel: { time: number; spin: number; airGap: number }
}) {
  const { time, spin, airGap } = p.travel
  const open = fill(time)
  const flare = open * (1 - ease((airGap - 0.22) / 1.65))
  const turn = Math.tanh(spin * 0.43) * open
  const swing = Math.sin(time * 2.72) * open
  const bank = 0.054 * swing + 0.17 * turn
  const stretch = ease((time - 0.045) / 0.39)
  const catchAir = Math.sin(Math.PI * open)
  const { x, y, z, yaw, vx, vy } = p
  return { x, y, z, yaw, vx, vy, time, open, flare, turn, swing, bank, stretch, catchAir, age: 0 }
}

type Canopy = ReturnType<typeof canopyPose>
function toggle(q: Canopy, side: number): Point {
  const grab = ease((q.time - 0.06) / 0.38)
  const pull = 0.39 * q.flare + 0.23 * Math.max(0, side * q.turn)
  return [0.21 - grab * 0.07, side * (0.49 - 0.15 * grab), 1.21 + 0.59 * grab - pull]
}

export function harnessPose(p: Pilot): BoardingPose {
  const q = canopyPose(p)
  const hang = q.open * (1 - q.flare)
  return {
    hips: 0.96 - 0.09 * hang,
    duck: 0.28 * (1 - q.stretch) - 0.19 * hang - 0.12 * q.catchAir,
    reach: 0,
    roll: q.bank,
    look: 0.28 * q.stretch - 0.55 * q.open,
    hand: (side) => toggle(q, side),
    foot: (side) => ({
      x: 0.08 + 0.31 * hang + 0.14 * q.catchAir + side * (0.08 * q.swing - 0.2 * (1 - q.stretch)),
      y: side * (0.13 + 0.1 * (1 - q.stretch)),
      pitch: -0.36 * hang + 0.32 * (1 - q.stretch),
      yaw: side * 0.14,
      clearance: (0.13 + 0.05 * side * q.swing) * hang + 0.18 * q.catchAir,
    }),
  }
}

// Each inflated gore bulges between its load tapes. The crown comes out
// first, the skirt spreads last, then the suspension takes up the slack.
export function drawParachute(m: LiveMesh, p: Pilot, underground = false) {
  const q = p.travel.releasedCanopy ?? canopyPose(p)
  if (!q.stretch || q.age >= collapseTime) return
  const { time, stretch, open, age, bank } = q
  const previous = m.transform
  const c = Math.cos(q.yaw), s = Math.sin(q.yaw)
  const spill = ease(age / 0.84)
  const gather = ease((age - 0.54) / 0.77)
  const stow = ease((age - 1.18) / (collapseTime - 1.18))
  const drift = (1 - spill) * open * 0.062
  const mouth = underground ? chimney.inside : chimney
  const dx = chimney.x - mouth.x, dy = chimney.y - mouth.y
  const shaft = q.z < chimney.z && overChimney(q.x + dx, q.y + dy)
  m.transform = ([x, y, z]) => {
    const u = q.x + c * x - s * y - q.vx * drift * (z - 1.74)
    const v = q.y + s * x + c * y - q.vy * drift * (z - 1.74)
    const h = q.z + z
    if (!shaft || h >= chimney.z + 1) return [u, v, h]
    // The reserve still brakes a release from the aircraft. Press its
    // skirt in and up against the rock, then let it spill into the gallery.
    const cloth = { x: u + dx, y: v + dy, vx: 0, vy: 0 }
    chimneyClearance(cloth, chimney.floor, .17)
    const load = ease(chimney.z + 1 - h) * ease((h - chimneyShoulder + 2) / 2)
    const a = (cloth.x - dx - u) * load, b = (cloth.y - dy - v) * load
    const seam = Math.max(0, mouth.y + .12 - v - b) * ease(chimney.z + 1 - h)
    return [u + a, v + b + seam, h + .28 * Math.hypot(a, b + seam)]
  }
  const surge = 0.093 * Math.sin(Math.PI * ease((time - 0.54) / 0.39))
  const width = (0.13 * stretch + 2.58 * (open + surge)) * (1 - 0.84 * gather)
  const crown = 1.3 + stretch * (5.84 - 0.45 * open + 0.075 * Math.sin(time * 3.4))
  const lean = -0.31 - 0.48 * Math.sin(stretch * Math.PI) + 0.2 * open
  const point = (i: number, t: number): Point => {
    const a = (i * Math.PI) / 16
    const fold = i % 2
    const arch = 0.087 + t * 1.48
    const billow = fold * open * Math.sin(arch)
    const ripple = Math.sin(3 * a + time * 3.8 + age * 6)
    const radius = width * Math.sin(arch) * (1 + billow * 0.054 + 0.025 * ripple * t)
    const x = radius * Math.cos(a), y = radius * Math.sin(a)
    const depth = stretch * mix(t * 2.77, 1.51 * (1 - Math.cos(arch)), open)
    const z = crown - depth + billow * (0.16 - 0.29 * t ** 5) + 0.053 * ripple * t - y * bank
    // The trailing edge dumps its air first. Let the crown tumble over
    // that edge, with alternating folds settling on the ground.
    const fall = ease((age - 0.21 + 0.05 * x + t * 0.06) / 0.87)
    const cloth = 0.055 + 0.18 * (1 - t) + 0.11 * fold + 0.04 * ripple
    return [
      mix(lean + x, -2.66 + x * 0.64 - (1 - t) * 0.72, spill) * (1 - stow) - 2.8 * stow,
      (y + 0.14 * q.swing + 0.18 * spill * ripple) * (1 - stow),
      mix(z, cloth, fall) * (1 - stow),
    ]
  }
  // A small extractor leads the folded bundle out of the pack, then
  // settles into the crown vent as the main canopy takes over.
  const pilotChute = Math.sin(Math.PI * ease((time - 0.046) / 0.56)) * (1 - spill)
  if (pilotChute > 0.01) {
    const x = lean + Math.sin(time * 11) * 0.13 * pilotChute
    const z = crown + 0.54 * pilotChute
    m.tube([lean, 0, crown], [x, 0, z], 0.015, 0xffedbd, 4)
    m.cone(x, 0, z, 0.31 * pilotChute, 0.09 * pilotChute, 0.18 * pilotChute, 0xffe8b9, 8)
  }
  const release = ease(age / 0.55)
  const tension = ease((time - 0.12) / 0.29)
  const rows = [0, 0.12, 0.33, 0.56, 0.77, 0.91, 0.962, 1]
  const panels = Array.from({ length: 32 }, (_, i) => rows.map(t => point(i, t)))
  for (let i = 0; i < 32; i++) {
    const a = panels[i], b = panels[(i + 1) % 32]
    const orange = i % 8 < 4
    for (let j = 1; j < rows.length; j++) {
      const color = j === 1 || j === 7 ? 0x293f4c : j === 6 ? 0xffb528
        : orange ? (i % 2 ? 0xf45119 : 0xff7021) : (i % 2 ? 0xffe3aa : 0xfff3cf)
      m.quad(a[j - 1], a[j], b[j], b[j - 1], color)
    }
    if (i % 2 || gather > 0.999) continue
    const side = i < 16 ? 1 : -1
    const hand = toggle(q, side)
    const hem = a[a.length - 1]
    const base: Point = [
      mix(mix(-0.29, hand[0], tension), -1.04, release),
      side * mix(0.13, 0.34, tension),
      mix(mix(1.33, hand[2], tension), 0.07, release),
    ]
    const junction: Point = [
      base[0] - 0.055 * tension, base[1] + 0.077 * side * tension,
      Math.max(0.046, mix(base[2], crown - 1.51 * stretch, 0.15) - spill * 0.72),
    ]
    for (let k = 0; k < 3; k++) {
      base[k] = mix(base[k], hem[k], gather)
      junction[k] = mix(junction[k], hem[k], gather)
    }
    if (i % 16 === 0) m.tube(base, junction, 0.034, 0x343e40, 5)
    m.tube(junction, hem, 0.018, 0xffedbd, 4)
  }
  m.transform = previous
}
