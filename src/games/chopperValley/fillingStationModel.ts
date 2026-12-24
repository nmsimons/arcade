import { at } from './buildings/axes.ts'
import { air, bin, island, paving, pumpRoof, pumps, fuelHandle, pumpFor } from './fillingStation.ts'
import type { Flight, Point } from './flight.ts'
import { sweep } from './cord.ts'
import { ease } from './gait.ts'
import { panels } from './forms.ts'
import type { Mesh } from './geometry.ts'
import { lettering } from './lettering.ts'

const cream = 0xffe5af,
  red = 0xb93623,
  gold = 0xffb639,
  blue = 0x234654
const steel = 0x626963,
  silver = 0xbcb8a6,
  rubber = 0x252932,
  lamp = 0xffefc8

function concrete(m: Mesh) {
  const { x, y, w, d } = paving
  // Expansion joints between worn slabs. Keep the apron flush with
  // the gravel so a tyre or a boot can cross it from any direction.
  m.material = 3
  m.sheet(x - w, y - d, 0.002, w * 2, d * 2, 0x897d68)
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      m.sheet(
        x - w + (i * w) / 2,
        y - d + (2 * j * d) / 3,
        0.004,
        w / 2 - 0.031,
        (2 * d) / 3 - 0.031,
        [0xb3a48c, 0xb9a88f, 0xb6a78e][(i + j * 2) % 3],
      )
    }
  for (const [u, v, r] of [
    [-0.35, 2.71, 0.39],
    [0.09, 2.59, 0.12],
    [0.21, 2.83, 0.064],
    [3.38, 2.66, 0.21],
    [3.22, 2.44, 0.072],
    [-2.84, -2.28, 0.24],
    [-2.43, -2.19, 0.09],
    [2.9, -2.43, 0.29],
  ]) {
    m.cone(x + u, island.y + v, 0.004, r, r, 0.002, r > 0.25 ? 0x847564 : 0x746658, 7, 0.68)
  }
  for (const side of [-1, 1]) {
    const u = x + side * 5.98
    m.cone(u, y + 0.24, 0.004, 0.321, 0.321, 0.006, steel, 10)
    m.cone(u, y + 0.24, 0.01, 0.255, 0.255, 0.004, 0x898677, 10)
    for (const dx of [-0.154, 0.154]) m.sheet(u + dx - 0.02, y + 0.197, 0.016, 0.04, 0.086, rubber)
    m.sheet(x + 5.18 * side - 0.144, y - 1.27, 0.005, 0.288, 2.54, steel)
    for (let i = 0; i < 14; i++) m.sheet(x + 5.18 * side - 0.111, y - 1.21 + i * 0.18, 0.009, 0.222, 0.081, rubber)
  }
}

function roof(m: Mesh) {
  const { x, width, depth, clearance, posts } = pumpRoof
  const w = width / 2,
    d = depth / 2
  for (const u of posts)
    m.object(() => {
      m.material = 8
      m.cone(u, island.y, island.h, 0.154, 0.141, 0.68, blue, 8)
      m.cone(u, island.y, 0.81, 0.136, 0.121, clearance - 0.81, cream, 8)
      for (const side of [-1, 1])
        m.tube([u, island.y, clearance - 0.65], [u, island.y + side * 1.21, clearance + 0.16], 0.064, blue, 6)
    })
  // One overhead assembly for the foreground fade. Keep the columns
  // and everything at hand height visible when the roof is in the way.
  at(m, x, island.y, clearance, 0, () =>
    m.object(() => {
      m.material = 8
      panels(
        m,
        [
          [-w + 0.14, w - 0.14, d - 0.14, 0.086, 0.45],
          [-w, w, d, 0.179, 0.5],
          [-w, w, d, 0.54, 0.5],
          [-w, w, d, 0.607, 0.5],
          [-w, w, d, 0.693, 0.5],
          [-w + 0.128, w - 0.128, d - 0.128, 0.7, 0.477],
        ],
        [blue, red, gold, cream, 0x6c766f],
      )
      for (let i = -4; i <= 4; i++) m.box(i * 1.06 - 0.022, -d + 0.19, 0.701, 0.044, depth - 0.38, 0.018, 0x929486)
      for (const turn of [0, Math.PI])
        at(m, 0, 0, 0, turn, () => {
          m.material = 8
          m.box(-2.46, -d - 0.033, 0.094, 4.92, 0.054, 0.546, blue)
          for (const u of [-3.17, 3.17]) {
            m.box(u - 0.92, -2.28, 0.036, 1.84, 0.32, 0.05, steel)
            m.material = 40
            m.box(u - 0.86, -2.22, 0, 1.72, 0.2, 0.038, lamp)
          }
          lettering(m, 'DALE MOTORS', 0, -d - 0.044, 0.184, 0.072, cream)
          for (const s of [-1, 1]) m.box(s * 3.5 - 0.874, -d - 0.012, 0.32, 1.748, 0.019, 0.049, cream)
        })
    }),
  )
}

