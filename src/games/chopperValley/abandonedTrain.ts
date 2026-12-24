import type { Point } from './flight.ts'
import type { Mesh } from './geometry.ts'
import { lettering } from './lettering.ts'
import { tussock } from './scenery.ts'
import { randomStream } from './valley.ts'

const iron = 0x383132, rust = 0x8c4328, soot = 0x241f21, green = 0x3d564b
const oxide = [0x663e2f, 0x9d4c2c, 0x653126, 0x79452e, 0xac5b2b, 0x673220]
const moss = [0x626124, 0x505526, 0x6b7335]
const sides = [-1, 1]
const pick = (paint: number[], rand: () => number) => paint[Math.floor(rand() * paint.length)]

// Individual spoked rims. A few spokes and the near-side driving rod
// are gone. The smaller leading wheel has slipped down off its rail.
function wheels(m: Mesh) {
  for (const x of [-3.27, -1.8, -.5, .8, 2.94, 5.05, 6.96]) {
    const r = Math.abs(x) < 2 ? .61 : .39, z = r + (x < -3 ? 0 : .1)
    m.tube([x, -.69, z], [x, .69, z], .13, iron)
    for (const s of sides) {
      const y = s * (x < -3 ? .83 : .54)
      const rim = (i: number, u: number, v: number): Point =>
        [x + u * Math.cos(i * Math.PI / 8), y + v, z + u * Math.sin(i * Math.PI / 8)]
      for (let i = 0; i < 16; i++) {
        m.quad(rim(i, r, -.075), rim(i + 1, r, -.075), rim(i + 1, r, .075), rim(i, r, .075), iron)
        const v = .075 * s
        m.quad(rim(i, r, v), rim(i + 1, r, v), rim(i + 1, r - .087, v), rim(i, r - .087, v),
          oxide[(i + 2) % 4])
        if (i % 2 === 0 && !(s < 0 && x === -.5 && i < 5))
          m.tube([x, y, z], rim(i, r - .06, 0), .041, rust, 4)
      }
      m.tube([x, y, z], [x, y + .18 * s, z], .122, 0x74422a)
    }
  }
  m.tube([-2.93, .78, .65], [.8, .78, .62], .074, 0x846147)
  m.tube([-1.8, -.78, .68], [.46, -1.08, .07], .071, rust)
}

function boiler(m: Mesh, rand: () => number) {
  // Build the jacket from courses. Large areas retain old paint while
  // water collects around the hoops and runs down from the split crown.
  const shell = (x: number, i: number, radius = .764): Point =>
    [x, radius * Math.cos(i * Math.PI / 8), 1.93 + radius * Math.sin(i * Math.PI / 8)]
  m.tube([-3.82, 0, 1.93], [1.58, 0, 1.93], .696, soot, 16)
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 24; j++) {
      if (i >= 3 && i <= 5 && j > 12 && j < 17 - (i % 2)) continue
      const x = -3.82 + .225 * j
      const stained = Math.sin(j * .78 + i * .61) + rand() * 1.5
      const paint = i < 7 && i > 1 && stained > 1.53 ? pick(moss, rand)
        : j < 6 && stained < .94 ? iron : j > 6 && stained > 1.24 ? green : pick(oxide, rand)
      m.quad(shell(x, i), shell(x, i + 1), shell(x + .225, i + 1), shell(x + .225, i), paint)
    }
    for (const x of [-3.8, -2.52, -.97, .67]) {
      if (x === -.97 && (i === 5 || i === 6)) continue
      m.quad(shell(x, i, .788), shell(x, i + 1, .788), shell(x + .09, i + 1, .788),
        shell(x + .09, i, .788), x < -3 ? rust : 0x846144)
      m.tube(shell(x + .04, i, .786), shell(x + .04, i, .813), .035, iron, 5)
    }
  }
  // Exposed fire tubes where the smokebox door has swung off the latch.
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    if (i * i + j * j > 5) continue
    const y = .219 * i, z = 1.93 + .219 * j
    m.tube([-3.91, y, z], [-3.81, y, z], .093, 0x74432b)
    m.tube([-3.925, y, z], [-3.91, y, z], .065, soot)
  }
  m.tube([-4.21, -.82, 1.48], [-4.09, -.76, 1.48], .619, rust, 14)
  m.tube([-4.23, -.83, 1.48], [-4.21, -.82, 1.48], .48, iron, 14)
  m.tube([-3.76, -.67, 1.86], [-4.05, -.82, 1.75], .082, iron)
  // Crooked spark arrestor, open at the top.
  m.tube([-3, 0, 2.43], [-3.29, -.13, 3.13], .224, iron)
  m.tube([-3.29, -.13, 3.13], [-3.46, -.22, 3.47], .398, 0x60372b)
  m.tube([-3.46, -.22, 3.47], [-3.5, -.24, 3.55], .45, rust)
  m.tube([-3.5, -.24, 3.55], [-3.51, -.245, 3.57], .36, soot)
  m.cone(-1.58, 0, 2.55, .32, .26, .44, 0x826041)
  m.cone(-1.58, 0, 2.99, .27, .08, .119, rust)
  m.tube([-3.5, .81, 1.86], [1.42, .81, 1.86], .042, rust)
  m.tube([-3.5, -.81, 1.86], [-.55, -.97, 1.36], .045, 0x9e6337)
  m.tube([1.49, -.84, 1.84], [.37, -.81, 1.88], .045, rust)
}

export function locomotive(m: Mesh) {
  const rand = randomStream(673)
  wheels(m)
  const place = m.transform
  // One side of the running board has settled onto the broken axle.
  m.transform = ([x, y, z]) => place([x, y + (1 - z) * .082, z + .091 * y + .037 * x - .063])
  m.box(-4, -.92, .86, 8, 1.84, .32, rust)
  m.box(-3.74, -.83, 1.18, 7.6, 1.66, .087, iron)
  boiler(m, rand)
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      const x = 1.44 + .6 * i
      if (s < 0 && i === 3) continue
      m.box(x, s * .97 - .06, 1.18, .595, .12, .78, i % 3 ? green : 0x81412d)
    }
    m.tube([1.51, s * .92, 1.2], [1.53, s * .92, 3.16], .086, rust, 5)
    m.tube([3.76, s * .92, 1.2], [3.66, s * 1.11, s < 0 ? 2.2 : 2.78], .079, iron, 5)
    for (let j = 0; j < 14; j++) m.box(-3.72 + j * .56, s * .934 - .025, 1, .055, .05, .056, iron)
  }
  lettering(m, '7', 2.54, -1.046, 1.34, .077, 0xb7a06b)
  // The cab roof has fallen in. Two sheets are propped on the boiler,
  // the others lie across the footplate and the remains of the tender.
  for (let i = 0; i < 7; i++) {
    if (i === 2 || i === 5) continue
    const a = -1.14 + i * .33
    const z = i < 3 ? 1.42 : 2.32 + .07 * i
    m.quad([1.32, a, 3.18], [1.32, a + .32, 3.18], [3.95, a + .32, z], [3.95, a, z], pick(oxide, rand))
  }
  m.tube([1.44, -1.13, 3.17], [1.44, 1.13, 3.17], .056, rust, 6)
  m.transform = place
  // The tender rotted beneath the pine that has taken root in it.
  m.box(4.29, -.94, .68, 3.43, 1.88, .26, iron)
  for (const s of sides) {
    for (const x of [4.42, 6.31, 7.55]) m.box(x, s * .89 - .067, .88, .12, .134, 1.04, rust)
    for (let i = 0; i < 5; i++) {
      if (i === 3 && s < 0) continue
      const tip = i === 4 ? .94 : .25
      m.box(4.3, s * .89 - .042, .94 + i * .19, 3.37 - tip * rand(), .084, .17, pick(oxide, rand))
    }
  }
  for (let i = 0; i < 29; i++) {
    const x = 4.63 + rand() * 2.71, y = rand() * 1.27 - .63
    m.cone(x, y, .93, .39, .24, .35 + .5 * rand(), i % 3 ? iron : pick(moss, rand), 6)
  }
  for (let i = 0; i < 76; i++) {
    const x = rand() * 12.38 - 4.38
    tussock(m, x, (i % 2 ? 1 : -1) * (.78 + .74 * rand()), .32 + rand() ** 2 * .96, rand)
  }
}