function bowser(m: Mesh, { x, y, label, paint }: (typeof pumps)[number]) {
  at(m, x, y, 0, 0, () =>
    m.object(() => {
      m.material = 8
      panels(
        m,
        [
          [-0.442, 0.442, 0.302, island.h, 0.09],
          [-0.442, 0.442, 0.302, 0.226, 0.09],
          [-0.387, 0.387, 0.249, 0.282, 0.084],
          [-0.387, 0.387, 0.249, 1.03, 0.086],
          [-0.428, 0.428, 0.296, 1.092, 0.082],
          [-0.428, 0.428, 0.296, 1.15, 0.082],
          [-0.428, 0.428, 0.296, 1.794, 0.082],
          [-0.392, 0.392, 0.264, 1.91, 0.081],
          [-0.304, 0.304, 0.224, 1.99, 0.068],
        ],
        [steel, silver, paint, paint, silver, cream, cream, paint],
      )
      for (const turn of [0, Math.PI])
        at(m, 0, 0, 0, turn, () => {
          m.material = 8
          m.box(-0.346, -0.308, 1.598, 0.692, 0.018, 0.183, paint)
          m.box(-0.312, -0.309, 1.218, 0.624, 0.019, 0.328, blue)
          lettering(m, 'LITRES', 0, -0.319, 1.242, 0.015, cream)
          m.material = 40
          lettering(m, label, 0, -0.314, 1.625, 0.026, lamp)
          if (label === 'GAS') {
            for (const side of [-1, 1]) m.box(side * 0.243 - 0.052, -0.315, 1.681, 0.104, 0.011, 0.019, cream)
          }
          m.material = 8
          m.tube([0, -0.242, 0.717], [0, -0.261, 0.717], 0.207, cream, 12)
          lettering(m, 'D', 0, -0.268, 0.592, 0.05, paint)
          for (let i = 0; i < 3; i++) m.box(-0.193, -0.256, 0.329 + i * 0.046, 0.386, 0.016, 0.022, steel)
        })
      m.box(0.413, -0.098, 1.033, 0.056, 0.214, 0.36, rubber)
      m.tube([0.4, -0.153, 1.64], [0.52, -0.153, 1.64], 0.054, steel, 7)
    }),
  )
}

function accessories(m: Mesh) {
  at(m, air.x, air.y, 0, 0, () =>
    m.object(() => {
      m.material = 8
      m.box(-0.19, -0.155, island.h, 0.38, 0.31, 0.751, blue)
      m.box(-0.24, -0.21, 0.867, 0.48, 0.42, 0.504, red)
      for (const s of [-1, 1]) {
        m.tube([0, s * 0.206, 1.18], [0, s * 0.222, 1.18], 0.143, cream, 12)
        m.tube([0, s * 0.227, 1.18], [0.062, s * 0.227, 1.262], 0.012, rubber, 5)
      }
      for (const angle of [0, Math.PI]) at(m, 0, 0, 0, angle, () => lettering(m, 'AIR', 0, -0.216, 0.904, 0.022, cream))
      for (const r of [0.136, 0.177])
        for (let i = 0; i < 10; i++) {
          const t = (i * Math.PI) / 5,
            u = ((i + 1) * Math.PI) / 5
          m.tube(
            [r * Math.sin(t), -0.19, 0.569 + 0.231 * Math.cos(t)],
            [r * Math.sin(u), -0.19, 0.569 + 0.231 * Math.cos(u)],
            0.021,
            rubber,
            5,
          )
        }
    }),
  )
  m.object(() => {
    m.cone(bin.x, bin.y, island.h, 0.223, 0.256, 0.676, 0x42685f, 10)
    m.cone(bin.x, bin.y, 0.806, 0.274, 0.274, 0.089, blue, 10)
    m.cone(bin.x, bin.y, 0.895, 0.273, 0.216, 0.055, steel, 10)
    m.cone(bin.x, bin.y, 0.95, 0.17, 0.17, 0.004, rubber, 10)
  })
}

export function fillingStation(m: Mesh) {
  const material = m.material
  const { x, y, w, d, h } = island
  concrete(m)
  at(m, x, y, 0, 0, () =>
    panels(
      m,
      [
        [-w, w, d, 0.004, 0.27],
        [-w, w, d, h - 0.047, 0.27],
        [-w + 0.05, w - 0.05, d - 0.05, h, 0.26],
      ],
      [0xe4a643, 0xd6bc88],
    ),
  )
  roof(m)
  for (const p of pumps) bowser(m, p)
  accessories(m)
  m.material = material
}

export function pumpHoses(m: Mesh, f: Flight) {
  const place = m.transform,
    material = m.material
  m.transform = (p) => p
  for (const id of ['market', 'tools'] as const) {
    const p = pumpFor(id)
    const a = f.staff.find((a) => a.trip?.fuel === id)
    const tip = fuelHandle(id, a)
    m.material = 8
    const c = Math.cos(tip.yaw),
      s = Math.sin(tip.yaw)
    const end: Point = [tip.x - 0.084 * c, tip.y - 0.084 * s, tip.z - 0.111]
    // The hose hangs in a loop on the bowser, then uncoils around
    // the driver's boots as the nozzle crosses to the rear wing.
    const line: Point[] = []
    const out = Math.max(0, Math.min(1, (end[1] - p.y - 0.344) / 0.92))
    for (let i = 0; i <= 16; i++) {
      const t = i / 16,
        u = 1 - t,
        bend = Math.sin(t * Math.PI)
      const y = (p.y - 0.153) * u + end[1] * t - 0.135 * Math.sin(2 * Math.PI * t)
      // Keep the first bend outside the casing until the line has
      // cleared the return lip. Then let it fall beside the right foot.
      const free = ease((y - p.y - 0.32) / 0.45)
      line.push([
        (p.x + 0.52) * u + end[0] * t + bend * (0.193 - 0.55 * out * free),
        y,
        1.64 * u + end[2] * t - bend * (1.076 - 0.23 * out),
      ])
    }
    sweep(m, { p: line, n: 16, straight: 0 }, 0.029, rubber)
    at(m, tip.x, tip.y, tip.z, tip.yaw, () => {
      m.tube([0.076, 0, 0.074], [0.208, 0, 0.025], 0.028, silver, 7)
      m.tube([0.208, 0, 0.025], [0.324, 0, -0.127], 0.025, silver, 7)
      // Keep the trigger inside the fingers and the housing clear of the thumb.
      m.tube([-0.084, 0, -0.111], [-0.022, 0, -0.067], 0.034, rubber, 6)
      m.tube([-0.018, 0, -0.075], [0.018, 0, 0.075], 0.023, rubber, 6)
      m.box(-0.08, -0.052, 0.055, 0.21, 0.104, 0.056, gold)
      m.box(-0.045, -0.026, -0.088, 0.143, 0.052, 0.021, steel)
      m.box(0.075, -0.026, -0.07, 0.023, 0.052, 0.13, gold)
    })
    if (m.pixelsPerMetre > 9) {
      m.material = 40
      const number = tip.litres.toFixed(1).padStart(4, '0')
      for (const turn of [0, Math.PI])
        at(m, p.x, p.y, 0, turn, () => lettering(m, number, 0, -0.318, 1.347, 0.033, lamp))
    }
  }
  m.transform = place
  m.material = material
}
